$ErrorActionPreference = "Stop"
try {
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)
$instancePath = Join-Path $root "config\instance.json"
$startScript = Join-Path $root "Start-NODRIA.ps1"
$stopScript = Join-Path $root "Stop-NODRIA.ps1"

if (-not (Test-Path -LiteralPath $instancePath -PathType Leaf) -or
    ((Get-Item -LiteralPath $instancePath).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
  throw "NODRIA service configuration is unavailable or unsafe."
}
$instance = Get-Content -LiteralPath $instancePath -Raw | ConvertFrom-Json
if ([string]$instance.serviceId -notmatch '^NODRIA[0-9A-F]{24}$') { throw "NODRIA service identity is invalid." }
$mode = [string]$instance.networkMode
$port = 0
if ($mode -notin @("lan", "local") -or -not [int]::TryParse([string]$instance.webPort, [ref]$port) -or $port -lt 1 -or $port -gt 65535) {
  throw "The saved NODRIA service mode or web port is invalid."
}
if ($instance.adminSetupCode) { throw "Register the first NODRIA administrator before starting the Windows service." }

# Hashtable splatting binds named parameters for a PowerShell script.
$arguments = @{ Mode = $mode; Port = $port; ServiceMode = $true }
if ($mode -eq "lan") {
  $address = [string]$instance.interfaceAddress
  $parsedAddress = $null
  if (-not [System.Net.IPAddress]::TryParse($address, [ref]$parsedAddress) -or
      $parsedAddress.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork -or
      [System.Net.IPAddress]::IsLoopback($parsedAddress)) {
    throw "The saved NODRIA LAN interface address is invalid."
  }
  $arguments.InterfaceAddress = $address
}

try {
  & $startScript @arguments
  if ($LASTEXITCODE -ne 0) { throw "NODRIA service supervisor exited with code $LASTEXITCODE." }
} catch {
  $failure = $_
  try { & $stopScript -ServiceStop } catch { Write-Error -ErrorAction Continue "NODRIA service cleanup could not confirm a complete stop; inspect the installation logs before retrying." }
  throw $failure
}
} catch {
  $failure = $_
  $scriptName = if ($failure.InvocationInfo.ScriptName) { [IO.Path]::GetFileName($failure.InvocationInfo.ScriptName) } else { "unknown" }
  if ($scriptName -notin @("Service-Host.ps1", "Start-NODRIA.ps1", "Stop-NODRIA.ps1")) { $scriptName = "unknown" }
  $exceptionName = $failure.Exception.GetType().Name
  if ($exceptionName -notmatch '^[A-Za-z0-9_]+$') { $exceptionName = "unknown" }
  $marker = "[NODRIA-DIAG] script={0} line={1} exception={2}" -f $scriptName, $failure.InvocationInfo.ScriptLineNumber, $exceptionName
  if ($failure.Exception.Message -match '^NODRIA-PROCESS-DIAG component=(postgrest|app) exit=-?[0-9]+$') {
    $marker += " " + $Matches[0]
  }
  [Console]::Error.WriteLine($marker)
  # WinSW can rotate its logs on restart. Preserve only sanitized failure locations.
  try {
    $diagnosticPath = Join-Path $PSScriptRoot "logs\service-startup-diagnostics.log"
    $diagnosticItem = Get-Item -LiteralPath $diagnosticPath -ErrorAction SilentlyContinue
    if (-not $diagnosticItem -or
        (-not ($diagnosticItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -and $diagnosticItem.Length -lt 65536)) {
      [IO.File]::AppendAllText($diagnosticPath, $marker + [Environment]::NewLine)
    }
  } catch { }
  throw $failure
}
