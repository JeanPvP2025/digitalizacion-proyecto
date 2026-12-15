$ErrorActionPreference = "Stop"
$b2bRepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
. (Join-Path $PSScriptRoot '../../helpers/isolated-supabase-project.ps1')

$b2bEnvNames = @('NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'NODRIA_TEST_SUPABASE_WORKDIR')
$b2bPreviousEnv = @{}
foreach ($b2bName in $b2bEnvNames) { $b2bPreviousEnv[$b2bName] = [Environment]::GetEnvironmentVariable($b2bName) }
$b2bExitCode = 1
$b2bSandbox = $null
$b2bCleanupOk = $true
Push-Location $b2bRepoRoot
try {
  $b2bSandbox = New-NodriaIsolatedSupabaseProject -RepoRoot $b2bRepoRoot -Name 'b2b-e2e'
  # Keep local keys in process memory; never print them or persist them in artifacts.
  $b2bValues = Start-NodriaIsolatedSupabaseProject -Project $b2bSandbox

  $env:NEXT_PUBLIC_SUPABASE_URL = $b2bValues['API_URL']
  $env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = $b2bValues['PUBLISHABLE_KEY']
  $env:SUPABASE_SECRET_KEY = $b2bValues['SECRET_KEY']
  $env:SUPABASE_SERVICE_ROLE_KEY = $b2bValues['SERVICE_ROLE_KEY']
  $env:NODRIA_TEST_SUPABASE_WORKDIR = $b2bSandbox.Workdir
  & pnpm exec playwright test --config tests/integration/b2b-connected/playwright.config.ts
  $b2bExitCode = $LASTEXITCODE
} finally {
  if ($null -ne $b2bSandbox) {
    try { $b2bCleanupOk = Stop-NodriaIsolatedSupabaseProject -Project $b2bSandbox }
    catch { $b2bCleanupOk = $false; Write-Warning "Isolated Supabase cleanup failed: $($_.Exception.Message)" }
  }
  foreach ($b2bName in $b2bEnvNames) { [Environment]::SetEnvironmentVariable($b2bName, $b2bPreviousEnv[$b2bName]) }
  Pop-Location
}
if (-not $b2bCleanupOk -and $b2bExitCode -eq 0) { $b2bExitCode = 1 }
exit $b2bExitCode
