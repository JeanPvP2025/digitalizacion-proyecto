param([string]$TestFilter)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "../../..")).Path
. (Join-Path $PSScriptRoot "../../helpers/isolated-supabase-project.ps1")

$envNames = @("NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY", "NODRIA_TEST_SUPABASE_WORKDIR", "DEMO_MODE")
$previousEnv = @{}
foreach ($name in $envNames) { $previousEnv[$name] = [Environment]::GetEnvironmentVariable($name) }
$exitCode = 1
$sandbox = $null
$cleanupOk = $true
Push-Location $repoRoot
try {
  $sandbox = New-NodriaIsolatedSupabaseProject -RepoRoot $repoRoot -Name "checkout-connected"
  # Credentials are read from this unique loopback stack and kept in process memory.
  $values = Start-NodriaIsolatedSupabaseProject -Project $sandbox

  $env:NEXT_PUBLIC_SUPABASE_URL = $values["API_URL"]
  $env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = $values["PUBLISHABLE_KEY"]
  $env:SUPABASE_SECRET_KEY = $values["SECRET_KEY"]
  $env:SUPABASE_SERVICE_ROLE_KEY = $values["SERVICE_ROLE_KEY"]
  $env:NODRIA_TEST_SUPABASE_WORKDIR = $sandbox.Workdir
  $env:DEMO_MODE = "false"

  $playwrightArgs = @("exec", "playwright", "test", "--config", "tests/e2e/checkout-connected/playwright.config.ts")
  if (-not [string]::IsNullOrWhiteSpace($TestFilter)) { $playwrightArgs += @("--grep", $TestFilter) }
  & pnpm @playwrightArgs
  $exitCode = $LASTEXITCODE
} finally {
  if ($null -ne $sandbox) {
    try { $cleanupOk = Stop-NodriaIsolatedSupabaseProject -Project $sandbox }
    catch { $cleanupOk = $false; Write-Warning "Isolated Supabase cleanup failed: $($_.Exception.Message)" }
  }
  foreach ($name in $envNames) { [Environment]::SetEnvironmentVariable($name, $previousEnv[$name]) }
  Pop-Location
}
if (-not $cleanupOk -and $exitCode -eq 0) { $exitCode = 1 }
exit $exitCode
