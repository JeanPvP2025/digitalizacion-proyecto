$ErrorActionPreference = "Stop"
$WarningPreference = "SilentlyContinue"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "../..")).Path
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd([char[]]@(92, 47))
$script:DockerCalls = [System.Collections.Generic.List[string]]::new()
$script:PnpmCalls = [System.Collections.Generic.List[string]]::new()
$script:MockDockerState = "idle"
$script:MockProjectId = ""
$script:MockPortOccupancy = $false

function docker {
  param([Parameter(ValueFromRemainingArguments = $true)][string[]]$CommandArgs)
  $script:DockerCalls.Add(($CommandArgs -join " "))
  $global:LASTEXITCODE = 0
  if ($CommandArgs[0] -eq "info") { return "mock-docker-engine" }
  if ($CommandArgs[0] -ne "ps") { throw "Unexpected Docker command in runner safety test." }

  if ($CommandArgs -contains "--filter") {
    $filterIndex = [Array]::IndexOf($CommandArgs, "--filter") + 1
    $filter = $CommandArgs[$filterIndex]
    if ($filter -like "label=com.supabase.cli.project=*") {
      if ($script:MockDockerState -eq "owned" -and $filter -eq "label=com.supabase.cli.project=$script:MockProjectId") {
        return "supabase_db_$script:MockProjectId"
      }
      return @()
    }
  }

  $formatIndex = [Array]::IndexOf($CommandArgs, "--format") + 1
  $format = if ($formatIndex -gt 0) { $CommandArgs[$formatIndex] } else { "" }
  if ($format -eq "{{.Ports}}") { return "127.0.0.1:56201->8000/tcp" }
  if ($format -eq "{{.Names}}") {
    if ($script:MockDockerState -eq "owned" -and $script:MockProjectId) { return @("supabase_db_$script:MockProjectId", "supabase_db_nodria-commerce") }
    if ($script:MockDockerState -eq "unowned" -and $script:MockProjectId) { return "supabase_db_$script:MockProjectId" }
    return "supabase_db_nodria-commerce"
  }
  throw "Unexpected Docker output format in runner safety test."
}

function Get-NetTCPConnection {
  param([int[]]$LocalPort, [string]$State)
  if ($script:MockPortOccupancy) { return [pscustomobject]@{ LocalPort = $LocalPort[0]; State = "Listen" } }
  return @()
}

function pnpm {
  param([Parameter(ValueFromRemainingArguments = $true)][string[]]$CommandArgs)
  $script:PnpmCalls.Add(($CommandArgs -join " "))
  if ($CommandArgs -contains "stop") { $script:MockDockerState = "stopped" }
  $global:LASTEXITCODE = 0
}

function Assert-True([bool]$Condition, [string]$Message) {
  if (-not $Condition) { throw $Message }
}

$scriptRoot = Join-Path $tempRoot ("nodria-runner-safety-fixture-" + [guid]::NewGuid().ToString("N"))
$fixtureProject = Join-Path $scriptRoot "repo"
$sandboxA = $null
$sandboxB = $null
try {
  $parseFailures = [System.Collections.Generic.List[string]]::new()
  foreach ($scriptFile in Get-ChildItem (Join-Path $repoRoot "tests") -Recurse -Filter "*.ps1") {
    $tokens = $null
    $errors = $null
    [System.Management.Automation.Language.Parser]::ParseFile($scriptFile.FullName, [ref]$tokens, [ref]$errors) | Out-Null
    foreach ($error in $errors) { $parseFailures.Add("$($scriptFile.FullName): $($error.Message)") }
  }
  Assert-True ($parseFailures.Count -eq 0) ("PowerShell parse failures: " + ($parseFailures -join "; "))

  New-Item -ItemType Directory -Path (Join-Path $fixtureProject "supabase/migrations") -Force | Out-Null
  $fixtureConfig = @'
project_id = "nodria-commerce"

[api]
port = 56201

[db]
port = 56202
shadow_port = 56200

[db.pooler]
port = 56209

[studio]
port = 56203

[local_smtp]
port = 56204

[analytics]
port = 56207
'@
  [IO.File]::WriteAllText((Join-Path $fixtureProject "supabase/config.toml"), $fixtureConfig)
  [IO.File]::WriteAllText((Join-Path $fixtureProject "supabase/seed.sql"), "select 1;`n")
  . (Join-Path $repoRoot "tests/helpers/isolated-supabase-project.ps1")

  $sandboxA = New-NodriaIsolatedSupabaseProject -RepoRoot $fixtureProject -Name "safety-a"
  $sandboxConfig = [IO.File]::ReadAllText((Join-Path $sandboxA.Workdir "supabase/config.toml"))
  Assert-True ($sandboxA.ProjectId -match '^nodria-qa-[0-9a-f]{8}$') "The helper did not assign a unique QA project id."
  Assert-True ($sandboxA.ApiPort -ge 57000 -and $sandboxA.ApiPort -lt 64000) "The helper assigned an API port outside its reserved range."
  Assert-True ($sandboxConfig -match ('(?m)^\s*project_id\s*=\s*"' + [regex]::Escape($sandboxA.ProjectId) + '"')) "The isolated config does not match the project id."
  Assert-True ($sandboxConfig -match ('(?m)^port\s*=\s*' + $sandboxA.ApiPort + '\s*$')) "The isolated config does not match the assigned API port."
  Assert-True ($sandboxConfig -notmatch '(?m)^\s*(?:port|shadow_port)\s*=\s*562\d{2}\s*$') "A default shared Supabase port remains in the isolated config."

  $script:MockProjectId = $sandboxA.ProjectId
  $script:MockDockerState = "owned"
  $sandboxA.StartAttempted = $true
  $cleanupA = Stop-NodriaIsolatedSupabaseProject -Project $sandboxA
  Assert-True $cleanupA "The helper failed to stop an exactly owned isolated project."
  Assert-True (-not (Test-Path -LiteralPath $sandboxA.Workdir)) "The owned temporary sandbox was not removed."
  Assert-True (@($script:PnpmCalls | Where-Object { $_ -match ('--project-id ' + [regex]::Escape($sandboxA.ProjectId)) }).Count -eq 1) "Cleanup did not target the exact generated Supabase project id."

  $sandboxB = New-NodriaIsolatedSupabaseProject -RepoRoot $fixtureProject -Name "safety-b"
  $script:MockProjectId = $sandboxB.ProjectId
  $script:MockDockerState = "unowned"
  $sandboxB.StartAttempted = $true
  $cleanupB = Stop-NodriaIsolatedSupabaseProject -Project $sandboxB
  Assert-True (-not $cleanupB) "Cleanup should preserve a same-named container without the expected ownership label."
  Assert-True (Test-Path -LiteralPath $sandboxB.Workdir) "The helper deleted the sandbox after finding an unowned same-named container."
  Assert-True ($script:PnpmCalls.Count -eq 1) "The helper attempted to stop a container without its ownership label."
  Remove-Item -LiteralPath $sandboxB.Workdir -Recurse -Force
  $sandboxB = $null

  $script:MockPortOccupancy = $true
  $portFailure = $false
  try { New-NodriaIsolatedSupabaseProject -RepoRoot $fixtureProject -Name "occupied-port" | Out-Null }
  catch { $portFailure = $_.Exception.Message -match "unused port block" }
  Assert-True $portFailure "The helper did not fail closed when every candidate port was occupied."
  Write-Output "PowerShell scripts parsed; isolated project, port, ownership-label and cleanup guards passed."
} finally {
  if ($null -ne $sandboxA -and (Test-Path -LiteralPath $sandboxA.Workdir)) { Remove-Item -LiteralPath $sandboxA.Workdir -Recurse -Force }
  if ($null -ne $sandboxB -and (Test-Path -LiteralPath $sandboxB.Workdir)) { Remove-Item -LiteralPath $sandboxB.Workdir -Recurse -Force }
  if (Test-Path -LiteralPath $scriptRoot) { Remove-Item -LiteralPath $scriptRoot -Recurse -Force }
}
