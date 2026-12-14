function New-NodriaIsolatedSupabaseProject {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory = $true)][string]$RepoRoot,
    [Parameter(Mandatory = $true)][ValidatePattern('^[a-z0-9-]+$')][string]$Name
  )

  $root = [System.IO.Path]::GetFullPath($RepoRoot).TrimEnd([char[]]@(92, 47))
  $configPath = Join-Path $root 'supabase/config.toml'
  if (-not (Test-Path -LiteralPath $configPath -PathType Leaf)) {
    throw 'Supabase config is missing from the repository root.'
  }
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw 'Docker is required for the isolated Supabase suite.'
  }
  & docker info --format '{{.ServerVersion}}' 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Docker engine is not available.' }

  $suffix = [guid]::NewGuid().ToString('N').Substring(0, 8)
  $projectId = "nodria-qa-$suffix"
  $existing = & docker ps -a --filter "label=com.supabase.cli.project=$projectId" --format '{{.Names}}'
  if ($LASTEXITCODE -ne 0) { throw 'Could not verify isolated Docker project ownership.' }
  if ($existing) { throw "Unique project id collision for $projectId; refusing to attach to existing containers." }

  $configText = [System.IO.File]::ReadAllText($configPath)
  $projectIdPattern = '(?m)^(\s*project_id\s*=\s*")[^"]+(".*)$'
  $configText = [regex]::Replace($configText, $projectIdPattern, ('$1' + $projectId + '$2'), 1)
  if ($configText -notmatch ('(?m)^\s*project_id\s*=\s*"' + [regex]::Escape($projectId) + '"\s*(?:#.*)?$')) {
    throw 'Could not assign a unique Supabase project id.'
  }

  $portBase = 0
  $publishedPorts = @()
  $allPorts = & docker ps -a --format '{{.Ports}}'
  if ($LASTEXITCODE -ne 0) { throw 'Could not inspect Docker published ports before allocating an isolated project.' }
  foreach ($line in $allPorts) {
    foreach ($match in [regex]::Matches([string]$line, '(?:\[[^]]+\]|[^\s,]+):(\d+)->')) {
      $publishedPorts += [int]$match.Groups[1].Value
    }
  }
  for ($attempt = 0; $attempt -lt 50; $attempt++) {
    $candidate = Get-Random -Minimum 57000 -Maximum 64000
    $offset = $candidate - 56201
    $candidatePorts = @([regex]::Matches($configText, '(?m)^\s*(?:port|shadow_port)\s*=\s*(562\d{2})\s*$') | ForEach-Object {
      [int]$_.Groups[1].Value + $offset
    })
    if ($candidatePorts.Count -eq 0 -or @($candidatePorts | Where-Object { $_ -lt 1024 -or $_ -gt 65535 }).Count -gt 0) {
      throw 'Supabase config has an unexpected port layout; refusing to start services.'
    }
    $listeners = @(Get-NetTCPConnection -LocalPort $candidatePorts -State Listen -ErrorAction SilentlyContinue)
    $dockerCollision = @($candidatePorts | Where-Object { $_ -in $publishedPorts }).Count -gt 0
    if ($listeners.Count -eq 0 -and -not $dockerCollision) {
      $portBase = $candidate
      break
    }
  }
  if ($portBase -eq 0) { throw 'Could not allocate an unused port block for the isolated Supabase project.' }

  $offset = $portBase - 56201
  $portMatches = @([regex]::Matches($configText, '(?m)^(\s*(?:port|shadow_port)\s*=\s*)(562\d{2})(\s*)$'))
  if ($portMatches.Count -eq 0) { throw 'No default Supabase ports were found to isolate.' }
  foreach ($match in $portMatches) {
    $oldValue = [int]$match.Groups[2].Value
    $newValue = $oldValue + $offset
    $replacement = $match.Groups[1].Value + $newValue + $match.Groups[3].Value
    $configText = $configText.Replace($match.Value, $replacement)
  }
  if ($configText -match '(?m)^\s*(?:port|shadow_port)\s*=\s*562\d{2}\s*$') {
    throw 'A Supabase port was not isolated from the shared default range.'
  }

  $tempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath()).TrimEnd([char[]]@(92, 47))
  $workdir = Join-Path $tempRoot ("nodria-$Name-$suffix")
  if (Test-Path -LiteralPath $workdir) { throw 'Temporary workdir collision; refusing to overwrite it.' }
  New-Item -ItemType Directory -Path (Join-Path $workdir 'supabase') -Force | Out-Null
  [System.IO.File]::WriteAllText((Join-Path $workdir 'supabase/config.toml'), $configText)
  Copy-Item -LiteralPath (Join-Path $root 'supabase/migrations') -Destination (Join-Path $workdir 'supabase') -Recurse
  Copy-Item -LiteralPath (Join-Path $root 'supabase/seed.sql') -Destination (Join-Path $workdir 'supabase/seed.sql')

  return [pscustomobject]@{
    ProjectId = $projectId
    Workdir = $workdir
    ApiPort = $portBase
    StartAttempted = $false
    Started = $false
  }
}

function Start-NodriaIsolatedSupabaseProject {
  [CmdletBinding()]
  param([Parameter(Mandatory = $true)][psobject]$Project)

  if ($Project.StartAttempted) { throw 'This isolated Supabase project has already been started.' }
  $Project.StartAttempted = $true
  & pnpm exec supabase start --workdir $Project.Workdir --exclude 'realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor' | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Isolated Supabase startup failed for $($Project.ProjectId)." }
  $Project.Started = $true

  $status = & pnpm exec supabase status --workdir $Project.Workdir --output env 2>$null
  if ($LASTEXITCODE -ne 0) { throw "Could not read local Supabase status for $($Project.ProjectId)." }
  $values = @{}
  foreach ($line in $status) {
    if ($line -match '^(API_URL|PUBLISHABLE_KEY|SECRET_KEY|SERVICE_ROLE_KEY)="(.*)"$') { $values[$Matches[1]] = $Matches[2] }
  }

  $expectedUrl = "http://127.0.0.1:$($Project.ApiPort)"
  if ($values['API_URL'] -ne $expectedUrl) { throw 'Refusing a Supabase URL outside the isolated loopback port.' }
  foreach ($keyName in @('PUBLISHABLE_KEY', 'SECRET_KEY', 'SERVICE_ROLE_KEY')) {
    if ([string]::IsNullOrWhiteSpace($values[$keyName])) { throw "Local Supabase status did not return $keyName." }
  }
  return $values
}

function Stop-NodriaIsolatedSupabaseProject {
  [CmdletBinding()]
  param([Parameter(Mandatory = $true)][psobject]$Project)

  $tempRoot = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath()).TrimEnd([char[]]@(92, 47))
  $workdir = [System.IO.Path]::GetFullPath([string]$Project.Workdir).TrimEnd([char[]]@(92, 47))
  if (-not $workdir.StartsWith($tempRoot + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'Refusing to stop or remove a Supabase project outside the temporary directory.'
  }
  $configPath = Join-Path $workdir 'supabase/config.toml'
  if (-not (Test-Path -LiteralPath $configPath -PathType Leaf)) { throw 'Isolated Supabase config is missing; preserving the temporary directory.' }
  $configText = [System.IO.File]::ReadAllText($configPath)
  if ($configText -notmatch ('(?m)^\s*project_id\s*=\s*"' + [regex]::Escape([string]$Project.ProjectId) + '"\s*(?:#.*)?$')) {
    throw 'Isolated Supabase project id does not match; refusing cleanup.'
  }

  if ($Project.StartAttempted) {
    $containers = & docker ps -a --filter "label=com.supabase.cli.project=$($Project.ProjectId)" --format '{{.Names}}'
    if ($LASTEXITCODE -ne 0) { throw 'Could not verify the isolated Docker containers before cleanup.' }
    $allNames = & docker ps -a --format '{{.Names}}'
    if ($LASTEXITCODE -ne 0) { throw 'Could not verify Docker container names before cleanup.' }
    $expectedNamePattern = '^supabase_[a-z0-9_]+_' + [regex]::Escape([string]$Project.ProjectId) + '$'
    $matchingNames = @($allNames | Where-Object { [string]$_ -match $expectedNamePattern })
    $unownedNames = @($matchingNames | Where-Object { $_ -notin $containers })
    if ($unownedNames.Count -gt 0) {
      Write-Warning "Found containers matching $($Project.ProjectId) without the expected Supabase ownership label; preserved $workdir."
      return $false
    }
    if ($containers) {
      & pnpm exec supabase stop --project-id $Project.ProjectId --workdir $workdir --no-backup | Out-Null
      if ($LASTEXITCODE -ne 0) { Write-Warning "Cleanup failed for $($Project.ProjectId); preserved $workdir."; return $false }
      $remaining = & docker ps -a --filter "label=com.supabase.cli.project=$($Project.ProjectId)" --format '{{.Names}}'
      if ($LASTEXITCODE -ne 0 -or $remaining) { Write-Warning "Containers remain for $($Project.ProjectId); preserved $workdir."; return $false }
      $allNames = & docker ps -a --format '{{.Names}}'
      if ($LASTEXITCODE -ne 0 -or @($allNames | Where-Object { [string]$_ -match $expectedNamePattern }).Count -gt 0) {
        Write-Warning "Containers remain for $($Project.ProjectId); preserved $workdir."
        return $false
      }
    }
  }

  Remove-Item -LiteralPath $workdir -Recurse -Force
  return $true
}
