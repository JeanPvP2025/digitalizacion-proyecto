param(
  [ValidateSet("lan", "local")]
  [string]$Mode = "lan",
  [ValidateRange(1, 65535)]
  [int]$Port = 3000,
  [string]$InterfaceAddress,
  [switch]$ServiceMode
)

$ErrorActionPreference = "Stop"
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)
$dataRoot = Join-Path $root "data"
$dbRoot = Join-Path $dataRoot "db"
$configRoot = Join-Path $root "config"
$runRoot = Join-Path $dataRoot "run"
$logRoot = Join-Path $root "logs"
$instancePath = Join-Path $configRoot "instance.json"
$nodeExe = Join-Path $root "bin\node\node.exe"
$postgresBin = Join-Path $root "bin\pgsql\bin"
$postgresExe = Join-Path $postgresBin "postgres.exe"
$postgrestExe = Join-Path $root "bin\postgrest.exe"
$caddyExe = Join-Path $root "bin\caddy.exe"
$httpsProbe = Join-Path $root "https-probe.mjs"
$appServer = Join-Path $root "app\server.js"
$pgCtl = Join-Path $postgresBin "pg_ctl.exe"
$initDb = Join-Path $postgresBin "initdb.exe"
$createDb = Join-Path $postgresBin "createdb.exe"
$psql = Join-Path $postgresBin "psql.exe"
$postgrestConfig = Join-Path $configRoot "postgrest.conf"

function Get-RandomHex([int]$ByteCount) {
  $bytes = New-Object byte[] $ByteCount
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  return ([System.BitConverter]::ToString($bytes) -replace "-", "").ToLowerInvariant()
}

function Save-Json($Path, $Value) {
  if (Test-Path -LiteralPath $Path) {
    if ((Get-Item -LiteralPath $Path).Attributes -band [IO.FileAttributes]::ReparsePoint) {
      throw "Refusing to overwrite a NODRIA state/configuration reparse point: $Path"
    }
  }
  $json = $Value | ConvertTo-Json -Depth 5
  [System.IO.File]::WriteAllText($Path, $json, (New-Object System.Text.UTF8Encoding($false)))
}

function Protect-SecretFile([string]$Path) {
  # The elevated service installer restricts this tree before registering LocalService.
  # At runtime the service may use these files, but it must not need WRITE_DAC.
  if ($ServiceMode) { return }
  $sids = [System.Collections.Generic.List[string]]::new()
  $currentSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  $sids.Add($currentSid)
  if (Test-Path -LiteralPath $instancePath -PathType Leaf) {
    if ((Get-Item -LiteralPath $instancePath).Attributes -band [IO.FileAttributes]::ReparsePoint) {
      throw "NODRIA installation configuration is a reparse point; secret ACLs were not changed."
    }
    $savedInstance = Get-Content -LiteralPath $instancePath -Raw | ConvertFrom-Json
    foreach ($savedSid in @([string]$savedInstance.operatorSid, [string]$savedInstance.serviceInstallerSid)) {
      if ($savedSid -match '^S-1-5-21-(\d+-){3}\d+$' -and -not $sids.Contains($savedSid)) { $sids.Add($savedSid) }
    }
  }
  $grants = @($sids | ForEach-Object { "*${_}:(F)" }) + "*S-1-5-18:(F)"
  & icacls.exe $Path /inheritance:r /grant:r @grants | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not restrict access to a NODRIA secret/configuration file." }
}

function Protect-PrivateDirectory([string]$Path) {
  # ACLs are established by the interactive launcher and verified/extended by the
  # elevated service installer. LocalService must never reset directory DACLs.
  if ($ServiceMode) { return }
  $sids = [System.Collections.Generic.List[string]]::new()
  $currentSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  $sids.Add($currentSid)
  if (Test-Path -LiteralPath $instancePath -PathType Leaf) {
    if ((Get-Item -LiteralPath $instancePath).Attributes -band [IO.FileAttributes]::ReparsePoint) {
      throw "NODRIA installation configuration is a reparse point; private ACLs were not changed."
    }
    $savedInstance = Get-Content -LiteralPath $instancePath -Raw | ConvertFrom-Json
    foreach ($savedSid in @([string]$savedInstance.operatorSid, [string]$savedInstance.serviceInstallerSid)) {
      if ($savedSid -match '^S-1-5-21-(\d+-){3}\d+$' -and -not $sids.Contains($savedSid)) { $sids.Add($savedSid) }
    }
  }
  $grants = @($sids | ForEach-Object { "*${_}:(OI)(CI)F" }) + "*S-1-5-18:(OI)(CI)F"
  & icacls.exe $Path /inheritance:r /grant:r @grants | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not restrict access to the NODRIA data/configuration directory: $Path" }
}

function Invoke-Checked([string]$File, [string[]]$Arguments, [string]$Failure) {
  & $File @Arguments
  if ($LASTEXITCODE -ne 0) { throw $Failure }
}

function Test-PortFree([int]$Number, [string]$Address = "127.0.0.1") {
  $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Parse($Address), $Number)
  try { $listener.Start(); return $true } catch { return $false } finally { $listener.Stop() }
}

function Get-FreePort {
  $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
  try {
    $listener.Start()
    return ([System.Net.IPEndPoint]$listener.LocalEndpoint).Port
  } finally {
    $listener.Stop()
  }
}

function Get-LanAddresses {
  Get-NetIPAddress -AddressFamily IPv4 -AddressState Preferred -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -ne "127.0.0.1" -and $_.IPAddress -notlike "169.254.*" } |
    Select-Object -ExpandProperty IPAddress -Unique
}

function Test-PathInsideRoot([string]$Path) {
  $resolvedRoot = [System.IO.Path]::GetFullPath($root).TrimEnd("\") + "\"
  $resolvedPath = [System.IO.Path]::GetFullPath($Path)
  return $resolvedPath.StartsWith($resolvedRoot, [System.StringComparison]::OrdinalIgnoreCase)
}

foreach ($required in @($nodeExe, $initDb, $pgCtl, $createDb, $psql, $postgrestExe, $caddyExe, $httpsProbe, $appServer)) {
  if (-not (Test-Path -LiteralPath $required -PathType Leaf)) { throw "Required NODRIA component is missing: $required" }
}
foreach ($directory in @($dataRoot, $configRoot, $runRoot, $logRoot)) {
  if (-not (Test-Path -LiteralPath $directory)) { New-Item -ItemType Directory -Path $directory | Out-Null }
  if ((Get-Item -LiteralPath $directory).Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw "NODRIA runtime path must not be a symbolic link or reparse point: $directory"
  }
}
foreach ($privateDirectory in @($dataRoot, $configRoot, $runRoot, $logRoot)) {
  Protect-PrivateDirectory $privateDirectory
}
if (-not (Test-PathInsideRoot $dbRoot)) { throw "Database path is outside this NODRIA installation." }
if ((Get-Item -LiteralPath $dataRoot).Attributes -band [IO.FileAttributes]::ReparsePoint) {
  throw "The data directory must not be a symbolic link or reparse point."
}

if (Test-Path -LiteralPath $instancePath -PathType Leaf) {
  if ((Get-Item -LiteralPath $instancePath).Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw "The NODRIA installation secret file is a reparse point. Data was left unchanged."
  }
  Protect-SecretFile $instancePath
  $instance = Get-Content -LiteralPath $instancePath -Raw | ConvertFrom-Json
  if ([string]$instance.jwtSecret -notmatch '^[a-f0-9]{96}$') { throw "Installation JWT secret is invalid. Data was left unchanged." }
  if ([string]$instance.dbPassword -notmatch '^[a-f0-9]{64}$') { throw "Installation database secret is invalid. Data was left unchanged." }
  if ([string]$instance.apiPassword -notmatch '^[a-f0-9]{96}$') { throw "Installation API secret is invalid. Data was left unchanged." }
  $validatedDbPort = 0
  $validatedPostgrestPort = 0
  if (-not [int]::TryParse([string]$instance.dbPort, [ref]$validatedDbPort)) { throw "Installation database port is invalid. Data was left unchanged." }
  if (-not [int]::TryParse([string]$instance.postgrestPort, [ref]$validatedPostgrestPort)) { throw "Installation PostgREST port is invalid. Data was left unchanged." }
  if ($validatedDbPort -lt 1024 -or $validatedDbPort -gt 65535) { throw "Installation database port is outside its allowed range." }
  if ($validatedPostgrestPort -lt 1024 -or $validatedPostgrestPort -gt 65535) { throw "Installation PostgREST port is outside its allowed range." }
  if ((Test-Path -LiteralPath (Join-Path $dbRoot "PG_VERSION")) -eq $false -and (Get-ChildItem -LiteralPath $dbRoot -Force -ErrorAction SilentlyContinue | Measure-Object).Count -gt 0) {
    throw "The database directory is non-empty but uninitialized. Data was left unchanged."
  }
} else {
  if (Test-Path -LiteralPath (Join-Path $dbRoot "PG_VERSION")) {
    throw "Existing database detected without this install's secret file. Migration is required; data was left unchanged."
  }
  do { $dbPort = Get-FreePort } while ($dbPort -eq $Port)
  do { $pgrstPort = Get-FreePort } while ($pgrstPort -eq $dbPort -or $pgrstPort -eq $Port)
  $instance = [pscustomobject]@{
    jwtSecret = Get-RandomHex 48
    dbPassword = Get-RandomHex 32
    apiPassword = Get-RandomHex 48
    dbPort = $dbPort
    postgrestPort = $pgrstPort
    adminSetupCode = Get-RandomHex 24
    operatorSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  }
  Save-Json $instancePath $instance
  Protect-SecretFile $instancePath
}

$dbPort = [int]$instance.dbPort
$pgrstPort = [int]$instance.postgrestPort
if ($dbPort -eq $Port -or $pgrstPort -eq $Port) { throw "The configured web port conflicts with a private NODRIA service port. Choose a different web port." }
if (-not $instance.PSObject.Properties['webPort'] -or [int]$instance.webPort -ne $Port) {
  $instance | Add-Member -NotePropertyName webPort -NotePropertyValue $Port -Force
  Save-Json $instancePath $instance
  Protect-SecretFile $instancePath
}
if (-not (Test-Path -LiteralPath (Join-Path $dbRoot "PG_VERSION"))) {
  if ((Get-ChildItem -LiteralPath $dbRoot -Force -ErrorAction SilentlyContinue | Measure-Object).Count -gt 0) {
    throw "Database directory is not empty. NODRIA will not overwrite it."
  }
  $passwordFile = Join-Path $configRoot ("initdb-password-" + [guid]::NewGuid().ToString("N") + ".tmp")
  $passwordStream = [System.IO.File]::Open($passwordFile, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
  $passwordStream.Dispose()
  try {
    Protect-SecretFile $passwordFile
    Set-Content -LiteralPath $passwordFile -Value $instance.dbPassword -NoNewline -Encoding Ascii
    Invoke-Checked $initDb @("-D", $dbRoot, "-U", "nodria_admin", "--pwfile=$passwordFile", "--auth=scram-sha-256", "--no-locale", "-E", "UTF8") "PostgreSQL initialization failed."
  } finally {
    if (Test-Path -LiteralPath $passwordFile -PathType Leaf) { Remove-Item -LiteralPath $passwordFile -Force }
  }
  $postgresSettings = [Environment]::NewLine + "listen_addresses = '127.0.0.1'" + [Environment]::NewLine + "port = $dbPort" + [Environment]::NewLine + "max_connections = 80" + [Environment]::NewLine
  Add-Content -LiteralPath (Join-Path $dbRoot "postgresql.conf") -Value $postgresSettings
  $hba = @"
local all all scram-sha-256
host all all 127.0.0.1/32 scram-sha-256
host all all ::1/128 scram-sha-256
"@
  Set-Content -LiteralPath (Join-Path $dbRoot "pg_hba.conf") -Value $hba -Encoding Ascii
}

$env:PGPASSWORD = [string]$instance.dbPassword
$env:PGSSLMODE = "disable"
$pgLog = Join-Path $logRoot "postgresql.log"
if (Test-Path -LiteralPath (Join-Path $dbRoot "postmaster.pid") -PathType Leaf) {
  $pidLines = Get-Content -LiteralPath (Join-Path $dbRoot "postmaster.pid")
  if ($pidLines.Count -lt 2) { throw "PostgreSQL has a suspicious PID file. No database process was started or stopped." }
  $dbPid = 0
  if (-not [int]::TryParse($pidLines[0], [ref]$dbPid)) { throw "PostgreSQL has a suspicious PID file. No database process was started or stopped." }
  $recordedDataPath = [System.IO.Path]::GetFullPath([string]$pidLines[1])
  $expectedDataPath = [System.IO.Path]::GetFullPath($dbRoot)
  if (-not $recordedDataPath.Equals($expectedDataPath, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "PostgreSQL has a suspicious PID file. No database process was started or stopped."
  }
  $pidProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $dbPid" -ErrorAction SilentlyContinue
  if (-not $pidProcess) { throw "PostgreSQL PID file is stale. Inspect the database before restarting; no file was removed." }
  $actualPostgresPath = [System.IO.Path]::GetFullPath([string]$pidProcess.ExecutablePath)
  $expectedPostgresPath = [System.IO.Path]::GetFullPath($postgresExe)
  $commandLine = [string]$pidProcess.CommandLine
  $executableMatches = $actualPostgresPath.Equals($expectedPostgresPath, [System.StringComparison]::OrdinalIgnoreCase)
  $argumentsMatch = $commandLine.Contains($expectedDataPath)
  if (-not $executableMatches -or -not $argumentsMatch) {
    throw "The PID in PostgreSQL's file belongs to another process. It was left running."
  }
} else {
  Invoke-Checked $pgCtl @("start", "-D", $dbRoot, "-s", "-w", "-l", $pgLog, "-o", "-h 127.0.0.1 -p $dbPort") "PostgreSQL failed to start."
}

$connection = @("-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", "$dbPort", "-U", "nodria_admin", "-d", "postgres")
$databaseExists = (& $psql @connection -t -A -c "select 1 from pg_database where datname='nodria'") -join ""
if ($LASTEXITCODE -ne 0) { throw "Could not inspect the local database." }
if ($databaseExists.Trim() -ne "1") {
  Invoke-Checked $createDb @("-h", "127.0.0.1", "-p", "$dbPort", "-U", "nodria_admin", "nodria") "Could not create the local database."
  $nodriaConnection = @("-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", "$dbPort", "-U", "nodria_admin", "-d", "nodria")
  Invoke-Checked $psql ($nodriaConnection + @("-f", (Join-Path $root "migrations\bootstrap-local-db.sql"))) "Local database bootstrap failed."
}

$nodriaConnection = @("-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", "$dbPort", "-U", "nodria_admin", "-d", "nodria")
$ledgerPresent = (& $psql @($nodriaConnection) -t -A -c "select to_regclass('private.nodria_schema_migrations') is not null") -join ""
if ($LASTEXITCODE -ne 0) { throw "Could not inspect the local database migration ledger." }
if ($ledgerPresent.Trim() -ne "t") {
  throw "This database predates migration tracking. It was left unchanged; create a verified backup and follow the legacy upgrade guide before starting this application version."
}

$migrationFiles = @(
  Get-ChildItem -LiteralPath (Join-Path $root "migrations") -Filter "*.sql" -File |
    Where-Object { $_.Name -notin @("bootstrap-local-db.sql", "seed-demo-users.sql") } |
    Sort-Object Name
)
foreach ($migration in $migrationFiles) {
  if ($migration.Name -notmatch '^[A-Za-z0-9._-]{1,200}\.sql$') { throw "Migration filename is not safe: $($migration.Name)" }
  $checksum = (Get-FileHash -LiteralPath $migration.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
  $escapedName = $migration.Name.Replace("'", "''")
  $recordedChecksum = (& $psql @($nodriaConnection) -t -A -c "select sha256 from private.nodria_schema_migrations where name = '$escapedName'") -join ""
  if ($LASTEXITCODE -ne 0) { throw "Could not inspect migration state for $($migration.Name)." }
  if ($recordedChecksum.Trim()) {
    if ($recordedChecksum.Trim() -ne $checksum) { throw "Applied migration checksum changed: $($migration.Name). The database was left unchanged." }
    continue
  }
  $recordMigration = "insert into private.nodria_schema_migrations(name, sha256) values ('$escapedName', '$checksum')"
  Invoke-Checked $psql ($nodriaConnection + @("-1", "-f", $migration.FullName, "-c", $recordMigration)) ("Database migration failed: " + $migration.Name)
}

$apiRoleScript = Join-Path $configRoot ("api-role-" + [guid]::NewGuid().ToString("N") + ".sql")
$apiRoleSql = @"
DO `$role_setup`$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'nodria_api') THEN
    ALTER ROLE nodria_api WITH LOGIN NOINHERIT PASSWORD '$($instance.apiPassword)';
  ELSE
    CREATE ROLE nodria_api LOGIN NOINHERIT PASSWORD '$($instance.apiPassword)';
  END IF;
END
`$role_setup`$;
GRANT anon, authenticated, service_role TO nodria_api;
"@
$roleStream = [System.IO.File]::Open($apiRoleScript, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
$roleStream.Dispose()
try {
  Protect-SecretFile $apiRoleScript
  [System.IO.File]::WriteAllText($apiRoleScript, $apiRoleSql, (New-Object System.Text.UTF8Encoding($false)))
  Invoke-Checked $psql ($nodriaConnection + @("-f", $apiRoleScript)) "Could not configure the restricted PostgREST database role."
} finally {
  if (Test-Path -LiteralPath $apiRoleScript -PathType Leaf) { Remove-Item -LiteralPath $apiRoleScript -Force }
}

if ($instance.adminSetupCode) {
  $bytes = [System.Text.Encoding]::UTF8.GetBytes([string]$instance.adminSetupCode)
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try { $tokenHash = ([System.BitConverter]::ToString($sha.ComputeHash($bytes)) -replace "-", "").ToLowerInvariant() } finally { $sha.Dispose() }
  $insert = "insert into private.local_auth_setup_codes(token_hash) values ('$tokenHash') on conflict do nothing"
  Invoke-Checked $psql ($nodriaConnection + @("-c", $insert)) "Could not initialize the one-time administrator setup code."
}

$dbUriPassword = [System.Uri]::EscapeDataString([string]$instance.apiPassword)
$adminSetupAlreadyClaimed = $false
if ($instance.adminSetupCode -or $ServiceMode) {
  $claimedBeforeServing = (& $psql @($nodriaConnection) -w -t -A -c "select exists(select 1 from private.local_auth_setup_codes where claimed_at is not null)") -join ""
  if ($LASTEXITCODE -ne 0) { throw "Could not verify first-administrator setup state." }
  $adminSetupAlreadyClaimed = $claimedBeforeServing.Trim() -eq "t"
}
if ($ServiceMode) {
  if (-not $instance.serviceId -or [string]$instance.serviceId -notmatch '^NODRIA[0-9A-F]{24}$') {
    throw "Windows service mode is not registered for this NODRIA installation. Run Instalar-Servicio-NODRIA.bat as administrator after first-admin setup."
  }
  if (-not $adminSetupAlreadyClaimed -or $instance.adminSetupCode) {
    throw "Complete first-administrator registration from the interactive launcher before starting NODRIA as a Windows service."
  }
  if ([string]$instance.networkMode -and [string]$instance.networkMode -ne $Mode) {
    throw "The service mode does not match the saved NODRIA instance configuration. Reinstall the service after changing the network mode."
  }
  if ([string]$instance.networkMode -eq "lan" -and [string]$instance.interfaceAddress -ne $InterfaceAddress) {
    throw "The selected LAN address changed. Update the service configuration before restarting NODRIA."
  }
}
$postgrestConfigText = @"
db-uri = "postgresql://nodria_api:$dbUriPassword@127.0.0.1:$dbPort/nodria"
db-schemas = "public"
db-anon-role = "anon"
db-pre-request = "private.check_local_auth_session"
jwt-secret = "$($instance.jwtSecret)"
server-host = "127.0.0.1"
server-port = $pgrstPort
"@
$env:PGPASSWORD = $null
if (Test-Path -LiteralPath $postgrestConfig -PathType Leaf) {
  if ((Get-Item -LiteralPath $postgrestConfig).Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw "PostgREST configuration is a reparse point. No NODRIA service was started."
  }
  Protect-SecretFile $postgrestConfig
} else {
  $configStream = [System.IO.File]::Open($postgrestConfig, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
  $configStream.Dispose()
  Protect-SecretFile $postgrestConfig
}
Set-Content -LiteralPath $postgrestConfig -Value $postgrestConfigText -Encoding Ascii
$env:POSTGREST_INTERNAL_URL = "http://127.0.0.1:$pgrstPort"
$env:PGRST_JWT_SECRET = [string]$instance.jwtSecret
$env:NODRIA_PORTABLE_RUNTIME = "true"
$env:NODRIA_NETWORK_MODE = $Mode
$env:NODE_ENV = "production"
$env:NEXT_PUBLIC_PORTABLE_EDITION = "true"
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "portable-anon-key"
$env:HOSTNAME = "127.0.0.1"
$env:PATH = $postgresBin + ";" + (Join-Path $root "bin\node") + ";" + $env:PATH

if ($Mode -eq "lan") {
  $addresses = @(Get-LanAddresses)
  if (-not $addresses.Count) { throw "No usable IPv4 LAN address was found." }
  if (-not $InterfaceAddress) {
    Write-Host "LAN interfaces:"
    for ($i = 0; $i -lt $addresses.Count; $i++) { Write-Host ("  {0}. {1}" -f ($i + 1), $addresses[$i]) }
    $selection = Read-Host "Choose the interface number (default 1)"
    if (-not $selection) { $selection = "1" }
    $selectedIndex = [int]$selection - 1
    if ($selectedIndex -lt 0 -or $selectedIndex -ge $addresses.Count) { throw "Invalid network interface selection." }
    $InterfaceAddress = $addresses[$selectedIndex]
  }
  if ($InterfaceAddress -notin $addresses) { throw "The selected IP is not an active local IPv4 address." }
  if (-not (Test-PortFree $Port $InterfaceAddress)) { throw "Port $Port is already in use on $InterfaceAddress. Choose another port; no process was stopped." }
  do { $appPort = Get-FreePort } while ($appPort -in @($Port, $dbPort, $pgrstPort))
  $env:PORT = "$appPort"
  $env:NODRIA_SECURE_COOKIES = "true"
  $env:NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:$appPort/api/supabase-local"
  $env:HOSTNAME = "127.0.0.1"
  $env:NODRIA_ALLOWED_HOSTS = ($InterfaceAddress + ":" + $Port + ",127.0.0.1:" + $appPort + ",localhost:" + $appPort)
  $instance | Add-Member -NotePropertyName networkMode -NotePropertyValue "lan" -Force
  $instance | Add-Member -NotePropertyName interfaceAddress -NotePropertyValue $InterfaceAddress -Force
  $instance | Add-Member -NotePropertyName webPort -NotePropertyValue $Port -Force
  $instance | Add-Member -NotePropertyName appPort -NotePropertyValue $appPort -Force
  Save-Json $instancePath $instance
  Protect-SecretFile $instancePath
  $healthUrl = "http://127.0.0.1:$appPort/api/supabase-local/auth/v1/health"
  Write-Host ("NODRIA LAN URL (pending TLS health check): https://" + $InterfaceAddress + ":" + $Port)
} else {
  if (-not (Test-PortFree $Port "127.0.0.1")) { throw "Port $Port is already in use. Choose another port; no process was stopped." }
  $env:PORT = "$Port"
  $env:NODRIA_SECURE_COOKIES = "false"
  $env:NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:$Port/api/supabase-local"
  $env:NODRIA_ALLOWED_HOSTS = "127.0.0.1:$Port,localhost:$Port"
  $instance | Add-Member -NotePropertyName networkMode -NotePropertyValue "local" -Force
  $instance | Add-Member -NotePropertyName interfaceAddress -NotePropertyValue "127.0.0.1" -Force
  $instance | Add-Member -NotePropertyName webPort -NotePropertyValue $Port -Force
  $instance.PSObject.Properties.Remove("appPort")
  Save-Json $instancePath $instance
  Protect-SecretFile $instancePath
  $healthUrl = "http://127.0.0.1:$Port/api/supabase-local/auth/v1/health"
  Write-Host "NODRIA local address: http://127.0.0.1:$Port"
}

$postgrestLog = Join-Path $logRoot "postgrest.log"
$postgrestError = Join-Path $logRoot "postgrest-error.log"
$appLog = Join-Path $logRoot "nodria.log"
$appError = Join-Path $logRoot "nodria-error.log"
$postgrestPidPath = Join-Path $runRoot "postgrest.json"
$appPidPath = Join-Path $runRoot "app.json"
$caddyPidPath = Join-Path $runRoot "caddy.json"
$postgrestArgument = '"' + $postgrestConfig.Replace('"', '\"') + '"'
$postgrestProcess = Start-Process -FilePath $postgrestExe -ArgumentList $postgrestArgument -WorkingDirectory $root -PassThru -WindowStyle Hidden -RedirectStandardOutput $postgrestLog -RedirectStandardError $postgrestError
Save-Json $postgrestPidPath @{ pid = $postgrestProcess.Id; executable = $postgrestExe; argument = $postgrestConfig; startedUtc = $postgrestProcess.StartTime.ToUniversalTime().ToString("o") }
$appArgument = '"' + $appServer.Replace('"', '\"') + '"'
$appProcess = Start-Process -FilePath $nodeExe -ArgumentList $appArgument -WorkingDirectory (Join-Path $root "app") -PassThru -WindowStyle Hidden -RedirectStandardOutput $appLog -RedirectStandardError $appError
Save-Json $appPidPath @{ pid = $appProcess.Id; executable = $nodeExe; argument = $appServer; startedUtc = $appProcess.StartTime.ToUniversalTime().ToString("o") }

$ready = $false
for ($attempt = 0; $attempt -lt 60; $attempt++) {
  if ($postgrestProcess.HasExited -or $appProcess.HasExited) { throw "A NODRIA service exited during startup. Check logs under $logRoot." }
  try {
    $null = Invoke-WebRequest -Uri "http://127.0.0.1:$pgrstPort/" -UseBasicParsing -TimeoutSec 2
    $headers = @{ apikey = "portable-anon-key" }
    $web = Invoke-WebRequest -Uri $healthUrl -Headers $headers -UseBasicParsing -TimeoutSec 2
    if ($web.StatusCode -eq 200) { $ready = $true; break }
  } catch {}
  Start-Sleep -Seconds 1
}
if (-not $ready) { throw "NODRIA did not become ready. Check logs under $logRoot." }

if ($Mode -eq "lan") {
  $caddyConfig = Join-Path $configRoot "Caddyfile"
  if ((Test-Path -LiteralPath $caddyConfig -PathType Leaf) -and
      ((Get-Item -LiteralPath $caddyConfig).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw "Caddy configuration is a reparse point. No proxy was started."
  }
  $caddyConfigText = @"
{
  admin off
  auto_https disable_redirects
  skip_install_trust
}

https://$InterfaceAddress`:$Port {
  bind $InterfaceAddress
  tls internal
  reverse_proxy 127.0.0.1:$appPort
}
"@
  [System.IO.File]::WriteAllText($caddyConfig, $caddyConfigText, (New-Object System.Text.UTF8Encoding($false)))
  Protect-SecretFile $caddyConfig
  $caddyLog = Join-Path $logRoot "caddy.log"
  $caddyError = Join-Path $logRoot "caddy-error.log"
  $previousAppData = $env:APPDATA
  try {
    $env:APPDATA = $dataRoot
    $caddyArgument = 'run --config "' + $caddyConfig.Replace('"', '\"') + '" --adapter caddyfile'
    $caddyProcess = Start-Process -FilePath $caddyExe -ArgumentList $caddyArgument -WorkingDirectory $root -PassThru -WindowStyle Hidden -RedirectStandardOutput $caddyLog -RedirectStandardError $caddyError
  } finally {
    $env:APPDATA = $previousAppData
  }
  Save-Json $caddyPidPath @{ pid = $caddyProcess.Id; executable = $caddyExe; argument = $caddyConfig; startedUtc = $caddyProcess.StartTime.ToUniversalTime().ToString("o") }
  $rootCertificate = Join-Path $dataRoot "Caddy\pki\authorities\local\root.crt"
  $httpsUrl = "https://$InterfaceAddress`:$Port/api/supabase-local/auth/v1/health"
  $certificateReady = $false
  for ($attempt = 0; $attempt -lt 60; $attempt++) {
    if ($caddyProcess.HasExited) { throw "Caddy exited during LAN TLS startup. Check logs under $logRoot." }
    if (Test-Path -LiteralPath $rootCertificate -PathType Leaf) {
      if ((Get-Item -LiteralPath $rootCertificate).Attributes -band [IO.FileAttributes]::ReparsePoint) {
        throw "Caddy root certificate is a reparse point. No trust verification was attempted."
      }
      $certificateReady = $true
      break
    }
    Start-Sleep -Seconds 1
  }
  if (-not $certificateReady) { throw "Caddy did not create its persistent local root certificate. Check logs under $logRoot." }
  & $nodeExe $httpsProbe $httpsUrl $rootCertificate "portable-anon-key"
  if ($LASTEXITCODE -ne 0) { throw "The LAN HTTPS endpoint failed certificate-chain, hostname or application health verification." }
  Write-Host ("NODRIA is ready at https://" + $InterfaceAddress + ":" + $Port)
  Write-Host ("Client trust certificate (public root CA): " + $rootCertificate)
  Write-Host "Each client must trust this root certificate or use a certificate from an authority it already trusts. No trust store was modified automatically."
}

if ($instance.adminSetupCode) {
  if ($adminSetupAlreadyClaimed) {
    $instance.PSObject.Properties.Remove("adminSetupCode")
    Save-Json $instancePath $instance
  } else {
    Write-Host "One-time administrator setup code (share only with the trusted administrator): $($instance.adminSetupCode)"
    Read-Host "Register the first administrator, then press Enter to close this window"
    $env:PGPASSWORD = [string]$instance.dbPassword
    try {
      $claimed = (& $psql @($nodriaConnection) -w -t -A -c "select exists(select 1 from private.local_auth_setup_codes where claimed_at is not null)") -join ""
      $claimCheckExitCode = $LASTEXITCODE
    } finally {
      $env:PGPASSWORD = $null
    }
    if ($claimCheckExitCode -ne 0) { throw "Could not verify first-administrator registration. NODRIA services remain running; inspect the logs and stop them explicitly if needed." }
    if ($claimed.Trim() -ne "t") { throw "First-administrator setup is incomplete. NODRIA services remain running; the setup code is still valid." }
    $instance.PSObject.Properties.Remove("adminSetupCode")
    Save-Json $instancePath $instance
  }
}
if ($ServiceMode) {
  $stopRequestPath = Join-Path $runRoot "service-stop.request"
  if (Test-Path -LiteralPath $stopRequestPath) {
    if ((Get-Item -LiteralPath $stopRequestPath).Attributes -band [IO.FileAttributes]::ReparsePoint) {
      throw "NODRIA service stop marker is a reparse point."
    }
    Remove-Item -LiteralPath $stopRequestPath -Force
  }
  Write-Host "NODRIA Windows service supervisor is running."
  $monitoredProcesses = @($appProcess, $postgrestProcess)
  if ($Mode -eq "lan") { $monitoredProcesses += $caddyProcess }
  while ($true) {
    Start-Sleep -Seconds 3
    if (Test-Path -LiteralPath $stopRequestPath -PathType Leaf) {
      if ((Get-Item -LiteralPath $stopRequestPath).Attributes -band [IO.FileAttributes]::ReparsePoint) {
        throw "NODRIA service stop marker is a reparse point."
      }
      $stopRequest = Get-Content -LiteralPath $stopRequestPath -Raw
      if ($stopRequest.Trim() -ne [string]$instance.serviceId) {
        throw "NODRIA service stop marker does not belong to this installation."
      }
      Remove-Item -LiteralPath $stopRequestPath -Force
      Write-Host "NODRIA Windows service received a verified stop request."
      break
    }
    foreach ($monitoredProcess in $monitoredProcesses) {
      $monitoredProcess.Refresh()
      if ($monitoredProcess.HasExited) { throw "A NODRIA service process exited unexpectedly. The service supervisor is restarting the installation." }
    }
    $env:PGPASSWORD = [string]$instance.dbPassword
    try {
      & $psql @($nodriaConnection + @("-w", "-c", "select 1")) | Out-Null
      $databaseReady = $LASTEXITCODE -eq 0
    } finally { $env:PGPASSWORD = $null }
    if (-not $databaseReady) { throw "The NODRIA database health check failed. The Windows service supervisor is restarting the installation." }
  }
  exit 0
}
Write-Host "NODRIA is ready. Use Detener-NODRIA.bat to stop this installation."
if ($Mode -eq "lan") { Write-Host "The Windows firewall may need an inbound Caddy rule limited to LocalSubnet." }
