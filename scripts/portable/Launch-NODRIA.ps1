param(
  [ValidateSet("lan", "local")]
  [string]$Mode = "lan",
  [ValidateRange(1, 65535)]
  [int]$Port = 3000,
  [string]$InterfaceAddress
)

$ErrorActionPreference = "Stop"
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)
$instancePath = Join-Path $root "config\instance.json"
$startScript = Join-Path $root "Start-NODRIA.ps1"
$serviceExe = Join-Path $root "bin\NODRIA-Service.exe"

if (-not (Test-Path -LiteralPath $instancePath -PathType Leaf)) {
  & $startScript -Mode $Mode -Port $Port -InterfaceAddress $InterfaceAddress
  if (-not $?) { throw "The NODRIA startup script did not complete successfully." }
  exit 0
}
if ((Get-Item -LiteralPath $instancePath).Attributes -band [IO.FileAttributes]::ReparsePoint) {
  throw "NODRIA instance configuration is a reparse point."
}
$instance = Get-Content -LiteralPath $instancePath -Raw | ConvertFrom-Json
if ([string]$instance.serviceId -notmatch '^NODRIA[0-9A-F]{24}$') {
  & $startScript -Mode $Mode -Port $Port -InterfaceAddress $InterfaceAddress
  if (-not $?) { throw "The NODRIA startup script did not complete successfully." }
  exit 0
}
if (-not (Test-Path -LiteralPath $serviceExe -PathType Leaf) -or
    ((Get-Item -LiteralPath $serviceExe).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
  throw "NODRIA service wrapper is unavailable or unsafe."
}
$service = Get-CimInstance Win32_Service -Filter "Name='$($instance.serviceId)'" -ErrorAction SilentlyContinue
if (-not $service) {
  & $startScript -Mode $Mode -Port $Port -InterfaceAddress $InterfaceAddress
  if (-not $?) { throw "The NODRIA startup script did not complete successfully." }
  exit 0
}
$expectedPathPattern = '^\s*"?' + [regex]::Escape([System.IO.Path]::GetFullPath($serviceExe)) + '"?(\s|$)'
if ([string]$service.PathName -notmatch $expectedPathPattern) {
  throw "The saved NODRIA service ID belongs to another executable. It was left unchanged."
}
if ([string]$instance.networkMode -ne $Mode -or [int]$instance.webPort -ne $Port -or
    ($Mode -eq "lan" -and $InterfaceAddress -and [string]$instance.interfaceAddress -ne $InterfaceAddress)) {
  throw "The requested mode or port differs from the installed NODRIA service. Use its saved configuration or uninstall it before changing modes."
}

if ($service.State -ne "Running") {
  & $serviceExe start
  if ($LASTEXITCODE -ne 0) { throw "WinSW could not start the NODRIA service." }
}
$bindAddress = if ($Mode -eq "lan") { [string]$instance.interfaceAddress } else { "127.0.0.1" }
$healthPath = "/api/supabase-local/auth/v1/health"
$nodeExe = Join-Path $root "bin\node\node.exe"
$ready = $false
for ($attempt = 0; $attempt -lt 90; $attempt++) {
  try {
    if ($Mode -eq "lan") {
      $ca = Join-Path $root "data\Caddy\pki\authorities\local\root.crt"
      if (Test-Path -LiteralPath $ca -PathType Leaf) {
        & $nodeExe (Join-Path $root "https-probe.mjs") "https://${bindAddress}:$Port$healthPath" $ca "portable-anon-key" | Out-Null
        if ($LASTEXITCODE -eq 0) { $ready = $true; break }
      }
    } else {
      $response = Invoke-WebRequest -Uri "http://127.0.0.1`:$Port$healthPath" -Headers @{ apikey = "portable-anon-key" } -TimeoutSec 3 -UseBasicParsing
      if ($response.StatusCode -eq 200 -and $response.Content -match '"database"\s*:\s*"ok"') { $ready = $true; break }
    }
  } catch {}
  Start-Sleep -Seconds 1
}
if (-not $ready) { throw "The NODRIA service did not pass its application and database readiness check." }
Write-Output ("[PASS] NODRIA is ready at {0}://{1}:{2}." -f $(if ($Mode -eq "lan") { "https" } else { "http" }), $bindAddress, $Port)
