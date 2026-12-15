import { execFile } from "node:child_process";
import crypto from "node:crypto";
import os from "node:os";
import { promisify } from "node:util";
import { testHttpFetch } from "./test-http-transport.mjs";

const execFileAsync = promisify(execFile);

function percentile(values, fraction) {
  return values[Math.max(0, Math.ceil(values.length * fraction) - 1)] ?? 0;
}

// Only called with the isolated cluster and processes created by the portable runner.
export async function runPortableLoadCheck({ base, apiKey, psql, psqlArgs, env, appPid, postgrestPid, postgresPid, powershell, signJwt, secret }) {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base) || !env.PGDATA?.includes("nodria-portable-test-")) {
    throw new Error("Load checks require the isolated portable test cluster.");
  }
  async function sql(statement) {
    const { stdout } = await execFileAsync(psql, [...psqlArgs, "-d", "nodria", "-qAt", "-c", statement], {
      env, windowsHide: true, timeout: 30_000, maxBuffer: 1024 * 1024,
    });
    return JSON.parse(stdout.trim());
  }
  const fixtures = await sql(`
    with users as (
      insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmed_at)
      select gen_random_uuid(), 'authenticated', 'authenticated', 'load-' || n || '@example.test',
        (select encrypted_password from auth.users where email = 'portable-admin@example.test'), now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('full_name', 'Load fixture ' || n), now(), now(), now()
      from generate_series(1, 50) n returning id, email
    ), sessions as (
      insert into private.local_auth_sessions (session_id, user_id, refresh_token_hash, expires_at)
      select gen_random_uuid(), id, encode(extensions.digest(gen_random_uuid()::text, 'sha256'), 'hex'), now() + interval '1 day'
      from users returning session_id, user_id
    ), roles as (
      insert into public.user_role_grants (user_id, role, granted_by)
      select id, 'sales_manager', id from users where split_part(split_part(email, '-', 2), '@', 1)::int % 5 = 0
      returning user_id
    )
    select json_agg(json_build_object('id', u.id, 'session', s.session_id, 'email', u.email,
      'staff', exists(select 1 from roles r where r.user_id = u.id)) order by u.email)
    from users u join sessions s on s.user_id = u.id;
  `);
  if (!Array.isArray(fixtures) || fixtures.length !== 50) throw new Error("Load fixtures were not created.");
  const now = Math.floor(Date.now() / 1000);
  const users = fixtures.map((user) => ({ ...user, token: signJwt(secret, {
    iss: "nodria-local", aud: "authenticated", role: "authenticated", sub: user.id,
    session_id: user.session, email: user.email, iat: now, exp: now + 300,
  }) }));

  async function sample() {
    const db = await sql(`select json_build_object(
      'connections', (select count(*) from pg_stat_activity where datname = 'nodria' and pid <> pg_backend_pid()),
      'waitingLocks', (select count(*) from pg_locks where not granted),
      'pids', (select coalesce(json_agg(pid), '[]'::json) from pg_stat_activity where pid <> pg_backend_pid()));`);
    const pids = [...new Set([appPid, postgrestPid, postgresPid, ...db.pids])].filter(Number.isSafeInteger);
    const { stdout } = await execFileAsync(powershell, ["-NoProfile", "-NonInteractive", "-Command",
      `Get-Process -Id ${pids.join(",")} -ErrorAction SilentlyContinue | Select-Object Id,CPU,WorkingSet64 | ConvertTo-Json -Compress`],
    { windowsHide: true, timeout: 15_000, maxBuffer: 1024 * 1024 });
    const raw = JSON.parse(stdout.trim() || "[]");
    const processes = Array.isArray(raw) ? raw : [raw];
    return { connections: db.connections, waitingLocks: db.waitingLocks, processes };
  }
  const request = async (user, route, body, timings) => {
    const started = performance.now();
    try {
      const response = await testHttpFetch(`${base}/api/supabase-local/rest/v1/${route}`, {
        method: body ? "POST" : "GET",
        headers: { apikey: apiKey, authorization: `Bearer ${user.token}`, "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } finally { timings.push(performance.now() - started); }
  };
  console.log(`[INFO] Load host ${os.platform()} ${os.arch()}, ${os.cpus().length} logical CPUs, ${Math.round(os.totalmem() / 1024 ** 3)} GiB RAM. CPU and memory are sampled for owned services.`);
  for (const concurrency of [1, 5, 10, 25, 50]) {
    const samples = [await sample()];
    const timings = [];
    const errors = [];
    let sampling = true;
    let timer;
    let wake;
    const sampler = (async () => {
      while (sampling) {
        await new Promise((resolve) => { wake = resolve; timer = setTimeout(resolve, 250); });
        if (sampling) samples.push(await sample());
      }
    })();
    const started = performance.now();
    await Promise.all(users.slice(0, concurrency).map(async (user) => {
      try {
        for (let round = 0; round < 2; round++) {
          await request(user, "rpc/get_my_store_preferences", null, timings);
          await request(user, "rpc/mutate_my_store_preferences", {
            p_operation: "search.add", p_payload: { term: `load-${concurrency}` },
          }, timings);
          const grants = await request(user, `user_role_grants?select=role&user_id=eq.${user.id}`, null, timings);
          if (!Array.isArray(grants) || grants.some((grant) => grant.role !== "sales_manager") || Boolean(grants.length) !== user.staff) {
            throw new Error("Role isolation mismatch");
          }
        }
      } catch (error) { errors.push(error instanceof Error ? error.message : "request failed"); }
    }));
    const elapsed = (performance.now() - started) / 1000;
    sampling = false;
    clearTimeout(timer);
    wake?.();
    await sampler;
    samples.push(await sample());
    const sorted = timings.toSorted((a, b) => a - b);
    const firstCpu = new Map(samples[0].processes.map((p) => [p.Id, p.CPU ?? 0]));
    const lastCpu = samples.at(-1).processes;
    const cpuSeconds = lastCpu.reduce((sum, p) => sum + Math.max(0, (p.CPU ?? 0) - (firstCpu.get(p.Id) ?? 0)), 0);
    const peakMemoryMiB = Math.max(...samples.map((s) => s.processes.reduce((sum, p) => sum + p.WorkingSet64, 0))) / 1024 ** 2;
    const ids = users.slice(0, concurrency).map((u) => `'${u.id}'::uuid`).join(",");
    const integrity = await sql(`select json_build_object('matching', count(*)) from public.user_store_preferences
      where user_id in (${ids}) and recent_searches[1] = 'load-${concurrency}';`);
    const [plan] = await sql(`explain (analyze, buffers, format json) select user_id, updated_at
      from public.user_store_preferences where user_id = '${users[0].id}'::uuid;`);
    console.log(`[LOAD] ${JSON.stringify({ concurrency, requests: timings.length, seconds: +elapsed.toFixed(2),
      meanMs: +(timings.reduce((a, b) => a + b, 0) / (timings.length || 1)).toFixed(1),
      p95Ms: +percentile(sorted, .95).toFixed(1), p99Ms: +percentile(sorted, .99).toFixed(1),
      requestsPerSecond: +(timings.length / elapsed).toFixed(1), failedUsers: errors.length,
      cpuSeconds: +cpuSeconds.toFixed(2), cpuPercentOfOneCore: +(100 * cpuSeconds / elapsed).toFixed(1),
      peakSampledMemoryMiB: Math.round(peakMemoryMiB), queryExecutionMs: plan["Execution Time"],
      querySharedHitBlocks: plan.Plan["Shared Hit Blocks"] ?? 0, samples: samples.length,
      peakConnections: Math.max(...samples.map((s) => s.connections)),
      peakWaitingLocks: Math.max(...samples.map((s) => s.waitingLocks)), integrityMatches: integrity.matching })}`);
    if (errors.length || integrity.matching !== concurrency) throw new Error(`Load check failed at ${concurrency} users (${errors[0] ?? "integrity mismatch"}).`);
  }
}
