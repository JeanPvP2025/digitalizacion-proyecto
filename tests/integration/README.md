# Integration checks

Vitest invokes the search, checkout, B2B quote, and support route handlers with
local-demo storage redirected to a temporary directory. CRM and inventory
reader/action tests use deterministic Supabase query doubles to exercise
authorization, empty results, query failures, and valid updates.

Do not run database-mutating integration checks against the shared developer
Supabase stack or a hosted project. The SQL fixtures require a disposable
Supabase copy under `%TEMP%` with a unique project id of the form
`nodria-qa-<8-hex-id>`. Start and migrate that isolated stack before running
SQL gates. The auth-boundary, connected checkout, connected domains, and demo
role-grant runners refuse the shared `nodria-commerce` project and any root outside
`%TEMP%`. Each requires an ephemeral project id and derives the database
container from that id before fixture access.

The concurrency script tests/integration/support-flow/concurrent-return-review.sql
also requires the explicit psql variable -v NODRIA_TEST_SANDBOX=on. This is a
tripwire against accidental execution; it does not identify a database for you.
Verify that psql targets the disposable project before setting the variable.

For a prepared sandbox, derive its container name from the sandbox's own
`supabase/config.toml` (`supabase_db_<project_id>`) and run the transactional
PostgreSQL/RLS gate:

```powershell
$sandboxRoot = "<disposable project directory under $env:TEMP>"
$projectId = (Select-String -Path (Join-Path $sandboxRoot "supabase/config.toml") -Pattern '^project_id\s*=\s*"([a-z0-9-]+)"').Matches[0].Groups[1].Value
$dbContainer = "supabase_db_$projectId"
Get-Content (Join-Path $sandboxRoot "tests/integration/postgres-rls.sql") -Raw | docker exec -i $dbContainer psql -U postgres -d postgres -v ON_ERROR_STOP=1
```

The SQL gate creates synthetic fixtures in a transaction and rolls them back.
The isolation requirement still applies; a transaction is not a substitute for
an ephemeral database when other developers share the local stack.
