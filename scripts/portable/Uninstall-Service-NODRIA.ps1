param([switch]$Uninstall)

$ErrorActionPreference = "Stop"
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)
$instancePath = Join-Path $root "config\instance.json"
$serviceExe = Join-Path $root "bin\NODRIA-Service.exe"
$serviceXml = Join-Path $root "bin\NODRIA-Service.xml"
$stopScript = Join-Path $root "Stop-NODRIA.ps1"
$localServiceSid = "S-1-5-19"

if (-not $Uninstall) { throw "Pass -Uninstall to remove only this NODRIA installation's Windows service." }
if (-not (Test-Path -LiteralPath $instancePath -PathType Leaf) -or
    ((Get-Item -LiteralPath $instancePath).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
  throw "NODRIA instance configuration is missing or unsafe; no service was changed."
}
$identity = [System.Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [System.Security.Principal.WindowsPrincipal]::new($identity)
if (-not $principal.IsInRole([System.Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw "Windows service removal requires an elevated PowerShell window."
}
$instance = Get-Content -LiteralPath $instancePath -Raw | ConvertFrom-Json
$serviceId = [string]$instance.serviceId
if ($serviceId -notmatch '^NODRIA[0-9A-F]{24}$') { throw "No validated NODRIA Windows service identity is saved in this installation." }
if (-not (Test-Path -LiteralPath $serviceExe -PathType Leaf) -or
    ((Get-Item -LiteralPath $serviceExe).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
  throw "The verified NODRIA service wrapper is unavailable; no Windows service was changed."
}
if (Test-Path -LiteralPath $serviceXml) {
  if ((Get-Item -LiteralPath $serviceXml).Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw "The NODRIA service configuration is a reparse point; no Windows service was changed."
  }
}
$service = Get-CimInstance Win32_Service -Filter "Name='$serviceId'" -ErrorAction SilentlyContinue
if ($service) {
  $registeredPath = [string]$service.PathName
  $expectedPathPattern = '^\s*"?' + [regex]::Escape([System.IO.Path]::GetFullPath($serviceExe)) + '"?(\s|$)'
  if ($registeredPath -notmatch $expectedPathPattern) {
    throw "The service ID belongs to another executable. It was left running and unchanged."
  }
  if ($service.State -eq "Running") {
    & $serviceExe stopwait
    if ($LASTEXITCODE -ne 0) { throw "NODRIA did not stop safely; the installed service was preserved." }
  }
  & $serviceExe uninstall
  if ($LASTEXITCODE -ne 0) { throw "WinSW could not remove this NODRIA service. Existing data and ACLs were preserved." }
  if (Get-Service -Name $serviceId -ErrorAction SilentlyContinue) { throw "Windows still reports this NODRIA service; ACLs and configuration were preserved." }
} else {
  & $stopScript
  if ($LASTEXITCODE -ne 0) { throw "NODRIA-owned processes could not be confirmed stopped; existing configuration was preserved." }
}

$instance.PSObject.Properties.Remove("serviceId")
$temporaryPath = Join-Path (Split-Path -Parent $instancePath) (".nodria-uninstall-" + [guid]::NewGuid().ToString("N") + ".tmp")
try {
  [System.IO.File]::WriteAllText($temporaryPath, ($instance | ConvertTo-Json -Depth 8), (New-Object System.Text.UTF8Encoding($false)))
  [System.IO.File]::Replace($temporaryPath, $instancePath, [NullString]::Value)
} finally {
  if (Test-Path -LiteralPath $temporaryPath) { Remove-Item -LiteralPath $temporaryPath -Force -ErrorAction SilentlyContinue }
}
if (Test-Path -LiteralPath $serviceXml) { Remove-Item -LiteralPath $serviceXml -Force }
foreach ($path in @($root, (Join-Path $root "data"), (Join-Path $root "config"), (Join-Path $root "data\run"), (Join-Path $root "logs"), $instancePath, (Join-Path $root "config\postgrest.conf"), (Join-Path $root "config\Caddyfile"))) {
  if (-not (Test-Path -LiteralPath $path)) { continue }
  if ((Get-Item -LiteralPath $path).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "An NODRIA ACL target changed into a reparse point; remaining permissions were left unchanged." }
  & icacls.exe $path /remove ("*{0}" -f $localServiceSid) | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not remove the NODRIA LocalService ACE from $path; data was preserved." }
}
Write-Output "[PASS] NODRIA Windows service removed; saved data was preserved and LocalService ACL grants were removed."
