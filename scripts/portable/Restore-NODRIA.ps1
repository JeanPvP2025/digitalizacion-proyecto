[CmdletBinding()]
param(
  [string]$BackupPath,
  [switch]$ConfirmRestore
)

$ErrorActionPreference = "Stop"
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)
$instancePath = Join-Path $root "config\instance.json"
$dataRoot = Join-Path $root "data"
$dbRoot = Join-Path $dataRoot "db"
$runRoot = Join-Path $dataRoot "run"
if ([string]::IsNullOrWhiteSpace($BackupPath)) {
  $BackupPath = Read-Host "Enter the full path to a NODRIA .dump backup"
}
if ([string]::IsNullOrWhiteSpace($BackupPath)) { throw "A backup path is required. No restore was started." }
$backup = [System.IO.Path]::GetFullPath($BackupPath)
$metadataPath = $backup + ".json"
$pgBin = Join-Path $root "bin\pgsql\bin"
$pgCtl = Join-Path $pgBin "pg_ctl.exe"
$createdb = Join-Path $pgBin "createdb.exe"
$dropdb = Join-Path $pgBin "dropdb.exe"
$pgRestore = Join-Path $pgBin "pg_restore.exe"
$psql = Join-Path $pgBin "psql.exe"

function Invoke-Checked([string]$File, [string[]]$Arguments, [string]$Failure) {
  & $File @Arguments
  if ($LASTEXITCODE -ne 0) { throw $Failure }
}

function Get-DatabaseValue([string]$Database, [string]$Sql) {
  $output = & $psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p ([string]$instance.dbPort) -U nodria_admin -d $Database -t -A -c $Sql
  if ($LASTEXITCODE -ne 0) { throw "Could not validate the isolated restore database." }
  return ($output -join "").Trim()
}

function Test-DatabaseName([string]$Name) {
  return $Name -match '^[a-z][a-z0-9_]{0,62}$'
}

if (-not (Test-Path -LiteralPath $instancePath -PathType Leaf) -or
    (Get-Item -LiteralPath $instancePath).Attributes -band [IO.FileAttributes]::ReparsePoint) {
  throw "NODRIA installation configuration is missing or unsafe. No restore was started."
}
if (-not (Test-Path -LiteralPath $dbRoot -PathType Container) -or
    (Get-Item -LiteralPath $dbRoot).Attributes -band [IO.FileAttributes]::ReparsePoint) {
  throw "NODRIA database directory is missing or unsafe. No restore was started."
}
if ((Test-Path -LiteralPath $dataRoot -PathType Container) -and
    (Get-Item -LiteralPath $dataRoot).Attributes -band [IO.FileAttributes]::ReparsePoint) {
  throw "NODRIA data directory is a reparse point. No restore was started."
}
if ((Test-Path -LiteralPath $runRoot -PathType Container) -and
    (Get-Item -LiteralPath $runRoot).Attributes -band [IO.FileAttributes]::ReparsePoint) {
  throw "NODRIA process state directory is a reparse point. No restore was started."
}
foreach ($required in @($pgCtl, $createdb, $dropdb, $pgRestore, $psql)) {
  if (-not (Test-Path -LiteralPath $required -PathType Leaf)) { throw "A required PostgreSQL restore tool is missing." }
}
if (-not (Test-Path -LiteralPath $backup -PathType Leaf) -or
    (Get-Item -LiteralPath $backup).Attributes -band [IO.FileAttributes]::ReparsePoint) {
  throw "Backup archive is missing or is a symbolic link. No restore was started."
}
if (-not (Test-Path -LiteralPath $metadataPath -PathType Leaf) -or
    (Get-Item -LiteralPath $metadataPath).Attributes -band [IO.FileAttributes]::ReparsePoint) {
  throw "Backup checksum metadata is missing or unsafe. No restore was started."
}
$metadata = Get-Content -LiteralPath $metadataPath -Raw | ConvertFrom-Json
if ([string]$metadata.file -ne [System.IO.Path]::GetFileName($backup) -or
    [string]$metadata.sha256 -notmatch '^[a-f0-9]{64}$') {
  throw "Backup metadata does not match this archive. No restore was started."
}
$actualHash = (Get-FileHash -LiteralPath $backup -Algorithm SHA256).Hash.ToLowerInvariant()
if ($actualHash -ne [string]$metadata.sha256) {
  throw "Backup SHA-256 verification failed. No restore was started."
}
& $pgRestore --list $backup | Out-Null
if ($LASTEXITCODE -ne 0) { throw "PostgreSQL rejected the backup archive. No restore was started." }

$instance = Get-Content -LiteralPath $instancePath -Raw | ConvertFrom-Json
$instance.dbPort = [int]$instance.dbPort
if ($instance.dbPort -lt 1024 -or $instance.dbPort -gt 65535 -or
    [string]$instance.dbPassword -notmatch '^[a-f0-9]{64}$') {
  throw "NODRIA database credentials are invalid. No restore was started."
}
foreach ($descriptor in @("app.json", "postgrest.json")) {
  if (Test-Path -LiteralPath (Join-Path $runRoot $descriptor) -PathType Leaf) {
    throw "Stop NODRIA with Detener-NODRIA.bat before restoring. No restore was started."
  }
}
if (Test-Path -LiteralPath (Join-Path $dbRoot "postmaster.pid") -PathType Leaf) {
  throw "PostgreSQL is still running or has a stale PID file. Stop NODRIA and inspect it before restoring."
}
if (-not $ConfirmRestore) {
  $confirmation = Read-Host "This restores a verified backup as the active database and retains the current database for rollback. Type RESTAURAR to continue"
  if ($confirmation -cne "RESTAURAR") {
    Write-Host "Restore cancelled; no database was changed."
    exit 0
  }
}

$env:PGPASSWORD = [string]$instance.dbPassword
$env:PGSSLMODE = "disable"
$stamp = [DateTime]::UtcNow.ToString("yyyyMMddHHmmss")
$suffix = Get-Random -Minimum 100000 -Maximum 999999
$restoreDatabase = "nodria_restore_${stamp}_$suffix"
$previousDatabase = "nodria_before_restore_${stamp}_$suffix"
if (-not (Test-DatabaseName $restoreDatabase) -or -not (Test-DatabaseName $previousDatabase)) {
  throw "Could not create safe database names for the restore."
}

$pgStarted = $false
$restoreCreated = $false
$originalRenamed = $false
$switched = $false
try {
  Invoke-Checked $pgCtl @("start", "-D", $dbRoot, "-s", "-w", "-l", (Join-Path $root "logs\postgresql.log"), "-o", "-h 127.0.0.1 -p $($instance.dbPort)") "Could not start this installation's PostgreSQL for restore."
  $pgStarted = $true
  $databaseExists = Get-DatabaseValue "postgres" "select exists(select 1 from pg_catalog.pg_database where datname='nodria')"
  if ($databaseExists -ne "t") { throw "The current NODRIA database is missing. No database was renamed." }
  $restoreExists = Get-DatabaseValue "postgres" "select exists(select 1 from pg_catalog.pg_database where datname='$restoreDatabase' or datname='$previousDatabase')"
  if ($restoreExists -ne "f") { throw "A restore database name already exists. No database was renamed." }

  Invoke-Checked $createdb @("-h", "127.0.0.1", "-p", [string]$instance.dbPort, "-U", "nodria_admin", "-O", "nodria_admin", $restoreDatabase) "Could not create the isolated restore database."
  $restoreCreated = $true
  Invoke-Checked $pgRestore @("--no-owner", "--exit-on-error", "-h", "127.0.0.1", "-p", [string]$instance.dbPort, "-U", "nodria_admin", "-d", $restoreDatabase, $backup) "Could not restore the backup into an isolated database. The active database was left unchanged."

  $ledgerPresent = Get-DatabaseValue $restoreDatabase "select to_regclass('private.nodria_schema_migrations') is not null"
  $localAuthPresent = Get-DatabaseValue $restoreDatabase "select to_regclass('private.local_auth_sessions') is not null"
  if ($ledgerPresent -ne "t" -or $localAuthPresent -ne "t") {
    throw "Backup does not contain the NODRIA schema and local authentication state. The active database was left unchanged."
  }

  Invoke-Checked $psql @("-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", [string]$instance.dbPort, "-U", "nodria_admin", "-d", "postgres", "-c", "ALTER DATABASE nodria WITH ALLOW_CONNECTIONS false") "Could not protect the current database during restore."
  $activeConnections = Get-DatabaseValue "postgres" "select count(*) from pg_catalog.pg_stat_activity where datname='nodria' and pid <> pg_catalog.pg_backend_pid()"
  if ($activeConnections -ne "0") {
    Invoke-Checked $psql @("-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", [string]$instance.dbPort, "-U", "nodria_admin", "-d", "postgres", "-c", "ALTER DATABASE nodria WITH ALLOW_CONNECTIONS true") "Could not reopen the active database after detecting another client."
    throw "Unexpected clients are connected to the current database. No process was terminated and no database was renamed. Stop the clients and retry."
  }
  Invoke-Checked $psql @("-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", [string]$instance.dbPort, "-U", "nodria_admin", "-d", "postgres", "-c", "ALTER DATABASE nodria RENAME TO $previousDatabase") "Could not retain the current database before switching."
  $originalRenamed = $true

  try {
    Invoke-Checked $psql @("-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", [string]$instance.dbPort, "-U", "nodria_admin", "-d", "postgres", "-c", "ALTER DATABASE $restoreDatabase RENAME TO nodria") "Could not activate the restored database."
    $restoreCreated = $false
    $switched = $true
  } catch {
    try {
      Invoke-Checked $psql @("-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", [string]$instance.dbPort, "-U", "nodria_admin", "-d", "postgres", "-c", "ALTER DATABASE $previousDatabase RENAME TO nodria") "Could not roll back the database name after the restore switch failed."
      Invoke-Checked $psql @("-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", [string]$instance.dbPort, "-U", "nodria_admin", "-d", "postgres", "-c", "ALTER DATABASE nodria WITH ALLOW_CONNECTIONS true") "Could not reopen the previous NODRIA database after the failed restore."
      $originalRenamed = $false
    } catch {
      throw "Restore switch failed and automatic rollback could not complete. The original database remains preserved as $previousDatabase. Keep NODRIA stopped and inspect PostgreSQL before retrying."
    }
    throw "Restore switch failed. The original database was restored and remains active."
  }

  try {
    Invoke-Checked $psql @("-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", [string]$instance.dbPort, "-U", "nodria_admin", "-d", "postgres", "-c", "ALTER DATABASE $previousDatabase WITH ALLOW_CONNECTIONS true") "Could not enable inspection of the retained previous database."
  } catch {
    Write-Warning "The previous database remains preserved but unavailable for direct connections. The restored database is active."
  }
} finally {
  if ($restoreCreated -and -not $switched) {
    try { Invoke-Checked $dropdb @("-h", "127.0.0.1", "-p", [string]$instance.dbPort, "-U", "nodria_admin", "--if-exists", $restoreDatabase) "Could not remove the isolated staging database." }
    catch { Write-Warning "The staging database $restoreDatabase was preserved for manual inspection." }
  }
  if ($pgStarted) {
    Invoke-Checked $pgCtl @("stop", "-D", $dbRoot, "-s", "-m", "fast") "Could not stop the NODRIA PostgreSQL instance after restore."
  }
}

if (-not $switched) { throw "The backup was not activated. The current database remains unchanged." }
Write-Host "Verified backup restored as the active NODRIA database."
Write-Host "The previous database was retained as: $previousDatabase"
Write-Host "Restart NODRIA with Iniciar-NODRIA.bat after reviewing this result."
exit 0
