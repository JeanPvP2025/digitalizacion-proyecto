param([switch]$ServiceStop)

$ErrorActionPreference = "Stop"
$root = [System.IO.Path]::GetFullPath($PSScriptRoot)
$runRoot = Join-Path $root "data\run"
$dataRoot = Join-Path $root "data"
$dbRoot = Join-Path $dataRoot "db"
$nodeExe = [System.IO.Path]::GetFullPath((Join-Path $root "bin\node\node.exe"))
$postgrestExe = [System.IO.Path]::GetFullPath((Join-Path $root "bin\postgrest.exe"))
$caddyExe = [System.IO.Path]::GetFullPath((Join-Path $root "bin\caddy.exe"))
$postgresExe = [System.IO.Path]::GetFullPath((Join-Path $root "bin\pgsql\bin\postgres.exe"))
$pgCtl = Join-Path $root "bin\pgsql\bin\pg_ctl.exe"
$instancePath = Join-Path $root "config\instance.json"
$serviceExe = Join-Path $root "bin\NODRIA-Service.exe"

if ((Test-Path -LiteralPath $dataRoot -PathType Container) -and
    ((Get-Item -LiteralPath $dataRoot).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
  throw "NODRIA data path is a reparse point. No process was stopped."
}

$instance = $null
if (Test-Path -LiteralPath $instancePath -PathType Leaf) {
  if ((Get-Item -LiteralPath $instancePath).Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw "NODRIA instance configuration is a reparse point. No process was stopped."
  }
  $instance = Get-Content -LiteralPath $instancePath -Raw | ConvertFrom-Json
}

if ($ServiceStop) {
  $currentSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  if ($currentSid -ne "S-1-5-19") { throw "A Windows-service stop request must be issued by the NODRIA LocalService account." }
  if (-not $instance -or [string]$instance.serviceId -notmatch '^NODRIA[0-9A-F]{24}$') {
    throw "This installation has no validated NODRIA Windows service identity."
  }
  if (-not (Test-Path -LiteralPath $runRoot -PathType Container)) {
    throw "NODRIA service runtime directory is missing; no other path was created."
  }
  $stopRequestPath = Join-Path $runRoot "service-stop.request"
  if (Test-Path -LiteralPath $stopRequestPath) {
    if ((Get-Item -LiteralPath $stopRequestPath).Attributes -band [IO.FileAttributes]::ReparsePoint) {
      throw "NODRIA service stop marker is a reparse point. No process was stopped."
    }
    $currentRequest = Get-Content -LiteralPath $stopRequestPath -Raw
    if ($currentRequest.Trim() -ne [string]$instance.serviceId) {
      throw "NODRIA service stop marker belongs to another installation. No process was stopped."
    }
  } else {
    $marker = [System.IO.File]::Open($stopRequestPath, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
    try {
      $bytes = [System.Text.Encoding]::ASCII.GetBytes([string]$instance.serviceId)
      $marker.Write($bytes, 0, $bytes.Length)
    } finally { $marker.Dispose() }
  }
} elseif ($instance -and [string]$instance.serviceId -match '^NODRIA[0-9A-F]{24}$' -and (Test-Path -LiteralPath $serviceExe -PathType Leaf)) {
  if ((Get-Item -LiteralPath $serviceExe).Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw "The NODRIA service wrapper is a reparse point. No service or process was changed."
  }
  $service = Get-CimInstance Win32_Service -Filter "Name='$($instance.serviceId)'" -ErrorAction SilentlyContinue
  if ($service) {
    $registeredPath = [string]$service.PathName
    $expectedPathPattern = '^\s*"?' + [regex]::Escape([System.IO.Path]::GetFullPath($serviceExe)) + '"?(\s|$)'
    if ($registeredPath -notmatch $expectedPathPattern) {
      throw "The Windows service ID does not point to this NODRIA package. No service or process was changed."
    }
    $serviceState = (& $serviceExe status 2>$null | Out-String).Trim()
    if ($serviceState -eq "Started") {
      & $serviceExe stopwait
      if ($LASTEXITCODE -ne 0) { throw "WinSW could not confirm that the NODRIA Windows service stopped cleanly." }
      $verifiedState = (& $serviceExe status 2>$null | Out-String).Trim()
      if ($verifiedState -ne "Stopped") { throw "The NODRIA Windows service did not reach Stopped state." }
      Write-Host "NODRIA Windows service stopped through its verified service wrapper."
      exit 0
    }
  }
}

function Stop-VerifiedProcess([string]$DescriptorPath, [string]$ExpectedExecutable) {
  if (-not (Test-Path -LiteralPath $DescriptorPath -PathType Leaf)) { return }
  if ((Get-Item -LiteralPath $DescriptorPath).Attributes -band [IO.FileAttributes]::ReparsePoint) {
    throw "NODRIA process descriptor is a reparse point. No process was stopped: $DescriptorPath"
  }
  $descriptor = Get-Content -LiteralPath $DescriptorPath -Raw | ConvertFrom-Json
  $id = [int]$descriptor.pid
  $process = Get-CimInstance Win32_Process -Filter "ProcessId = $id" -ErrorAction SilentlyContinue
  if (-not $process) {
    Remove-Item -LiteralPath $DescriptorPath -Force
    return
  }
  $actualExecutable = [System.IO.Path]::GetFullPath([string]$process.ExecutablePath)
  $expected = [System.IO.Path]::GetFullPath($ExpectedExecutable)
  $expectedArgument = [string]$descriptor.argument
  if (-not $expectedArgument -or
      -not $actualExecutable.Equals($expected, [System.StringComparison]::OrdinalIgnoreCase) -or
      -not [string]$process.CommandLine -or
      -not ([string]$process.CommandLine).Contains($expectedArgument)) {
    throw "PID $id no longer matches the recorded NODRIA process. It was left running."
  }
  $started = Get-Process -Id $id -ErrorAction Stop
  $recordedStartValue = $descriptor.startedUtc
  if ($recordedStartValue -is [DateTime]) {
    # Windows PowerShell may deserialize ISO-8601 JSON timestamps as DateTime.
    # Converting that object to string is culture-sensitive and can make a
    # valid process marker unparsable on machines whose locale differs.
    $recordedStart = $recordedStartValue.ToUniversalTime()
  } elseif ($recordedStartValue -is [DateTimeOffset]) {
    $recordedStart = $recordedStartValue.UtcDateTime
  } else {
    $recordedStart = [DateTime]::Parse(
      [string]$recordedStartValue,
      [Globalization.CultureInfo]::InvariantCulture,
      [Globalization.DateTimeStyles]::RoundtripKind
    ).ToUniversalTime()
  }
  if ([Math]::Abs(($started.StartTime.ToUniversalTime() - $recordedStart).TotalSeconds) -gt 5) {
    throw "PID $id has been reused. The unrelated process was left running."
  }
  Stop-Process -Id $id -Force
  Wait-Process -Id $id -Timeout 10 -ErrorAction SilentlyContinue
  Remove-Item -LiteralPath $DescriptorPath -Force -ErrorAction SilentlyContinue
}

if (Test-Path -LiteralPath $runRoot -PathType Container) {
  Stop-VerifiedProcess (Join-Path $runRoot "caddy.json") $caddyExe
  Stop-VerifiedProcess (Join-Path $runRoot "app.json") $nodeExe
  Stop-VerifiedProcess (Join-Path $runRoot "postgrest.json") $postgrestExe
}

$pidFile = Join-Path $dbRoot "postmaster.pid"
if (Test-Path -LiteralPath $pidFile -PathType Leaf) {
  $lines = Get-Content -LiteralPath $pidFile
  $dbPid = 0
  if ($lines.Count -lt 2 -or -not [int]::TryParse($lines[0], [ref]$dbPid)) {
    throw "PostgreSQL PID file is invalid. No database process was stopped."
  }
  $recordedDataPath = [System.IO.Path]::GetFullPath([string]$lines[1])
  $expectedDataPath = [System.IO.Path]::GetFullPath($dbRoot)
  if (-not $recordedDataPath.Equals($expectedDataPath, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "PostgreSQL PID file points to another data directory. No database process was stopped."
  }
  $postgresProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $dbPid" -ErrorAction SilentlyContinue
  if (-not $postgresProcess) {
    throw "PostgreSQL PID file is stale. Inspect the data directory before restarting."
  }
  $actualPostgres = [System.IO.Path]::GetFullPath([string]$postgresProcess.ExecutablePath)
  $actualPostgresCommand = ([string]$postgresProcess.CommandLine).Replace('/', '\')
  if (-not $actualPostgres.Equals($postgresExe, [System.StringComparison]::OrdinalIgnoreCase) -or
      -not $actualPostgresCommand.Contains($expectedDataPath)) {
    throw "PostgreSQL PID does not belong to this NODRIA installation. It was left running."
  }
  & $pgCtl stop -D $dbRoot -s -m fast
  if ($LASTEXITCODE -ne 0) { throw "NODRIA PostgreSQL did not stop cleanly." }
}

Write-Host "NODRIA services from this installation have stopped."
