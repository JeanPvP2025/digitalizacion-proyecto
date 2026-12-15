$ErrorActionPreference = "Stop"
$fixtureRoot = Join-Path ([IO.Path]::GetTempPath()) ("nodria-service-host-test-" + [guid]::NewGuid().ToString("N"))
$configRoot = Join-Path $fixtureRoot "config"
$hostPath = Join-Path $fixtureRoot "Service-Host.ps1"
$startPath = Join-Path $fixtureRoot "Start-NODRIA.ps1"
$stopPath = Join-Path $fixtureRoot "Stop-NODRIA.ps1"
$instancePath = Join-Path $configRoot "instance.json"
$resultPath = Join-Path $fixtureRoot "arguments.json"
try {
  [IO.Directory]::CreateDirectory($configRoot) | Out-Null
  Copy-Item -LiteralPath (Join-Path (Split-Path -Parent $PSScriptRoot) "Service-Host.ps1") -Destination $hostPath
  [IO.File]::WriteAllText($startPath, @'
param([string]$Mode, [int]$Port, [string]$InterfaceAddress, [switch]$ServiceMode)
@{ mode = $Mode; port = $Port; address = $InterfaceAddress; service = [bool]$ServiceMode } |
  ConvertTo-Json | Set-Content -LiteralPath (Join-Path $PSScriptRoot "arguments.json")
exit 0
'@)
  [IO.File]::WriteAllText($stopPath, "exit 0")
  foreach ($mode in @("local", "lan")) {
    @{ serviceId = "NODRIA0123456789ABCDEF01234567"; networkMode = $mode; webPort = 32123; interfaceAddress = "192.0.2.10" } |
      ConvertTo-Json | Set-Content -LiteralPath $instancePath
    & $hostPath
    $result = Get-Content -LiteralPath $resultPath -Raw | ConvertFrom-Json
    if ($result.mode -ne $mode -or $result.port -ne 32123 -or -not $result.service -or
        ($mode -eq "lan" -and $result.address -ne "192.0.2.10") -or ($mode -eq "local" -and $result.address)) {
      throw "NODRIA service host did not bind the expected named parameters."
    }
  }
  Write-Output "PASS service host named parameters for local and LAN fixtures"
} finally {
  foreach ($file in @($resultPath, $instancePath, $stopPath, $startPath, $hostPath)) {
    if ([IO.File]::Exists($file)) { [IO.File]::Delete($file) }
  }
  if ([IO.Directory]::Exists($configRoot)) { [IO.Directory]::Delete($configRoot) }
  if ([IO.Directory]::Exists($fixtureRoot)) { [IO.Directory]::Delete($fixtureRoot) }
}
