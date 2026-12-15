param(
  [switch]$Install,
  [switch]$ValidateOnly,
  [switch]$StartAfterInstall
)

$ErrorActionPreference = "Stop"
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)
$instancePath = Join-Path $root "config\instance.json"
$configRoot = Join-Path $root "config"
$dataRoot = Join-Path $root "data"
$runRoot = Join-Path $dataRoot "run"
$logRoot = Join-Path $root "logs"
$serviceExe = Join-Path $root "bin\NODRIA-Service.exe"
$serviceXml = Join-Path $root "bin\NODRIA-Service.xml"
$win32PowerShell = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
$serviceHost = Join-Path $root "Service-Host.ps1"
$startScript = Join-Path $root "Start-NODRIA.ps1"
$serviceStop = Join-Path $root "Stop-NODRIA.ps1"
$localServiceSid = "S-1-5-19"
$systemSid = "S-1-5-18"

if ($Install -eq $ValidateOnly) { throw "Choose exactly one: -Install or -ValidateOnly." }
if ($StartAfterInstall -and -not $Install) { throw "-StartAfterInstall requires -Install." }

function Assert-SafePath([string]$Path, [switch]$Optional) {
  if (-not (Test-Path -LiteralPath $Path)) {
    if ($Optional) { return }
    throw "Required NODRIA service component is missing: $Path"
  }
  if ((Get-Item -LiteralPath $Path).Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw "NODRIA service paths cannot be symbolic links or reparse points: $Path"
  }
}

function Get-AdministratorSid {
  $identity = [System.Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = [System.Security.Principal.WindowsPrincipal]::new($identity)
  if (-not $principal.IsInRole([System.Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw "Windows service installation and removal require an elevated PowerShell window."
  }
  return $identity.User.Value
}

function Write-AtomicJson([string]$Path, [object]$Value, [string[]]$AllowedSids) {
  if (Test-Path -LiteralPath $Path) { Assert-SafePath $Path }
  $temporaryPath = Join-Path (Split-Path -Parent $Path) (".nodria-service-" + [guid]::NewGuid().ToString("N") + ".tmp")
  try {
    $stream = [System.IO.File]::Open($temporaryPath, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
    $stream.Dispose()
    $json = $Value | ConvertTo-Json -Depth 8
    [System.IO.File]::WriteAllText($temporaryPath, $json, (New-Object System.Text.UTF8Encoding($false)))
    $grants = @($AllowedSids | Select-Object -Unique | ForEach-Object { "*${_}:(F)" }) + "*${systemSid}:(F)"
    & icacls.exe $temporaryPath /inheritance:r /grant:r @grants | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Could not protect the NODRIA service configuration file." }
    if (Test-Path -LiteralPath $Path) { [System.IO.File]::Replace($temporaryPath, $Path, [NullString]::Value) }
    else { [System.IO.File]::Move($temporaryPath, $Path) }
  } finally {
    if (Test-Path -LiteralPath $temporaryPath) { Remove-Item -LiteralPath $temporaryPath -Force -ErrorAction SilentlyContinue }
  }
}

function Grant-LocalService([string]$Path, [string]$Permission, [switch]$Children) {
  $flags = if ($Children) { "(OI)(CI)" } else { "" }
  & icacls.exe $Path /grant ("*{0}:{1}{2}" -f $localServiceSid, $flags, $Permission) | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not grant the NODRIA service its minimum file access to $Path." }
}

function Revoke-LocalServiceAccess {
  $directories = @($root, $dataRoot, $configRoot, $runRoot, $logRoot)
  $files = @($instancePath, (Join-Path $configRoot "postgrest.conf"), (Join-Path $configRoot "Caddyfile"))
  foreach ($path in $directories + $files) {
    if (-not (Test-Path -LiteralPath $path)) { continue }
    Assert-SafePath $path
    & icacls.exe $path /remove ("*{0}" -f $localServiceSid) | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Could not remove the NODRIA service account from $path." }
  }
}

function Test-PortAvailable([string]$Address, [int]$Port) {
  $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Parse($Address), $Port)
  try { $listener.Start(); return $true } catch { return $false } finally { $listener.Stop() }
}

function Write-ServiceReadinessDiagnostics([string]$ServiceName) {
  $state = (Get-Service -Name $ServiceName -ErrorAction SilentlyContinue).Status
  Write-Output ("[DIAG] Windows service state: {0}" -f $state)
  foreach ($name in @("app.json", "postgrest.json")) {
    $descriptorPath = Join-Path $runRoot $name
    $present = Test-Path -LiteralPath $descriptorPath -PathType Leaf
    $alive = $false
    if ($present -and -not ((Get-Item -LiteralPath $descriptorPath).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
      try {
        $descriptor = Get-Content -LiteralPath $descriptorPath -Raw | ConvertFrom-Json
        $alive = [bool](Get-Process -Id ([int]$descriptor.pid) -ErrorAction SilentlyContinue)
      } catch { }
    }
    Write-Output ("[DIAG] Process descriptor {0}: {1}, PID alive: {2}" -f $name, $present, $alive)
  }
  if ($mode -eq "local") {
    try {
      $probe = Invoke-WebRequest -Uri "http://127.0.0.1`:$webPort/api/supabase-local/auth/v1/health" -Headers @{ apikey = "portable-anon-key" } -TimeoutSec 3 -UseBasicParsing
      Write-Output ("[DIAG] Local health HTTP: {0}, database OK: {1}" -f $probe.StatusCode, ($probe.Content -match '"database"\s*:\s*"ok"'))
    } catch {
      $status = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { "no response" }
      Write-Output ("[DIAG] Local health HTTP: {0}, exception: {1}" -f $status, $_.Exception.GetType().Name)
    }
  }
  Write-Output ("[DIAG] PostgreSQL PID file present: {0}" -f (Test-Path -LiteralPath (Join-Path $dataRoot "db\postmaster.pid") -PathType Leaf))
  # Report categories only. Service logs may contain credentials or connection strings.
  $patterns = [ordered]@{
    permission = 'access (is )?denied|permission denied|unauthorizedaccess|acceso denegado'
    missingPath = 'cannot find (the )?(path|file)|not found|no se encuentra'
    database = 'postgres.*(failed|error|fatal)|database.*(failed|error)|pg_ctl:.*(could not|failed)|password authentication failed'
    process = 'process.*(exited|failed)|service exited|start-process.*(error|failed)'
    configuration = 'invalid|configuration.*(error|failed)|cannot be loaded|parse error'
    port = 'address already in use|could not bind|port.*(conflict|in use)'
    runtime = 'EACCES|EPERM|MODULE_NOT_FOUND|ERR_MODULE_NOT_FOUND|uncaught|unhandled|error:|failed to'
    ready = 'ready in|listening on|started server|supervisor is running'
  }
  $logs = @("service-startup-diagnostics.log", "postgresql.log", "postgrest.log", "postgrest-error.log", "nodria-error.log", "nodria.log",
    "windows-service\NODRIA-Service.err.log", "windows-service\NODRIA-Service.out.log", "windows-service\NODRIA-Service.wrapper.log")
  foreach ($name in $logs) {
    $path = Join-Path $logRoot $name
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { continue }
    if ((Get-Item -LiteralPath $path).Attributes -band [IO.FileAttributes]::ReparsePoint) { continue }
    try {
      $tail = (Get-Content -LiteralPath $path -Tail 150 -ErrorAction Stop) -join "`n"
      $matches = @($patterns.Keys | Where-Object { $tail -match $patterns[$_] })
      Write-Output ("[DIAG] {0}: categories={1}" -f $name, ($matches -join ','))
      $signatures = @("MODULE_NOT_FOUND", "ERR_MODULE_NOT_FOUND", "EACCES", "EPERM", "ENOENT", "EADDRINUSE", "EISDIR", "ENOTDIR", "ERR_INVALID_URL", "ERR_INVALID_ARG_TYPE", "ERR_DLOPEN_FAILED", "ERR_ACCESS_DENIED", "ENOMEM", "UNKNOWN", "TypeError", "SyntaxError", "Cannot find module", "Failed to start server", "permission denied", "access is denied")
      $foundSignatures = @($signatures | Where-Object { $tail.IndexOf($_, [StringComparison]::OrdinalIgnoreCase) -ge 0 })
      if ($foundSignatures.Count) { Write-Output ("[DIAG] {0}: signatures={1}" -f $name, ($foundSignatures -join ',')) }
      foreach ($operation in [regex]::Matches($tail, '(?i)(?:EPERM|EACCES):[^\r\n]*?,\s*(open|mkdir|rmdir|unlink|rename|stat|lstat|scandir|read|write|spawn|access)\b')) {
        Write-Output ("[DIAG] {0}: denied operation={1}" -f $name, $operation.Groups[1].Value.ToLowerInvariant())
      }
      $locations = [ordered]@{
        nextBuild = '[\\/]\.next(?:[-.][A-Za-z0-9_-]+)?[\\/]'
        nextCache = '[\\/]\.next(?:[-.][A-Za-z0-9_-]+)?[\\/]cache[\\/]'
        nodeModules = '[\\/]node_modules[\\/]'
        userProfile = '[\\/](?:AppData|ServiceProfiles)[\\/]'
        trace = '[\\/]trace(?:\.\d+)?[''"\s]'
        serverEntry = '[\\/]server\.js[''"\s]'
      }
      $foundLocations = @($locations.Keys | Where-Object { $tail -match $locations[$_] })
      if ($foundLocations.Count) { Write-Output ("[DIAG] {0}: path categories={1}" -f $name, ($foundLocations -join ',')) }
      foreach ($marker in [regex]::Matches($tail, '\[NODRIA-DIAG\] script=(Service-Host|Start-NODRIA|Stop-NODRIA|unknown)(\.ps1)? line=[0-9]+ exception=[A-Za-z0-9_]+( NODRIA-PROCESS-DIAG component=(postgrest|app) exit=-?[0-9]+)?')) {
        Write-Output ("[DIAG] {0}" -f $marker.Value)
      }
    } catch { Write-Output ("[DIAG] {0}: unreadable" -f $name) }
  }
}

foreach ($required in @($root, $instancePath, $configRoot, $dataRoot, $runRoot, $logRoot, $serviceExe, $win32PowerShell, $serviceHost, $startScript, $serviceStop)) {
  Assert-SafePath $required
}
if ($Install) {
  # Node resolves every ancestor with lstat. LocalService cannot inspect private
  # user-profile ancestors even when the extracted folder itself grants access.
  $usersRoot = if ($env:PUBLIC) { Split-Path -Parent ([IO.Path]::GetFullPath($env:PUBLIC)) } else { $null }
  $rootPrefix = $root.TrimEnd('\') + '\'
  $driveRoot = [IO.Path]::GetPathRoot($root)
  if ($root.StartsWith('\\') -or -not $driveRoot -or
      ([IO.DriveInfo]::new($driveRoot)).DriveType -ne [IO.DriveType]::Fixed -or
      ($usersRoot -and $rootPrefix.StartsWith($usersRoot.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) -or
      ($env:USERPROFILE -and $rootPrefix.StartsWith($env:USERPROFILE.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase))) {
    throw "Install the Windows service from a local machine-wide folder such as C:\ProgramData\NODRIA. User-profile and network paths cannot be used by LocalService. No service or ACL was changed."
  }
  $ancestor = Get-Item -LiteralPath $root
  while ($ancestor) {
    if ($ancestor.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "NODRIA service paths cannot contain reparse points." }
    $ancestor = $ancestor.Parent
  }
}
foreach ($optionalConfig in @((Join-Path $configRoot "postgrest.conf"), (Join-Path $configRoot "Caddyfile"))) {
  Assert-SafePath $optionalConfig -Optional
}
$instance = Get-Content -LiteralPath $instancePath -Raw | ConvertFrom-Json
if ($instance.adminSetupCode) { throw "Complete first-administrator registration with the interactive NODRIA launcher before installing the service." }
$mode = [string]$instance.networkMode
$webPort = 0
$dbPort = 0
$postgrestPort = 0
if ($mode -notin @("lan", "local") -or
    -not [int]::TryParse([string]$instance.webPort, [ref]$webPort) -or $webPort -lt 1 -or $webPort -gt 65535 -or
    -not [int]::TryParse([string]$instance.dbPort, [ref]$dbPort) -or $dbPort -lt 1024 -or $dbPort -gt 65535 -or
    -not [int]::TryParse([string]$instance.postgrestPort, [ref]$postgrestPort) -or $postgrestPort -lt 1024 -or $postgrestPort -gt 65535) {
  throw "The saved NODRIA network mode or service port configuration is invalid."
}
if ($mode -eq "lan") {
  $ip = $null
  if (-not [System.Net.IPAddress]::TryParse([string]$instance.interfaceAddress, [ref]$ip) -or $ip.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork -or [System.Net.IPAddress]::IsLoopback($ip)) {
    throw "The saved NODRIA LAN interface must be an active, non-loopback IPv4 address."
  }
  if (-not (Get-NetIPAddress -AddressFamily IPv4 -AddressState Preferred -ErrorAction SilentlyContinue | Where-Object IPAddress -eq $ip.ToString())) {
    throw "The saved NODRIA LAN address is not currently assigned to this server."
  }
  $bindAddress = $ip.ToString()
} else { $bindAddress = "127.0.0.1" }

if (Test-Path -LiteralPath (Join-Path $dataRoot "db\postmaster.pid")) {
  throw "Stop NODRIA before installing it as a Windows service. The PostgreSQL PID file is still present."
}
foreach ($descriptorName in @("app.json", "postgrest.json", "caddy.json")) {
  $descriptor = Join-Path $runRoot $descriptorName
  if (Test-Path -LiteralPath $descriptor) { throw "Stop NODRIA before installing the service; a process descriptor remains at $descriptor." }
}
foreach ($entry in @(@{ Address = "127.0.0.1"; Port = $dbPort }, @{ Address = "127.0.0.1"; Port = $postgrestPort }, @{ Address = $bindAddress; Port = $webPort })) {
  if (-not (Test-PortAvailable $entry.Address ([int]$entry.Port))) {
    throw "A configured NODRIA port is already in use at $($entry.Address):$($entry.Port). No process was stopped."
  }
}

$currentSid = if ($Install) { Get-AdministratorSid } else { [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value }
$operatorSid = [string]$instance.operatorSid
if ($operatorSid -and $operatorSid -notmatch '^S-1-5-21-(\d+-){3}\d+$') { throw "The saved NODRIA operator SID is invalid." }
if (-not $operatorSid) { $operatorSid = $currentSid }
$serviceId = [string]$instance.serviceId
if ($serviceId -and $serviceId -notmatch '^NODRIA[0-9A-F]{24}$') { throw "The saved NODRIA service identity is invalid." }
if (-not $serviceId) {
  $randomBytes = New-Object byte[] 12
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($randomBytes) } finally { $rng.Dispose() }
  $serviceId = "NODRIA" + ([System.BitConverter]::ToString($randomBytes) -replace "-", "")
}
if (Get-Service -Name $serviceId -ErrorAction SilentlyContinue) { throw "A Windows service already exists with this NODRIA installation ID. No service was changed." }

$escapedPowerShell = [System.Security.SecurityElement]::Escape($win32PowerShell)
$arguments = '-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File &quot;%BASE%\..\Service-Host.ps1&quot;'
$stopArguments = '-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File &quot;%BASE%\..\Stop-NODRIA.ps1&quot; -ServiceStop'
$serviceXmlText = @"
<?xml version="1.0" encoding="UTF-8"?>
<service>
  <id>$serviceId</id>
  <name>NODRIA ($serviceId)</name>
  <description>NODRIA local multi-user server.</description>
  <executable>$escapedPowerShell</executable>
  <startarguments>$arguments</startarguments>
  <stopexecutable>$escapedPowerShell</stopexecutable>
  <stoparguments>$stopArguments</stoparguments>
  <stoptimeout>120sec</stoptimeout>
  <startmode>Automatic</startmode>
  <serviceaccount>
    <domain>NT AUTHORITY</domain>
    <user>LocalService</user>
  </serviceaccount>
  <workingdirectory>%BASE%\..</workingdirectory>
  <logpath>%BASE%\..\logs\windows-service</logpath>
  <log mode="roll" />
  <onfailure action="restart" delay="10 sec" />
  <resetfailure>1 hour</resetfailure>
</service>
"@
$parsedXml = [xml]$serviceXmlText
if ($parsedXml.service.id -ne $serviceId -or $parsedXml.service.serviceaccount.user -ne "LocalService" -or -not $parsedXml.service.stoparguments.Contains("-ServiceStop")) {
  throw "The generated WinSW service configuration failed its structural validation."
}

if ($ValidateOnly) {
  Write-Output "[PASS] NODRIA Windows service configuration is valid; no Windows service or ACL was changed."
  Write-Output ("[PASS] Service identity is unique and the account is NT AUTHORITY\LocalService; mode is {0}, port is {1}." -f $mode, $webPort)
  exit 0
}

$oldInstanceRaw = Get-Content -LiteralPath $instancePath -Raw
$oldInstanceAcl = (Get-Acl -LiteralPath $instancePath).Sddl
$serviceInstalled = $false
try {
  $instance | Add-Member -NotePropertyName operatorSid -NotePropertyValue $operatorSid -Force
  $instance | Add-Member -NotePropertyName serviceInstallerSid -NotePropertyValue $currentSid -Force
  $instance | Add-Member -NotePropertyName serviceId -NotePropertyValue $serviceId -Force
  Write-AtomicJson $instancePath $instance @($currentSid, $operatorSid, $localServiceSid)

  Grant-LocalService $root "RX" -Children
  Grant-LocalService $dataRoot "M" -Children
  Grant-LocalService $configRoot "M" -Children
  Grant-LocalService $runRoot "M" -Children
  Grant-LocalService $logRoot "M" -Children
  foreach ($path in @($instancePath, (Join-Path $configRoot "postgrest.conf"), (Join-Path $configRoot "Caddyfile"))) {
    if (Test-Path -LiteralPath $path -PathType Leaf) { Assert-SafePath $path; Grant-LocalService $path "F" }
  }
  $serviceLogRoot = Join-Path $logRoot "windows-service"
  if (Test-Path -LiteralPath $serviceLogRoot) { Assert-SafePath $serviceLogRoot }
  else {
    New-Item -ItemType Directory -Path $serviceLogRoot | Out-Null
  }
  [System.IO.File]::WriteAllText($serviceXml, $serviceXmlText, (New-Object System.Text.UTF8Encoding($false)))

  Push-Location (Split-Path -Parent $serviceExe)
  try {
    & $serviceExe install
    if ($LASTEXITCODE -ne 0) {
      $possibleService = Get-CimInstance Win32_Service -Filter "Name='$serviceId'" -ErrorAction SilentlyContinue
      if ($possibleService -and [string]$possibleService.PathName -match ('^\s*"?' + [regex]::Escape([System.IO.Path]::GetFullPath($serviceExe)) + '"?(\s|$)')) { $serviceInstalled = $true }
      throw "WinSW did not install the NODRIA service."
    }
  } finally { Pop-Location }
  $serviceInstalled = $true
  $winService = Get-CimInstance Win32_Service -Filter "Name='$serviceId'" -ErrorAction Stop
  $registeredPath = [string]$winService.PathName
  $expectedPathPattern = '^\s*"?' + [regex]::Escape([System.IO.Path]::GetFullPath($serviceExe)) + '"?(\s|$)'
  if ($registeredPath -notmatch $expectedPathPattern) {
    throw "Windows registered a service path that does not match this NODRIA installation."
  }
  if ($StartAfterInstall) {
    & $serviceExe start
    if ($LASTEXITCODE -ne 0) { throw "WinSW could not start the NODRIA service." }
    $healthScript = Join-Path $root "https-probe.mjs"
    $nodeExe = Join-Path $root "bin\node\node.exe"
    $ready = $false
    for ($attempt = 0; $attempt -lt 90; $attempt++) {
      $state = (Get-Service -Name $serviceId -ErrorAction SilentlyContinue).Status
      if ($state -ne "Running") { Start-Sleep -Seconds 1; continue }
      try {
        if ($mode -eq "lan") {
          $ca = Join-Path $dataRoot "Caddy\pki\authorities\local\root.crt"
          if (Test-Path -LiteralPath $ca -PathType Leaf) {
            & $nodeExe $healthScript "https://$bindAddress`:$webPort/api/supabase-local/auth/v1/health" $ca "portable-anon-key" | Out-Null
            if ($LASTEXITCODE -eq 0) { $ready = $true; break }
          }
        } else {
          $response = Invoke-WebRequest -Uri "http://127.0.0.1`:$webPort/api/supabase-local/auth/v1/health" -Headers @{ apikey = "portable-anon-key" } -TimeoutSec 3 -UseBasicParsing
          if ($response.StatusCode -eq 200 -and $response.Content -match '"database"\s*:\s*"ok"') { $ready = $true; break }
        }
      } catch {}
      Start-Sleep -Seconds 1
    }
    if (-not $ready) {
      Write-ServiceReadinessDiagnostics $serviceId
      throw "The installed Windows service did not pass its application and database readiness check. Review the NODRIA service logs locally."
    }
    Write-Output ("[PASS] NODRIA Windows service is running and health-checked at {0}://{1}:{2}." -f $(if ($mode -eq "lan") { "https" } else { "http" }), $bindAddress, $webPort)
  } else {
    Write-Output "[PASS] NODRIA Windows service was installed. Start it with the NODRIA service launcher or Windows Services."
  }
} catch {
  $failure = $_
  if ($serviceInstalled) {
    try { & $serviceExe stopwait | Out-Null } catch {}
    try { & $serviceStop | Out-Null } catch {}
    try { & $serviceExe uninstall | Out-Null } catch {}
  }
  if (Test-Path -LiteralPath $serviceXml) { Remove-Item -LiteralPath $serviceXml -Force -ErrorAction SilentlyContinue }
  if (Test-Path -LiteralPath $instancePath) {
    [System.IO.File]::WriteAllText($instancePath, $oldInstanceRaw, (New-Object System.Text.UTF8Encoding($false)))
    $acl = Get-Acl -LiteralPath $instancePath
    $acl.SetSecurityDescriptorSddlForm($oldInstanceAcl)
    Set-Acl -LiteralPath $instancePath -AclObject $acl
  }
  try { Revoke-LocalServiceAccess } catch { Write-Error -ErrorAction Continue "Service installation failed and the LocalService ACL cleanup needs administrator review." }
  throw $failure
}
