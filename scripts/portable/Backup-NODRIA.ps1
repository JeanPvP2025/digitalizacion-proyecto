$ErrorActionPreference = "Stop"
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)
$instancePath = Join-Path $root "config\instance.json"
$backupDirectory = Join-Path $root "backups"
$pgBin = Join-Path $root "bin\pgsql\bin"
$pgDump = Join-Path $pgBin "pg_dump.exe"
$pgRestore = Join-Path $pgBin "pg_restore.exe"

if (-not (Test-Path -LiteralPath $instancePath -PathType Leaf)) {
  throw "NODRIA installation configuration was not found. No backup was created."
}
if (-not (Test-Path -LiteralPath $pgDump -PathType Leaf) -or -not (Test-Path -LiteralPath $pgRestore -PathType Leaf)) {
  throw "PostgreSQL backup tools are missing."
}
if (-not (Test-Path -LiteralPath $backupDirectory)) {
  New-Item -ItemType Directory -Path $backupDirectory | Out-Null
}
if ((Get-Item -LiteralPath $backupDirectory).Attributes -band [IO.FileAttributes]::ReparsePoint) {
  throw "Backup destination must not be a symbolic link or reparse point."
}

$instance = Get-Content -LiteralPath $instancePath -Raw | ConvertFrom-Json
if (-not $instance.dbPassword -or -not $instance.dbPort) {
  throw "NODRIA installation configuration is invalid."
}
$env:PGPASSWORD = [string]$instance.dbPassword
$env:PGSSLMODE = "disable"
$stamp = [DateTime]::UtcNow.ToString("yyyyMMddTHHmmssZ")
$backupPath = Join-Path $backupDirectory ("nodria-" + $stamp + "-" + (Get-Random -Minimum 100000 -Maximum 999999) + ".dump")
$rootPrefix = $root.TrimEnd("\") + "\"
$resolvedBackup = [System.IO.Path]::GetFullPath($backupPath)
if (-not $resolvedBackup.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "Backup destination escaped the NODRIA installation directory."
}

& $pgDump -F c -Z 6 -h 127.0.0.1 -p ([string]$instance.dbPort) -U nodria_admin -d nodria -f $backupPath
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $backupPath -PathType Leaf)) {
  if (Test-Path -LiteralPath $backupPath) { Remove-Item -LiteralPath $backupPath -Force }
  throw "pg_dump failed. The backup was not accepted."
}

& $pgRestore --list $backupPath | Out-Null
if ($LASTEXITCODE -ne 0) {
  Remove-Item -LiteralPath $backupPath -Force
  throw "Backup archive validation failed."
}

$hash = (Get-FileHash -LiteralPath $backupPath -Algorithm SHA256).Hash.ToLowerInvariant()
$metadata = [pscustomobject]@{
  file = [System.IO.Path]::GetFileName($backupPath)
  createdUtc = [DateTime]::UtcNow.ToString("o")
  sha256 = $hash
  format = "PostgreSQL custom archive"
}
$metadataPath = $backupPath + ".json"
$metadata | ConvertTo-Json | Set-Content -LiteralPath $metadataPath -Encoding UTF8
$size = [Math]::Round((Get-Item -LiteralPath $backupPath).Length / 1MB, 2)
Write-Host ("Backup created and archive-validated: " + $backupPath)
Write-Host ("Size: " + $size + " MiB; SHA-256: " + $hash)
