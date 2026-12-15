param(
  [string]$PackageDirectory = (Join-Path (Split-Path -Parent $PSScriptRoot) '..\ENTREGABLE_NODRIA\NODRIA-Portable')
)

$ErrorActionPreference = 'Stop'
$repositoryRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$suite = Join-Path $PSScriptRoot 'portable-test-suite.mjs'
if (-not (Test-Path -LiteralPath $suite -PathType Leaf)) {
  Write-Error 'The isolated portable test suite is missing.'
  exit 2
}
if (-not (Test-Path -LiteralPath $PackageDirectory -PathType Container)) {
  Write-Error 'The portable package directory does not exist. No files were changed.'
  exit 2
}
Write-Host 'Validating the package in an isolated temporary copy. The source package, database, logs, and backups are read-only.'
Write-Warning 'This suite verifies the runtime; it does not yet exercise the interactive launcher UI.'
node $suite --package $PackageDirectory
exit $LASTEXITCODE
