[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("Enable", "Disable")]
  [string]$Action,
  [ValidateRange(0, 65535)]
  [int]$Port = 0,
  [switch]$Elevated
)

$ErrorActionPreference = "Stop"
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)
$caddyExe = [System.IO.Path]::GetFullPath((Join-Path $root "bin\caddy.exe"))
$instancePath = Join-Path $root "config\instance.json"
if ($Port -eq 0) {
  if (-not (Test-Path -LiteralPath $instancePath -PathType Leaf) -or
      (Get-Item -LiteralPath $instancePath).Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw "NODRIA installation configuration is missing or unsafe. No firewall rule was changed."
  }
  $instance = Get-Content -LiteralPath $instancePath -Raw | ConvertFrom-Json
  $configuredPort = 0
  if (-not [int]::TryParse([string]$instance.webPort, [ref]$configuredPort) -or $configuredPort -lt 1 -or $configuredPort -gt 65535) {
    throw "The saved NODRIA web port is invalid. Start the server once or pass -Port explicitly. No firewall rule was changed."
  }
  $Port = $configuredPort
}
$identity = [System.Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [System.Security.Principal.WindowsPrincipal]::new($identity)
$isAdministrator = $principal.IsInRole([System.Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdministrator) {
  if (-not (Test-Path -LiteralPath $caddyExe -PathType Leaf)) { throw "Portable NODRIA Caddy runtime is missing." }
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try {
    $rootHash = ([System.BitConverter]::ToString($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($root.ToLowerInvariant()))) -replace "-", "").Substring(0, 16).ToLowerInvariant()
  } finally { $sha.Dispose() }
  $ruleName = "NODRIA-$rootHash-TCP-$Port"
  $scriptArgument = '"' + $PSCommandPath.Replace('"', '\"') + '"'
  $argumentLine = "-NoLogo -NoProfile -ExecutionPolicy Bypass -File $scriptArgument -Action $Action -Port $Port -Elevated"
  $powerShell = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
  try {
    $elevatedProcess = Start-Process -FilePath $powerShell -ArgumentList $argumentLine -Verb RunAs -Wait -PassThru
  } catch {
    throw "Windows firewall change was cancelled or could not be elevated. No rule was changed."
  }
  if ($elevatedProcess.ExitCode -ne 0) { throw "Windows firewall configuration failed. No unrelated rule was changed." }
  exit 0
}

if (-not (Test-Path -LiteralPath $caddyExe -PathType Leaf)) { throw "Portable NODRIA Caddy runtime is missing." }
$sha = [System.Security.Cryptography.SHA256]::Create()
try {
  $rootHash = ([System.BitConverter]::ToString($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($root.ToLowerInvariant()))) -replace "-", "").Substring(0, 16).ToLowerInvariant()
} finally { $sha.Dispose() }
$ruleName = "NODRIA-$rootHash-TCP-$Port"
$existing = Get-NetFirewallRule -Name $ruleName -ErrorAction SilentlyContinue

if ($Action -eq "Disable") {
  if ($existing) {
    Remove-NetFirewallRule -Name $ruleName
    Write-Host "Removed this NODRIA installation's firewall rule for TCP $Port."
  } else {
    Write-Host "No firewall rule exists for this NODRIA installation and port."
  }
  exit 0
}

$privateProfiles = @(Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.NetworkCategory -eq "Private" })
if (-not $privateProfiles.Count) {
  throw "No active network is marked Private. Mark only a trusted LAN as Private and retry; no firewall rule was created."
}

# An explicit Windows Block rule takes precedence over an Allow rule. Detect
# Caddy-specific conflicts first so this tool never reports a misleadingly
# successful LAN configuration. Existing block rules are always left intact.
$assessmentModule = Join-Path $root "Firewall-Rule-Assessment.psm1"
if (-not (Test-Path -LiteralPath $assessmentModule -PathType Leaf)) {
  throw "The firewall rule assessment module is missing. No firewall rule was changed."
}
Import-Module -Name $assessmentModule -Force -ErrorAction Stop
$firewallEntries = [System.Collections.Generic.List[object]]::new()
try {
  $applicationFilters = @(Get-NetFirewallApplicationFilter -PolicyStore ActiveStore -Program $caddyExe -ErrorAction Stop |
    Where-Object { $_.Program -and ([string]$_.Program).Equals($caddyExe, [System.StringComparison]::OrdinalIgnoreCase) })
} catch {
  if ($_.FullyQualifiedErrorId -like "CmdletizationQuery_NotFound_AppPath,*") { $applicationFilters = @() }
  else { throw }
}
foreach ($applicationFilter in $applicationFilters) {
  $relatedRules = @(Get-NetFirewallRule -PolicyStore ActiveStore -AssociatedNetFirewallApplicationFilter $applicationFilter -ErrorAction Stop)
  foreach ($rule in $relatedRules) {
    $portFilter = Get-NetFirewallPortFilter -PolicyStore ActiveStore -AssociatedNetFirewallRule $rule -ErrorAction Stop
    $addressFilter = Get-NetFirewallAddressFilter -PolicyStore ActiveStore -AssociatedNetFirewallRule $rule -ErrorAction Stop
    $firewallEntries.Add([pscustomobject]@{
      Rule = $rule
      PortFilter = $portFilter
      AddressFilter = $addressFilter
    })
  }
}
$blockConflicts = @(Get-NodriaFirewallBlockConflicts -Entries @($firewallEntries.ToArray()) -TargetPort $Port -TargetProfile "Private")
if ($blockConflicts.Count) {
  $profiles = ($blockConflicts | ForEach-Object { $_.Profiles } | Sort-Object -Unique) -join ", "
  throw "A possible inbound TCP Block rule for this Caddy runtime overlaps port $Port on the Private profile ($profiles). Windows Block rules take precedence over Allow; no firewall rule was changed. Review the existing rule manually."
}

if ($existing) {
  $application = Get-NetFirewallApplicationFilter -AssociatedNetFirewallRule $existing
  $portFilter = Get-NetFirewallPortFilter -AssociatedNetFirewallRule $existing
  $addressFilter = Get-NetFirewallAddressFilter -AssociatedNetFirewallRule $existing
  $remoteAddresses = @($addressFilter.RemoteAddress | ForEach-Object { [string]$_ })
  $validExisting = $existing.Enabled -eq "True" -and $existing.Direction -eq "Inbound" -and
    $existing.Action -eq "Allow" -and $existing.Profile -eq "Private" -and
    ([string]$application.Program).Equals($caddyExe, [System.StringComparison]::OrdinalIgnoreCase) -and
    (@($portFilter.LocalPort | ForEach-Object { [string]$_ }) -contains [string]$Port) -and
    ($remoteAddresses -contains "LocalSubnet") -and $remoteAddresses.Count -eq 1
  if (-not $validExisting) {
    throw "An existing firewall rule with this NODRIA identifier has different settings. It was left unchanged."
  }
  Write-Host "The scoped NODRIA firewall rule is already configured for TCP $Port."
  exit 0
}

New-NetFirewallRule -Name $ruleName -DisplayName "NODRIA LAN TCP $Port" `
  -Direction Inbound -Action Allow -Program $caddyExe -Protocol TCP -LocalPort $Port `
  -Profile Private -RemoteAddress LocalSubnet -EdgeTraversalPolicy Block | Out-Null
Write-Host "Configured TCP $Port for the NODRIA Caddy HTTPS server only, on Private profiles from LocalSubnet."
Write-Host "No router or Internet port forwarding was changed."
