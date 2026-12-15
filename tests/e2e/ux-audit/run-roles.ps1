$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "../../..")).Path
. (Join-Path $PSScriptRoot "../../helpers/isolated-supabase-project.ps1")

$envNames = @("NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY", "NODRIA_TEST_SUPABASE_WORKDIR", "UX_ROLE_ACCOUNTS")
$previousEnv = @{}
foreach ($name in $envNames) { $previousEnv[$name] = [Environment]::GetEnvironmentVariable($name) }
$exitCode = 1
$sandbox = $null
$cleanupOk = $true
Push-Location $repoRoot
try {
  $sandbox = New-NodriaIsolatedSupabaseProject -RepoRoot $repoRoot -Name "ux-roles"
  $values = Start-NodriaIsolatedSupabaseProject -Project $sandbox

  $env:NEXT_PUBLIC_SUPABASE_URL = $values["API_URL"]
  $env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = $values["PUBLISHABLE_KEY"]
  $env:SUPABASE_SECRET_KEY = $values["SECRET_KEY"]
  $env:SUPABASE_SERVICE_ROLE_KEY = $values["SERVICE_ROLE_KEY"]
  $env:NODRIA_TEST_SUPABASE_WORKDIR = $sandbox.Workdir
  $headers = @{ apikey = $values["SERVICE_ROLE_KEY"]; Authorization = "Bearer $($values['SERVICE_ROLE_KEY'])" }
  $fixtureTag = [guid]::NewGuid().ToString("N")
  $roles = @("super_admin", "catalog_manager", "support_agent", "sales_manager", "fulfillment_manager")
  $accounts = [System.Collections.Generic.List[object]]::new()
  foreach ($role in $roles) {
    $email = "qa-$role-$fixtureTag@nodria.test"
    $password = ([guid]::NewGuid().ToString("N") + "Aa1!")
    $body = @{ email = $email; password = $password; email_confirm = $true; user_metadata = @{ full_name = "QA $role" } } | ConvertTo-Json -Depth 5
    $user = Invoke-RestMethod -Method Post -Uri "$($values['API_URL'])/auth/v1/admin/users" -Headers $headers -ContentType "application/json" -Body $body
    $accounts.Add([pscustomobject]@{ role = $role; email = $email; password = $password; id = [string]$user.id })
  }

  $superAdminId = ($accounts | Where-Object role -eq "super_admin").id
  $grants = @($accounts | ForEach-Object { @{ user_id = $_.id; role = $_.role; granted_by = $superAdminId } }) | ConvertTo-Json -Depth 5
  Invoke-RestMethod -Method Post -Uri "$($values['API_URL'])/rest/v1/user_role_grants" -Headers ($headers + @{ Prefer = "resolution=merge-duplicates,return=minimal" }) -ContentType "application/json" -Body $grants | Out-Null

  $env:UX_ROLE_ACCOUNTS = ConvertTo-Json @($accounts | ForEach-Object { @{ role = $_.role; email = $_.email; password = $_.password } }) -Compress
  & pnpm exec playwright test --config tests/e2e/ux-audit/roles.config.ts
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
