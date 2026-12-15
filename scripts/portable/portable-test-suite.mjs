import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { requestHttpsStatus } from "./https-probe.mjs";
import { testHttpFetch } from "./test-http-transport.mjs";
import { runPortableLoadCheck } from "./portable-load-check.mjs";

// Keep the failing route and service health without logging request bodies.
async function fetch(url, init) {
  const target = new URL(url instanceof Request ? url.url : url);
  return fetchWithStage(`local request ${target.pathname}`, url, init);
}

const packageArg = process.argv.indexOf("--package");
const packageInput = path.resolve(packageArg >= 0 ? process.argv[packageArg + 1] : process.env.NODRIA_TEST_PACKAGE || "ENTREGABLE_NODRIA/NODRIA-Portable");
const lanAddressArg = process.argv.indexOf("--lan-address");
const lanAddress = lanAddressArg >= 0 ? process.argv[lanAddressArg + 1] : undefined;
const launcherOnly = process.argv.includes("--launcher-only");
const wslDistributionArg = process.argv.indexOf("--wsl-distribution");
const wslDistribution = wslDistributionArg >= 0 ? process.argv[wslDistributionArg + 1] : undefined;
// Windows services must run from a machine-wide location accessible to LocalService.
// Hosted CI uses a unique ProgramData fixture, retaining spaces in the tested path.
const serviceCi = process.platform === "win32" && process.env.GITHUB_ACTIONS === "true"
  && process.env.NODRIA_TEST_WINDOWS_SERVICE === "true";
const tempBase = serviceCi ? process.env.ProgramData : os.tmpdir();
assertTempBase(tempBase);
const tempRoot = fs.mkdtempSync(path.join(tempBase, "nodria-portable-test-"));

function assertTempBase(base) {
  if (!base || !path.isAbsolute(base) || !fs.statSync(base).isDirectory()) {
    throw new Error("The isolated portable test base must be an existing absolute directory.");
  }
}
const portableScriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const sandbox = path.join(tempRoot, "NODRIA Portable Test Server");
const extractionRoot = path.join(tempRoot, "zip-extracted");
const packageIsZip = path.extname(packageInput).toLowerCase() === ".zip";
const sourcePackage = packageIsZip
  ? path.join(extractionRoot, path.basename(packageInput, path.extname(packageInput)))
  : packageInput;
let postgresStarted = false;
let postgrestProcess;
let appProcess;
let safeToRemoveSandbox = true;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

if (lanAddress !== undefined) {
  assert(net.isIP(lanAddress) === 4, "--lan-address must be a Windows host IPv4 interface address.");
  assert(typeof wslDistribution === "string" && wslDistribution.length > 0,
    "A WSL distribution must be provided with --wsl-distribution for the virtual LAN client check.");
}
assert(wslDistribution === undefined || lanAddress !== undefined,
  "--wsl-distribution requires --lan-address.");

function run(file, args, options = {}) {
  const { includeStdoutOnFailure = false, ...executionOptions } = options;
  try {
    return execFileSync(file, args, {
      stdio: ["ignore", includeStdoutOnFailure ? "pipe" : "ignore", "pipe"],
      timeout: 120_000,
      maxBuffer: 10 * 1024 * 1024,
      windowsHide: true,
      ...executionOptions,
    });
  } catch (error) {
    const stdout = Buffer.isBuffer(error?.stdout) ? error.stdout.toString("utf8").trim()
      : typeof error?.stdout === "string" ? error.stdout.trim() : "";
    const stderr = Buffer.isBuffer(error?.stderr) ? error.stderr.toString("utf8").trim() : "";
    throw new Error([
      error instanceof Error ? error.message : String(error),
      includeStdoutOnFailure ? stdout.slice(-3_000) : "",
      stderr.slice(-3_000),
    ].filter(Boolean).join("\n"));
  }
}

function quotePowerShellLiteral(value) {
  return "'" + String(value).replaceAll("'", "''") + "'";
}

const allocatedTestPorts = new Set();

async function getFreePort() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const port = await new Promise((resolve, reject) => {
      const server = net.createServer();
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        const address = server.address();
        if (!address || typeof address === "string") {
          server.close();
          reject(new Error("Could not reserve a local test port."));
          return;
        }
        const selectedPort = address.port;
        server.close((error) => error ? reject(error) : resolve(selectedPort));
      });
    });
    if (!allocatedTestPorts.has(port)) {
      allocatedTestPorts.add(port);
      return port;
    }
  }
  throw new Error("Could not allocate distinct local ports for the isolated portable test.");
}

function copyPackageWithoutData(source, destination) {
  assert(fs.existsSync(source), "Portable package directory is missing: " + source);
  assert(fs.statSync(source).isDirectory(), "Portable package path must be a directory.");
  assert(!fs.lstatSync(source).isSymbolicLink(), "Portable package root must not be a symbolic link.");
  const excludedTopLevel = new Set(["data", "backups", "logs", "config"]);

  function copyTree(sourcePath, destinationPath, relativePath = "") {
    const topLevel = relativePath.split(path.sep)[0].toLowerCase();
    if (relativePath && excludedTopLevel.has(topLevel)) return;

    const linkStat = fs.lstatSync(sourcePath);
    assert(!linkStat.isSymbolicLink(), "Package contains a symbolic link; build a dereferenced package first: " + relativePath);
    const physicalPath = sourcePath;
    const stat = fs.statSync(physicalPath);
    if (stat.isDirectory()) {
      fs.mkdirSync(destinationPath, { recursive: true });
      for (const name of fs.readdirSync(physicalPath)) {
        const nextRelative = relativePath ? path.join(relativePath, name) : name;
        copyTree(path.join(physicalPath, name), path.join(destinationPath, name), nextRelative);
      }
      return;
    }
    if (stat.isFile()) {
      fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
      fs.copyFileSync(physicalPath, destinationPath, fs.constants.COPYFILE_EXCL);
      return;
    }
    throw new Error("Unsupported file type in portable package: " + relativePath);
  }

  copyTree(source, destination);
}

function signJwt(secret, claims) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const input = header + "." + payload;
  const signature = crypto.createHmac("sha256", secret).update(input).digest("base64url");
  return input + "." + signature;
}

async function waitFor(check, description, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (postgrestProcess?.exitCode !== null && postgrestProcess?.exitCode !== undefined) {
      throw new Error("PostgREST exited during startup.");
    }
    if (appProcess?.exitCode !== null && appProcess?.exitCode !== undefined) {
      throw new Error("The web server exited during startup.");
    }
    try {
      if (await check()) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Timed out waiting for " + description + ".");
}

function spawnOwned(executable, args, options = {}) {
  const { logPath, ...spawnOptions } = options;
  let stdoutFd;
  let stderrFd;
  if (logPath) {
    fs.mkdirSync(path.dirname(logPath), { recursive: true });
    stdoutFd = fs.openSync(logPath + ".stdout.log", "a");
    stderrFd = fs.openSync(logPath + ".stderr.log", "a");
    spawnOptions.stdio = ["ignore", stdoutFd, stderrFd];
  }
  try {
    return spawn(executable, args, { windowsHide: true, stdio: "ignore", ...spawnOptions });
  } finally {
    if (stdoutFd !== undefined) fs.closeSync(stdoutFd);
    if (stderrFd !== undefined) fs.closeSync(stderrFd);
  }
}

async function stopOwned(child, name) {
  if (!child || child.exitCode !== null || child.killed) return;
  const exited = new Promise((resolve) => child.once("exit", resolve));
  child.kill();
  const result = await Promise.race([
    exited.then(() => true),
    new Promise((resolve) => setTimeout(() => resolve(false), 10000)),
  ]);
  if (!result) throw new Error("Could not stop the test-owned " + name + " process.");
}

async function jsonResponse(response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    throw new Error("A test endpoint returned invalid JSON.");
  }
}

function getPowerShellExecutable() {
  const windowsRoot = process.env.SystemRoot ?? process.env.WINDIR;
  const windowsPowerShell = windowsRoot
    ? path.join(windowsRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
    : "powershell.exe";
  assert(fs.existsSync(windowsPowerShell), "Windows PowerShell is unavailable for the launcher lifecycle test.");
  return windowsPowerShell;
}

function safeHostEnvironment() {
  return Object.fromEntries(
    ["PATH", "SystemRoot", "WINDIR", "TEMP", "TMP", "USERPROFILE", "HOMEDRIVE", "HOMEPATH", "COMSPEC", "PATHEXT"]
      .filter((name) => process.env[name])
      .map((name) => [name, process.env[name]]),
  );
}

function spawnPowerShell(executable, scriptPath, args, cwd) {
  const env = safeHostEnvironment();
  const child = spawn(executable, ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptPath, ...args], {
    cwd,
    env,
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
  });
  let output = "";
  let errors = "";
  child.stdout.on("data", (chunk) => { output = (output + chunk.toString()).slice(-8192); });
  child.stderr.on("data", (chunk) => { errors = (errors + chunk.toString()).slice(-8192); });
  return { child, get output() { return output; }, get errors() { return errors; } };
}

async function waitForLauncherMarker(launcher, marker, timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (launcher.output.includes(marker)) return;
    if (launcher.child.exitCode !== null) {
      if (!launcher.child.closed) await new Promise((resolve) => launcher.child.once("close", resolve));
      if (launcher.output.includes(marker)) return;
      throw new Error("The NODRIA Windows launcher exited before reaching its expected state (exit code " + launcher.child.exitCode + ").");
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Timed out waiting for the NODRIA Windows launcher.");
}

async function waitForLauncherHealth(launcher, url, apiKey, timeoutMs = 90_000, caPath) {
  const deadline = Date.now() + timeoutMs;
  let lastResult = "no response received";
  while (Date.now() < deadline) {
    if (launcher.child.exitCode !== null && launcher.child.exitCode !== 0) {
      throw new Error("The NODRIA Windows launcher failed before the server became available.");
    }
    try {
      const response = caPath
        ? await requestHttpsStatus(url, caPath, apiKey, 2_000)
        : await fetch(url, {
          headers: { apikey: apiKey, connection: "close" },
          signal: AbortSignal.timeout(2_000),
        }).then(async (result) => ({ status: result.status, body: await result.text() }));
      const body = response.body;
      if (response.status === 200) {
        let health;
        try { health = JSON.parse(body); } catch { health = null; }
        if (health?.status === "ok" && health?.database === "ok") return;
      }
      lastResult = `HTTP ${response.status}: ${body.slice(0, 300) || "empty response"}`;
    } catch (error) {
      lastResult = error instanceof Error ? error.message : "request failed";
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("The NODRIA Windows launcher did not become healthy (last result: " + lastResult + ").");
}

async function fetchWithStage(stage, url, init) {
  try {
    return await testHttpFetch(url, init);
  } catch (error) {
    const causeCode = typeof error === "object" && error !== null && "cause" in error
      && typeof error.cause === "object" && error.cause !== null && "code" in error.cause
      ? String(error.cause.code)
      : "unknown";
    const target = new URL(url instanceof Request ? url.url : url);
    const health = await probeLocalHealth(target.origin);
    throw new Error(`${stage} could not reach its local service (${error instanceof Error ? error.message : "fetch failed"}; ${causeCode}; target=${target.hostname}:${target.port}; health-after-failure=${health}).`, { cause: error });
  }
}

async function probeLocalHealth(origin) {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) return "not a loopback service";
  return new Promise((resolve) => {
    const request = http.get(new URL("/api/supabase-local/auth/v1/health", origin), {
      headers: { apikey: "portable-anon-key" },
    }, (response) => {
      response.resume();
      response.once("end", () => resolve(`HTTP ${response.statusCode ?? 0}`));
    });
    request.setTimeout(1_000, () => request.destroy(new Error("timeout")));
    request.once("error", (error) => resolve(error instanceof Error && "code" in error ? String(error.code) : "unreachable"));
  });
}

function logFirewallDiagnostics(output) {
  for (const line of output.split(/\r?\n/)) {
    if (line.includes("Reglas entrantes habilitadas") || line.includes("[WARN]")) {
      console.log(line);
    }
  }
}

function getWslPath(windowsPath) {
  return execFileSync("wsl.exe", ["-d", wslDistribution, "--", "wslpath", "-a", windowsPath], {
    encoding: "utf8", timeout: 10_000, windowsHide: true,
  }).replaceAll("\0", "").trim();
}

function runWslHttpsRequest(url, caPath, extraArgs = [], expectedStatus = 200, input = "") {
  const statusMarker = "NODRIA_HTTPS_STATUS=";
  const targetAddress = new URL(url).hostname;
  const caLinuxPath = getWslPath(caPath);
  const output = execFileSync("wsl.exe", [
    "-d", wslDistribution, "--", "curl", "--noproxy", targetAddress, "--silent", "--show-error",
    "--cacert", caLinuxPath, "--max-time", "15", "--output", "-", "--write-out", statusMarker + "%{http_code}",
    ...extraArgs, url,
  ], { encoding: "utf8", input, timeout: 20_000, windowsHide: true }).replaceAll("\0", "");
  const markerIndex = output.lastIndexOf(statusMarker);
  const status = markerIndex >= 0 ? output.slice(markerIndex + statusMarker.length) : "";
  assert(status === String(expectedStatus), `The separate WSL client received HTTP ${status || "unknown"} from ${url}; expected ${expectedStatus}.`);
  return markerIndex >= 0 ? output.slice(0, markerIndex) : output;
}

function getWslRouteSource(address) {
  const output = execFileSync("wsl.exe", [
    "-d", wslDistribution, "--", "ip", "-4", "route", "get", address,
  ], { encoding: "utf8", timeout: 10_000, windowsHide: true }).replaceAll("\0", "");
  const source = /(?:^|\s)src\s+([0-9.]+)/m.exec(output)?.[1];
  assert(source && net.isIP(source) === 4 && source !== address,
    `The WSL client has no separate IPv4 route to the NODRIA host interface (${output.trim()}).`);
  return source;
}

async function waitForChildExit(child, timeoutMs, message) {
  if (child.exitCode !== null) return child.exitCode;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(message)), timeoutMs);
    child.once("exit", (code) => {
      clearTimeout(timeout);
      resolve(code);
    });
  });
}

async function runLauncherLifecycle(root) {
  const executable = getPowerShellExecutable();
  const startScript = path.join(root, "Start-NODRIA.ps1");
  const stopScript = path.join(root, "Stop-NODRIA.ps1");
  const backupScript = path.join(root, "Backup-NODRIA.ps1");
  const restoreScript = path.join(root, "Restore-NODRIA.ps1");
  const diagnosticsScript = path.join(root, "Diagnostico-LAN-NODRIA.ps1");
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  const key = "portable-anon-key";
  let launcher;
  let cleanupFailure = "";
  let primaryFailure = "";
  let serviceInstalled = false;

  try {
    launcher = spawnPowerShell(executable, startScript, ["-Mode", "local", "-Port", String(port)], root);
    await waitForLauncherHealth(launcher, `${base}/api/supabase-local/auth/v1/health`, key);
    await waitForLauncherMarker(launcher, "One-time administrator setup code");

    const diagnostics = run(executable, ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", diagnosticsScript, "-Address", "127.0.0.1", "-Port", String(port)], {
      cwd: root,
      env: safeHostEnvironment(),
      timeout: 90_000,
      encoding: "utf8",
      includeStdoutOnFailure: true,
    });
    // PowerShell may emit its console output using the active Windows code page.
    // Match the stable ASCII portion so localized characters cannot make a
    // healthy diagnostic fail after UTF-8 decoding in Node.
    assert(diagnostics.includes("NODRIA: HTTP 200 en 127.0.0.1:")
      && diagnostics.includes("[PASS] PostgreSQL interno")
      && diagnostics.includes("[PASS] PostgREST interno")
      && diagnostics.includes("[PASS] Bind privado PostgreSQL")
      && diagnostics.includes("[PASS] Bind privado PostgREST")
      && diagnostics.includes("no acredita acceso desde otro dispositivo"),
    "The portable LAN diagnostic did not report the running local services and physical-network limitation. Output: " + diagnostics.slice(-2500));
    logFirewallDiagnostics(diagnostics);
    console.log("[PASS] read-only LAN diagnostics check the app and loopback-only database services");

    const instancePath = path.join(root, "config", "instance.json");
    const instance = JSON.parse(fs.readFileSync(instancePath, "utf8"));
    assert(typeof instance.adminSetupCode === "string" && instance.adminSetupCode.length >= 32,
      "The Windows launcher did not create a per-installation administrator setup code.");
    const signup = await fetchWithStage("launcher administrator signup", `${base}/api/supabase-local/auth/v1/signup`, {
      method: "POST",
      headers: { apikey: key, "content-type": "application/json", origin: base },
      body: JSON.stringify({
        email: "launcher-admin@example.test",
        password: "Launcher-Test-Password-Only-42",
        data: { full_name: "Launcher Administrator", bootstrap_code: instance.adminSetupCode },
      }),
    });
    const created = await jsonResponse(signup);
    assert(signup.status === 200 && created?.access_token && created?.user?.id,
      `The Windows launcher did not accept its first administrator registration (HTTP ${signup.status}).`);

    const backupFileBytes = Buffer.from("NODRIA portable backup attachment fixture", "utf8");
    const backupFileId = crypto.randomUUID();
    const backupFileHash = crypto.createHash("sha256").update(backupFileBytes).digest("hex");
    const backupFile = await fetchWithStage("launcher backup-file write", `${base}/api/supabase-local/rest/v1/rpc/store_my_local_account_file`, {
      method: "POST",
      headers: { apikey: key, authorization: "Bearer " + created.access_token, "content-type": "application/json" },
      body: JSON.stringify({
        p_id: backupFileId, p_file_name: "backup-fixture.txt", p_content_type: "text/plain",
        p_content_base64: backupFileBytes.toString("base64"), p_sha256: backupFileHash,
      }),
    });
    assert(backupFile.status === 200, `Could not persist the portable backup file fixture (HTTP ${backupFile.status}).`);

    run(executable, ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", backupScript], {
      cwd: root,
      env: safeHostEnvironment(),
      timeout: 60_000,
    });
    const backupDirectory = path.join(root, "backups");
    const backupNames = fs.readdirSync(backupDirectory).filter((name) => /^nodria-.*\.dump$/.test(name));
    assert(backupNames.length === 1, "The Windows backup launcher did not create one PostgreSQL archive.");
    const backupPath = path.join(backupDirectory, backupNames[0]);
    assert(fs.existsSync(backupPath + ".json"), "The Windows backup launcher did not create checksum metadata.");
    console.log("[PASS] Windows backup launcher creates an archive with checksum metadata");

    const afterBackupSignup = await fetchWithStage("post-backup fixture signup", `${base}/api/supabase-local/auth/v1/signup`, {
      method: "POST",
      headers: { apikey: key, "content-type": "application/json", origin: base },
      body: JSON.stringify({ email: "after-backup@example.test", password: "After-Backup-Password-Only-42", data: { full_name: "After Backup User" } }),
    });
    assert(afterBackupSignup.status === 200, "Could not add the post-backup restore fixture account.");
    launcher.child.stdin.write("\n");
    launcher.child.stdin.end();
    const firstStartExit = await waitForChildExit(launcher.child, 20_000,
      "The Windows launcher did not finish after administrator registration.");
    assert(firstStartExit === 0 && launcher.output.includes("NODRIA is ready."),
      "The Windows launcher reported false success or did not exit cleanly after first setup.");
    assert(!Object.hasOwn(JSON.parse(fs.readFileSync(instancePath, "utf8")), "adminSetupCode"),
      "The one-time administrator setup code remained in the installation configuration after use.");
    console.log("[PASS] Windows launcher starts from a path with spaces and provisions the first administrator");

    run(executable, ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", stopScript], {
      cwd: root,
      env: safeHostEnvironment(),
      timeout: 45_000,
    });
    launcher = undefined;
    const serviceValidation = run(executable, ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(root, "Install-Service-NODRIA.ps1"), "-ValidateOnly"], {
      cwd: root,
      env: safeHostEnvironment(),
      timeout: 15_000,
      encoding: "utf8",
      includeStdoutOnFailure: true,
    });
    assert(serviceValidation.includes("[PASS] NODRIA Windows service configuration is valid")
      && serviceValidation.includes("no Windows service or ACL was changed"),
    "The portable Windows service configuration failed its non-mutating validation.");
    console.log("[PASS] Windows service configuration validates without changing the Service Control Manager or ACLs");
    if (process.env.NODRIA_TEST_WINDOWS_SERVICE === "true") {
      const installServiceScript = path.join(root, "Install-Service-NODRIA.ps1");
      const installServiceOutput = run(executable, ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", installServiceScript, "-Install", "-StartAfterInstall"], {
        cwd: root,
        env: safeHostEnvironment(),
        timeout: 180_000,
        encoding: "utf8",
        includeStdoutOnFailure: true,
      });
      serviceInstalled = true;
      assert(installServiceOutput.includes("[PASS] NODRIA Windows service is running and health-checked"),
        "NODRIA did not install and health-check under LocalService on this Windows runner.");
      console.log("[PASS] Windows service installs under LocalService and passes an application/database health check");
      run(executable, ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", stopScript], {
        cwd: root,
        env: safeHostEnvironment(),
        timeout: 60_000,
      });
      const uninstallServiceOutput = run(executable, ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(root, "Uninstall-Service-NODRIA.ps1"), "-Uninstall"], {
        cwd: root,
        env: safeHostEnvironment(),
        timeout: 60_000,
        encoding: "utf8",
        includeStdoutOnFailure: true,
      });
      assert(uninstallServiceOutput.includes("[PASS] NODRIA Windows service removed"),
        "NODRIA service removal did not verify SCM removal and data preservation.");
      serviceInstalled = false;
      console.log("[PASS] Windows service stops, uninstalls, and restores service-account ACL grants while preserving its data");
    }
    run(executable, ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", restoreScript, "-BackupPath", backupPath, "-ConfirmRestore"], {
      cwd: root,
      env: safeHostEnvironment(),
      timeout: 120_000,
    });
    launcher = spawnPowerShell(executable, startScript, ["-Mode", "local", "-Port", String(port)], root);
    await waitForLauncherHealth(launcher, `${base}/api/supabase-local/auth/v1/health`, key);
    await waitForLauncherMarker(launcher, "NODRIA is ready.");
    const restartExit = await waitForChildExit(launcher.child, 20_000,
      "The NODRIA launcher did not finish its restart after the initial setup.");
    assert(restartExit === 0, "The Windows launcher failed during restart.");

    const login = await fetchWithStage("restored administrator login", `${base}/api/supabase-local/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: key, "content-type": "application/json", origin: base },
      body: JSON.stringify({ email: "launcher-admin@example.test", password: "Launcher-Test-Password-Only-42" }),
    });
    const session = await jsonResponse(login);
    assert(login.status === 200 && session?.user?.id === created.user.id,
      `The Windows launcher lost its account after restart (HTTP ${login.status}).`);
    const restoredFile = await fetchWithStage("restored account-file download", `${base}/api/supabase-local/rest/v1/rpc/get_my_local_account_file`, {
      method: "POST",
      headers: { apikey: key, authorization: "Bearer " + created.access_token, "content-type": "application/json" },
      body: JSON.stringify({ p_id: backupFileId }),
    });
    const restoredFileData = await jsonResponse(restoredFile);
    assert(restoredFile.status === 200 && restoredFileData?.file_name === "backup-fixture.txt"
      && restoredFileData.content_base64 === backupFileBytes.toString("base64")
      && restoredFileData.sha256 === backupFileHash,
    "The selected backup did not restore the stored account file and its verified metadata.");
    console.log("[PASS] portable PostgreSQL backup and restore retain private file bytes and checksums");
    const removedAccountLogin = await fetchWithStage("post-backup account rejection", `${base}/api/supabase-local/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: key, "content-type": "application/json", origin: base },
      body: JSON.stringify({ email: "after-backup@example.test", password: "After-Backup-Password-Only-42" }),
    });
    assert(removedAccountLogin.status === 400, "Restore did not return the active database to the selected backup snapshot.");
    console.log("[PASS] Windows restore preserves the snapshot and retains later data in the prior database");
    console.log("[PASS] Windows launcher restart preserves the restored administrator account");

    const localizedStopWrapper = path.join(tempRoot, "stop-nodria-es-ES.ps1");
    fs.writeFileSync(localizedStopWrapper, [
      "$ErrorActionPreference = 'Stop'",
      "[System.Threading.Thread]::CurrentThread.CurrentCulture = [System.Globalization.CultureInfo]::GetCultureInfo('es-ES')",
      `try { & ${quotePowerShellLiteral(stopScript)} } catch { Write-Error $_; exit 1 }`,
    ].join("\r\n"), "utf8");
    run(executable, ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", localizedStopWrapper], {
      cwd: root,
      env: safeHostEnvironment(),
      timeout: 45_000,
    });
    launcher = undefined;
    console.log("[PASS] Windows stop launcher shuts down only its recorded services under es-ES culture");
  } catch (error) {
    primaryFailure = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    if (fs.existsSync(path.join(root, "data", "run"))) {
      try {
        run(executable, ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", stopScript], {
          cwd: root,
          env: safeHostEnvironment(),
          timeout: 45_000,
        });
      } catch (error) {
        cleanupFailure = error instanceof Error ? error.message : String(error);
      }
    }
    if (serviceInstalled) {
      try {
        run(executable, ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", path.join(root, "Uninstall-Service-NODRIA.ps1"), "-Uninstall"], {
          cwd: root,
          env: safeHostEnvironment(),
          timeout: 60_000,
        });
        serviceInstalled = false;
      } catch (error) {
        cleanupFailure = error instanceof Error ? error.message : String(error);
      }
    }
    if (launcher?.child.exitCode === null) {
      const exited = new Promise((resolve) => {
        if (launcher.child.exitCode !== null) resolve();
        else launcher.child.once("exit", resolve);
      });
      try { launcher.child.stdin.end("\n"); } catch {}
      await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000))]);
      if (launcher.child.exitCode === null) {
        launcher.child.kill();
        await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000))]);
      }
      if (launcher.child.exitCode === null) cleanupFailure = "The interactive PowerShell launcher did not exit after shutdown.";
    }
    if (cleanupFailure) {
      const cleanupMessage = "Could not confirm clean shutdown of the isolated Windows launcher services: " + cleanupFailure;
      if (primaryFailure) console.error("Launcher cleanup also reported: " + cleanupMessage);
      else throw new Error(cleanupMessage);
    }
  }
}

async function runWslLanClientProbe(root) {
  const executable = getPowerShellExecutable();
  const startScript = path.join(root, "Start-NODRIA.ps1");
  const stopScript = path.join(root, "Stop-NODRIA.ps1");
  const diagnosticsScript = path.join(root, "Diagnostico-LAN-NODRIA.ps1");
  const port = await getFreePort();
  const base = `https://${lanAddress}:${port}`;
  const caPath = path.join(root, "data", "Caddy", "pki", "authorities", "local", "root.crt");
  const key = "portable-anon-key";
  const sourceAddress = getWslRouteSource(lanAddress);
  console.log(`[INFO] Starting isolated LAN server for WSL client ${sourceAddress} -> ${lanAddress}:${port}.`);
  let launcher;
  let primaryFailure = "";
  let cleanupFailure = "";

  try {
    launcher = spawnPowerShell(executable, startScript, [
      "-Mode", "lan", "-Port", String(port), "-InterfaceAddress", lanAddress,
    ], root);
    await waitForLauncherHealth(launcher, `${base}/api/supabase-local/auth/v1/health`, key, 90_000, caPath);
    console.log("[PASS] Isolated LAN server passed HTTPS certificate and database health checks.");
    await waitForLauncherMarker(launcher, "NODRIA is ready at https://");
    await waitForLauncherMarker(launcher, "One-time administrator setup code");
    console.log("[PASS] LAN launcher displays the one-time administrator setup code to its local operator.");

    const diagnostics = run(executable, ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", diagnosticsScript, "-Address", lanAddress, "-Port", String(port)], {
      cwd: root,
      env: safeHostEnvironment(),
      timeout: 90_000,
      encoding: "utf8",
      includeStdoutOnFailure: true,
    });
    // PowerShell's active code page can corrupt accented output when Node
    // decodes it as UTF-8. Match stable ASCII service and health markers.
    assert(diagnostics.includes("NODRIA HTTPS: HTTPS con")
      && diagnostics.includes("[PASS] Bind HTTPS Caddy")
      && diagnostics.includes("Next.js solo escucha en loopback:")
      && diagnostics.includes("[PASS] PostgreSQL interno")
      && diagnostics.includes("[PASS] PostgREST interno")
      && diagnostics.includes("[PASS] Bind privado PostgreSQL")
      && diagnostics.includes("[PASS] Bind privado PostgREST"),
    "The LAN diagnostic did not verify the app and loopback-only database listeners on the selected interface. Output: " + diagnostics.slice(-2500));
    logFirewallDiagnostics(diagnostics);
    console.log("[PASS] LAN diagnostic verified the selected interface and private database listeners.");

    console.log("[INFO] Fetching storefront and assets from the separate WSL client.");
    const storefront = runWslHttpsRequest(base + "/", caPath);
    const firstStaticAsset = [...storefront.matchAll(/(?:src|href)=["']([^"']*_next\/static\/[^"']+)["']/g)]
      .map((match) => match[1].replace(/&amp;/g, "&"))[0];
    assert(firstStaticAsset && storefront.includes("<html"),
      "The separate WSL client response did not contain the NODRIA storefront and a local application asset.");
    const assetUrl = new URL(firstStaticAsset, base);
    assert(assetUrl.origin === base, "A critical WSL-client asset points outside the NODRIA LAN server.");
    runWslHttpsRequest(assetUrl.href, caPath);
    console.log("[PASS] WSL client fetched the storefront and a local JavaScript/CSS asset.");
    runWslHttpsRequest(base + "/api/supabase-local/auth/v1/health", caPath, ["--header", "apikey: " + key]);

    const setupCode = /One-time administrator setup code .*:\s*([a-f0-9]{48})/i.exec(launcher.output)?.[1];
    assert(setupCode, "The isolated LAN server did not reveal its one-time administrator setup code to the local operator.");
    const signupPayload = JSON.stringify({
      email: "wsl-lan-admin@example.test",
      password: "WSL-LAN-Test-Password-Only-42",
      data: { full_name: "WSL LAN Administrator", bootstrap_code: setupCode },
    });
    const signupText = runWslHttpsRequest(
      base + "/api/supabase-local/auth/v1/signup", caPath,
      ["--request", "POST", "--header", "apikey: " + key,
        "--header", "content-type: application/json", "--header", "origin: " + base,
        "--data-binary", "@-"],
      200,
      signupPayload,
    );
    const lanSession = JSON.parse(signupText);
    assert(typeof lanSession.access_token === "string" && typeof lanSession.user?.id === "string",
      "The WSL LAN client did not receive an authenticated session after first-account registration.");
    const userText = runWslHttpsRequest(
      base + "/api/supabase-local/auth/v1/user", caPath,
      ["--header", "apikey: " + key, "--header", "authorization: Bearer " + lanSession.access_token],
    );
    assert(JSON.parse(userText)?.id === lanSession.user.id,
      "The WSL LAN client could not retrieve its authenticated identity over TLS.");
    console.log("[PASS] WSL client registered and authenticated an account over LAN HTTPS.");

    const rejectedCrossOrigin = runWslHttpsRequest(
      base + "/api/supabase-local/auth/v1/signup", caPath,
      ["--request", "POST", "--header", "apikey: " + key,
        "--header", "content-type: application/json", "--header", "origin: https://attacker.invalid",
        "--data-binary", "@-"],
      403,
      JSON.stringify({ email: "blocked@example.test", password: "Invalid-Cross-Origin-Password-Only-42", data: {} }),
    );
    assert(rejectedCrossOrigin.includes("origin_not_allowed"),
      "The LAN gateway did not reject a cross-origin account mutation.");
    launcher.child.stdin.write("\n");
    launcher.child.stdin.end();
    const exitCode = await waitForChildExit(launcher.child, 30_000,
      "The LAN launcher did not finish after first-administrator registration.");
    assert(exitCode === 0 && launcher.output.includes("NODRIA is ready at https://"),
      "The LAN launcher reported an unsuccessful startup after first-administrator registration.");
    const instancePath = path.join(root, "config", "instance.json");
    assert(!Object.hasOwn(JSON.parse(fs.readFileSync(instancePath, "utf8")), "adminSetupCode"),
      "The LAN setup code remained in the installation configuration after use.");
    console.log("[PASS] LAN launcher closes after the WSL administrator is registered and consumes the setup code.");
    console.log(`[PASS] WSL client ${sourceAddress} fetched storefront/assets, registered and authenticated a user over validated HTTPS ${lanAddress}:${port}`);
    console.log("[PASS] LAN gateway rejects a cross-origin mutation while accepting same-origin forwarded HTTPS");
    console.log("[PASS] LAN diagnostics confirm PostgreSQL and PostgREST remain loopback-only");
  } catch (error) {
    primaryFailure = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    if (fs.existsSync(path.join(root, "data", "run"))) {
      try {
        run(executable, ["-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", stopScript], {
          cwd: root,
          env: safeHostEnvironment(),
          timeout: 45_000,
        });
      } catch (error) {
        cleanupFailure = error instanceof Error ? error.message : String(error);
      }
    }
    if (launcher?.child.exitCode === null) {
      const exited = new Promise((resolve) => {
        if (launcher.child.exitCode !== null) resolve();
        else launcher.child.once("exit", resolve);
      });
      try { launcher.child.stdin.end("\n"); } catch {}
      await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000))]);
      if (launcher.child.exitCode === null) {
        launcher.child.kill();
        await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000))]);
      }
      if (launcher.child.exitCode === null) cleanupFailure = "The interactive PowerShell launcher did not exit after shutdown.";
    }
    if (cleanupFailure) {
      const cleanupMessage = "Could not confirm clean shutdown of the isolated Windows LAN launcher: " + cleanupFailure;
      if (primaryFailure) console.error("LAN cleanup also reported: " + cleanupMessage);
      else throw new Error(cleanupMessage);
    }
  }
}

function getWithHostHeader(url, host, headers) {
  const target = new URL(url);
  return new Promise((resolve, reject) => {
    const request = http.request({
      hostname: target.hostname,
      port: target.port,
      path: target.pathname + target.search,
      method: "GET",
      headers: { ...headers, host },
    }, (response) => {
      response.resume();
      response.on("end", () => resolve(response.statusCode ?? 0));
    });
    request.once("error", reject);
    request.end();
  });
}

async function main() {
  const firewallAssessmentTests = run(getPowerShellExecutable(), [
    "-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass",
    "-File", path.join(portableScriptDirectory, "tests", "firewall-rule-assessment.tests.ps1"),
  ], {
    cwd: portableScriptDirectory,
    env: safeHostEnvironment(),
    encoding: "utf8",
    includeStdoutOnFailure: true,
  });
  assert(String(firewallAssessmentTests).includes("PASS firewall rule assessment fixtures"),
    "The PowerShell firewall rule assessment fixtures did not complete successfully.");
  console.log("[PASS] firewall diagnostics distinguish TCP port matches from UDP, disabled, and unrelated rules");
  const serviceHostTests = run(getPowerShellExecutable(), [
    "-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass",
    "-File", path.join(portableScriptDirectory, "tests", "service-host.tests.ps1"),
  ], { cwd: portableScriptDirectory, env: safeHostEnvironment(), encoding: "utf8", includeStdoutOnFailure: true });
  assert(String(serviceHostTests).includes("PASS service host named parameters"), "The service host parameter fixtures failed.");
  console.log("[PASS] Windows service host binds local and LAN arguments correctly");

  if (packageIsZip) {
    assert(fs.existsSync(packageInput) && fs.statSync(packageInput).isFile(), "Portable ZIP artifact is missing.");
    fs.mkdirSync(extractionRoot, { recursive: true });
    console.log("[INFO] Extracting the exact portable ZIP artifact into the isolated test directory.");
    execFileSync("tar", ["-xf", packageInput, "-C", extractionRoot], {
      stdio: "ignore",
      windowsHide: true,
      timeout: 180_000,
    });
    assert(fs.existsSync(sourcePackage), "The ZIP does not contain its expected top-level installation directory.");
  }
  copyPackageWithoutData(sourcePackage, sandbox);

  const root = sandbox;
  const pgBin = path.join(root, "bin", "pgsql", "bin");
  const nodeExe = path.join(root, "bin", "node", "node.exe");
  const postgrestExe = path.join(root, "bin", "postgrest.exe");
  const appServer = path.join(root, "app", "server.js");
  const migrations = path.join(root, "migrations");
  const dbRoot = path.join(tempRoot, "database");
  const logs = path.join(tempRoot, "logs");
  const configRoot = path.join(tempRoot, "config");
  const pgPort = await getFreePort();
  const pgrstPort = await getFreePort();
  const appPort = await getFreePort();
  const secret = crypto.randomBytes(48).toString("hex");
  const anonToken = signJwt(secret, {
    iss: "nodria-local",
    aud: "anon",
    role: "anon",
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
  });
  const apiKey = "portable-anon-key";
  const setupCode = crypto.randomBytes(24).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(setupCode).digest("hex");

  for (const [required, label] of [[nodeExe, "portable Node.js"], [postgrestExe, "PostgREST"], [appServer, "Next.js standalone server"]]) {
    assert(fs.existsSync(required), "Missing " + label + " in the package.");
  }
  for (const name of ["initdb.exe", "pg_ctl.exe", "createdb.exe", "psql.exe"]) {
    assert(fs.existsSync(path.join(pgBin, name)), "Missing PostgreSQL binary " + name + ".");
  }
  for (const required of ["bootstrap-local-db.sql", "local-auth.sql", "z-local-auth-admin-recovery.sql"]) {
    assert(fs.existsSync(path.join(migrations, required)), "Missing required migration " + required + ".");
  }
  const recoveryToolPath = path.join(root, "Administrar-Recuperacion-NODRIA.ps1");
  assert(fs.existsSync(recoveryToolPath), "The portable package is missing its local password recovery utility.");
  const recoveryToolPrefix = fs.readFileSync(recoveryToolPath).subarray(0, 3);
  assert(recoveryToolPrefix.equals(Buffer.from([0xef, 0xbb, 0xbf])),
    "The PowerShell recovery utility must include a UTF-8 BOM for Windows PowerShell 5.1 compatibility.");
  for (const required of ["ARCHITECTURE.md", "STATUS.md", "TESTING.md", "LAN_MODE_EXECUTION.md", "FUNCTIONAL_PARITY_MATRIX.md"]) {
    assert(fs.existsSync(path.join(root, "docs", required)), "The portable release is missing its " + required + " evidence document.");
  }
  assert(fs.existsSync(path.join(root, "Firewall-Rule-Assessment.psm1")),
    "The portable package is missing the LAN firewall assessment module.");

  if (launcherOnly) {
    console.log("[INFO] Running only the isolated Windows launcher, persistence, backup, and restore lifecycle.");
    await runLauncherLifecycle(root);
    console.log("[PASS] isolated Windows launcher lifecycle completed");
    return;
  }

  fs.mkdirSync(dbRoot, { recursive: true });
  fs.mkdirSync(logs, { recursive: true });
  fs.mkdirSync(configRoot, { recursive: true });
  const env = Object.fromEntries(
    ["PATH", "SystemRoot", "WINDIR", "TEMP", "TMP", "USERPROFILE", "HOMEDRIVE", "HOMEPATH", "COMSPEC", "PATHEXT"]
      .filter((name) => process.env[name])
      .map((name) => [name, process.env[name]]),
  );
  Object.assign(env, {
    PGDATA: dbRoot,
    PATH: pgBin + path.delimiter + path.dirname(nodeExe) + path.delimiter + process.env.PATH,
    PGSSLMODE: "disable",
  });
  const initdb = path.join(pgBin, "initdb.exe");
  const pgCtl = path.join(pgBin, "pg_ctl.exe");
  const createdb = path.join(pgBin, "createdb.exe");
  const psql = path.join(pgBin, "psql.exe");

  console.log("[INFO] Initializing the isolated PostgreSQL cluster.");
  run(initdb, ["-D", dbRoot, "-U", "nodria_admin", "-A", "trust", "--no-locale", "-E", "UTF8"], { env });
  fs.appendFileSync(path.join(dbRoot, "postgresql.conf"),
    "\nlisten_addresses = '127.0.0.1'\nport = " + pgPort + "\nmax_connections = 40\nlogging_collector = off\n");
  run(pgCtl, ["start", "-D", dbRoot, "-s", "-w", "-l", path.join(logs, "postgresql.log"), "-o", "-h 127.0.0.1 -p " + pgPort], { env, stdio: "ignore" });
  postgresStarted = true;

  const psqlArgs = ["-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", String(pgPort), "-U", "nodria_admin"];
  console.log("[INFO] Creating an isolated PostgreSQL database and applying the bundled schema.");
  run(createdb, ["-w", "-h", "127.0.0.1", "-p", String(pgPort), "-U", "nodria_admin", "nodria"], { env, timeout: 30_000 });
  run(psql, [...psqlArgs, "-d", "nodria", "-f", path.join(migrations, "bootstrap-local-db.sql")], { env });
  run(psql, [...psqlArgs, "-d", "nodria", "-c", "CREATE ROLE nodria_api LOGIN NOINHERIT; GRANT anon, authenticated, service_role TO nodria_api;"], { env });
  run(psql, [...psqlArgs, "-d", "nodria", "-c", `
    CREATE TABLE private.rls_auto_enable_probe (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY);
    CREATE FUNCTION public.rls_auto_enable() RETURNS event_trigger
      LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
      AS $function$ BEGIN INSERT INTO private.rls_auto_enable_probe DEFAULT VALUES; END; $function$;
    CREATE EVENT TRIGGER nodria_test_rls_auto_enable ON ddl_command_end
      EXECUTE FUNCTION public.rls_auto_enable();
    GRANT CREATE ON SCHEMA private TO authenticated;
  `], { env });
  console.log("[INFO] Installed an isolated event-trigger fixture to verify direct-execute hardening.");
  const projectMigrations = fs.readdirSync(migrations)
    .filter((name) => name.endsWith(".sql") && !["bootstrap-local-db.sql", "local-auth.sql", "seed-demo-users.sql", "z-local-auth-admin-recovery.sql"].includes(name))
    .sort();
  for (let index = 0; index < projectMigrations.length; index += 1) {
    const migration = projectMigrations[index];
    console.log(`[INFO] Applying migration ${index + 1}/${projectMigrations.length}: ${migration}`);
    run(psql, [...psqlArgs, "-d", "nodria", "-f", path.join(migrations, migration)], { env });
  }
  const categoryIntegrityTest = path.resolve(portableScriptDirectory, "../../tests/database/catalog_hierarchy_integrity.sql");
  assert(fs.existsSync(categoryIntegrityTest), "The category hierarchy regression test is missing from the source test suite.");
  run(psql, [...psqlArgs, "-d", "nodria", "-f", categoryIntegrityTest], { env });
  console.log("[PASS] PostgreSQL rejects category cycles and preserves the prior hierarchy");
  const auditIntegrityTest = path.resolve(portableScriptDirectory, "../../tests/database/audit_coverage_integrity.sql");
  assert(fs.existsSync(auditIntegrityTest), "The audit coverage regression test is missing from the source test suite.");
  run(psql, [...psqlArgs, "-d", "nodria", "-f", auditIntegrityTest], { env });
  console.log("[PASS] sensitive role and organization mutations record actor, operation, entity, and changed columns");
  const guestCheckoutTest = path.resolve(portableScriptDirectory, "../../tests/database/guest_checkout.sql");
  assert(fs.existsSync(guestCheckoutTest), "The guest checkout regression test is missing.");
  run(psql, [...psqlArgs, "-d", "nodria", "-f", guestCheckoutTest], { env });
  console.log("[PASS] guest checkout, replay isolation and staff CRM visibility");
  run(psql, [...psqlArgs, "-d", "nodria", "-c", `
    SET ROLE authenticated;
    CREATE TABLE private.rls_auto_enable_acl_probe (id integer PRIMARY KEY);
    RESET ROLE;
  `], { env });
  const eventTriggerAclState = execFileSync(psql, [...psqlArgs, "-d", "nodria", "-At", "-c", `
    SELECT has_function_privilege('anon', 'public.rls_auto_enable()', 'EXECUTE')::text || '|' ||
           has_function_privilege('authenticated', 'public.rls_auto_enable()', 'EXECUTE')::text || '|' ||
           has_function_privilege('service_role', 'public.rls_auto_enable()', 'EXECUTE')::text || '|' ||
           has_function_privilege('nodria_admin', 'public.rls_auto_enable()', 'EXECUTE')::text || '|' ||
           EXISTS (SELECT 1 FROM pg_catalog.pg_event_trigger WHERE evtname = 'nodria_test_rls_auto_enable')::text || '|' ||
           ((SELECT count(*) > 0 FROM private.rls_auto_enable_probe))::text
  `], { env, encoding: "utf8", timeout: 30_000, windowsHide: true }).trim();
  assert(eventTriggerAclState === "false|false|false|true|true|true",
    "The DDL event trigger must remain registered and fire, while API roles cannot invoke its SECURITY DEFINER function directly.");
  console.log("[PASS] API roles cannot directly execute the DDL event-trigger function; its registered trigger still fires");
  const rlsState = execFileSync(psql, [...psqlArgs, "-d", "nodria", "-At", "-c",
    "select count(*)::text || '|' || coalesce(string_agg(relname, ',' order by relname) filter (where not relrowsecurity), '') from pg_catalog.pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')"],
  { env, encoding: "utf8", timeout: 30_000, windowsHide: true }).trim();
  const [publicTableCount, tablesWithoutRls] = rlsState.split("|");
  assert(Number(publicTableCount) > 0 && tablesWithoutRls === "",
    `Public data tables without row-level security were found: ${tablesWithoutRls || "unknown"}.`);
  console.log(`[PASS] row-level security is enabled on all ${publicTableCount} public data tables`);
  console.log("[PASS] portable release contains architecture, status, test, LAN, and functional parity documentation");
  const authUsersAccess = execFileSync(psql, [...psqlArgs, "-d", "nodria", "-At", "-c",
    "select exists (select 1 from (values ('anon'), ('authenticated'), ('service_role')) as api_roles(role_name) where pg_catalog.has_table_privilege(role_name, 'auth.users', 'SELECT') or pg_catalog.has_table_privilege(role_name, 'auth.users', 'INSERT') or pg_catalog.has_table_privilege(role_name, 'auth.users', 'UPDATE') or pg_catalog.has_table_privilege(role_name, 'auth.users', 'DELETE'))"],
  { env, encoding: "utf8", timeout: 30_000, windowsHide: true }).trim();
  assert(authUsersAccess === "f", "A PostgREST API role has direct access to auth.users.");
  console.log("[PASS] API roles cannot read or mutate auth.users directly");
  run(psql, [...psqlArgs, "-d", "nodria", "-f", path.join(migrations, "local-auth.sql")], { env });
  run(psql, [...psqlArgs, "-d", "nodria", "-f", path.join(migrations, "z-local-auth-admin-recovery.sql")], { env });
  console.log("[PASS] portable authentication migrations apply in dependency order");
  run(psql, [...psqlArgs, "-d", "nodria", "-c",
    "insert into private.local_auth_setup_codes(token_hash) values ('" + tokenHash + "')"], { env });

  const configPath = path.join(configRoot, "postgrest.conf");
  const dbUri = "postgresql://nodria_api@127.0.0.1:" + pgPort + "/nodria";
  fs.writeFileSync(configPath,
    'db-uri = "' + dbUri + '"\n' +
    'db-schemas = "public"\n' +
    'db-anon-role = "anon"\n' +
    'db-pre-request = "private.check_local_auth_session"\n' +
    'jwt-secret = "' + secret + '"\n' +
    'server-host = "127.0.0.1"\n' +
    "server-port = " + pgrstPort + "\n",
    "utf8");

  const postgrestEnv = { ...env, PGRST_DB_URI: dbUri };
  postgrestProcess = spawnOwned(postgrestExe, [configPath], {
    cwd: root,
    env: postgrestEnv,
    logPath: path.join(logs, "postgrest"),
  });
  await waitFor(async () => {
    const response = await fetch("http://127.0.0.1:" + pgrstPort + "/");
    return response.status < 500;
  }, "PostgREST readiness");

  const appEnv = {
    ...env,
    PORT: String(appPort),
    HOSTNAME: "127.0.0.1",
    NODE_ENV: "production",
    NODRIA_PORTABLE_RUNTIME: "true",
    NODRIA_NETWORK_MODE: "local",
    NODRIA_ALLOWED_HOSTS: "127.0.0.1:" + appPort + ",localhost:" + appPort + ",192.0.2.10:" + appPort,
    NEXT_PUBLIC_PORTABLE_EDITION: "true",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3000/api/supabase-local",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: apiKey,
    POSTGREST_INTERNAL_URL: "http://127.0.0.1:" + pgrstPort,
    PGRST_JWT_SECRET: secret,
  };
  appProcess = spawnOwned(nodeExe, [appServer], {
    cwd: path.join(root, "app"),
    env: appEnv,
    logPath: path.join(logs, "app"),
  });

  const base = "http://127.0.0.1:" + appPort;
  const keyHeaders = { apikey: apiKey, "content-type": "application/json" };
  await waitFor(async () => {
    const response = await fetch(base + "/api/supabase-local/auth/v1/health", { headers: keyHeaders });
    return response.status === 200;
  }, "NODRIA HTTP health");
  const home = await fetch(base + "/");
  assert(home.status === 200, "The public storefront did not return HTTP 200.");
  const homeHtml = await home.text();
  const staticAssets = [...homeHtml.matchAll(/(?:src|href)=["']([^"']*_next\/static\/[^"']+)["']/g)]
    .map((match) => match[1].replace(/&amp;/g, "&"));
  assert(staticAssets.length > 0, "The storefront HTML did not reference its local Next.js assets.");
  for (const assetPath of new Set(staticAssets)) {
    const assetUrl = new URL(assetPath, base);
    assert(assetUrl.origin === base, "A critical Next.js asset points outside the portable server.");
    const assetResponse = await fetch(assetUrl);
    assert(assetResponse.status === 200, `A critical Next.js browser asset failed to load (${assetUrl.pathname}, HTTP ${assetResponse.status}).`);
  }
  console.log("[PASS] standalone application starts and serves the storefront");
  console.log(`[PASS] all ${new Set(staticAssets).size} referenced Next.js browser assets load from the portable server`);
  const simulatedLanHost = "192.0.2.10:" + appPort;
  const lanHomeStatus = await getWithHostHeader(base + "/", simulatedLanHost, {});
  assert(lanHomeStatus === 200, `A second LAN host could not load the storefront (HTTP ${lanHomeStatus}).`);
  const lanHealthStatus = await getWithHostHeader(
    base + "/api/supabase-local/auth/v1/health", simulatedLanHost,
    { apikey: apiKey, origin: "http://" + simulatedLanHost },
  );
  assert(lanHealthStatus === 200, `A second LAN host could not use the authenticated gateway (HTTP ${lanHealthStatus}).`);
  console.log("[PASS] LAN Host and Origin routing accepts a second client address");

  const created = await fetch(base + "/api/supabase-local/auth/v1/signup", {
    method: "POST",
    headers: { ...keyHeaders, origin: base },
    body: JSON.stringify({
      email: "portable-admin@example.test",
      password: "Local-Test-Password-Only-42",
      data: { full_name: "Portable Administrator", bootstrap_code: setupCode, roles: ["super_admin"] },
    }),
  });
  assert(created.status === 200, "First administrator signup did not return HTTP 200.");
  const adminSession = await jsonResponse(created);
  assert(adminSession?.user?.id && adminSession.access_token && adminSession.refresh_token, "Signup did not return a persisted user session.");
  console.log("[PASS] first administrator receives a real local account and session");

  const accessHeaders = {
    ...keyHeaders,
    authorization: "Bearer " + adminSession.access_token,
  };
  const currentUserResponse = await fetch(base + "/api/supabase-local/auth/v1/user", { headers: accessHeaders });
  assert(currentUserResponse.status === 200, "The authenticated user endpoint rejected the active session.");
  const currentUser = await jsonResponse(currentUserResponse);
  assert(currentUser.id === adminSession.user.id, "Auth user ID does not match the session subject.");
  console.log("[PASS] signed-in user is resolved from the central database");

  const adminRolesResponse = await fetch(
    base + "/api/supabase-local/rest/v1/user_role_grants?select=role&user_id=eq." + adminSession.user.id,
    { headers: accessHeaders },
  );
  if (adminRolesResponse.status !== 200) {
    const detail = (await adminRolesResponse.text()).slice(0, 400);
    throw new Error(`The authenticated administrator could not read its persisted role grants (HTTP ${adminRolesResponse.status}): ${detail}`);
  }
  const adminRoles = await jsonResponse(adminRolesResponse);
  assert(Array.isArray(adminRoles) && adminRoles.some((grant) => grant.role === "super_admin"), "The one-time setup code did not grant super_admin in the database.");
  console.log("[PASS] initial administrator role is stored in the role-grant table");

  const adminCodeReplay = await fetch(base + "/api/supabase-local/auth/v1/signup", {
    method: "POST",
    headers: keyHeaders,
    body: JSON.stringify({
      email: "second-admin@example.test",
      password: "Local-Test-Password-Only-45",
      data: { full_name: "Second Administrator", bootstrap_code: setupCode },
    }),
  });
  assert(adminCodeReplay.status === 400, "The one-time administrator setup code was accepted twice.");
  console.log("[PASS] installation administrator code is single use");

  const anonCatalog = await fetch(base + "/api/supabase-local/rest/v1/products?select=id&limit=1", {
    headers: { ...keyHeaders, authorization: "Bearer " + anonToken },
  });
  assert(anonCatalog.status === 200, "The read-only anonymous storefront could not query the published catalog.");
  const catalogAssetsResponse = await fetch(
    base + "/api/supabase-local/rest/v1/products?select=id,image_url&is_published=eq.true&limit=500",
    { headers: { ...keyHeaders, authorization: "Bearer " + anonToken } },
  );
  assert(catalogAssetsResponse.status === 200, "The portable server could not read published catalog image references.");
  const catalogAssets = await jsonResponse(catalogAssetsResponse);
  const publicRoot = path.resolve(root, "app", "public");
  const unavailableAssets = Array.isArray(catalogAssets) ? catalogAssets.filter((product) => {
    if (typeof product.image_url !== "string" || !product.image_url.startsWith("/")) return true;
    const assetPath = path.resolve(publicRoot, "." + product.image_url);
    return !assetPath.startsWith(publicRoot + path.sep) || !fs.existsSync(assetPath);
  }) : [];
  assert(Array.isArray(catalogAssets) && catalogAssets.length > 0 && unavailableAssets.length === 0,
    `Published catalog contains images unavailable offline (${unavailableAssets.length} missing or remote).`);
  console.log(`[PASS] all ${catalogAssets.length} published product images are bundled locally`);
  const builderAssetsPath = path.join(publicRoot, "images", "pc-builder");
  const builderAssets = fs.readdirSync(builderAssetsPath)
    .filter((name) => /^.+\.jpg$/i.test(name));
  const invalidBuilderAssets = builderAssets.filter((name) => {
    const assetPath = path.join(builderAssetsPath, name);
    const image = fs.readFileSync(assetPath);
    return image.length < 1_000 || image[0] !== 0xff || image[1] !== 0xd8 || image[2] !== 0xff;
  });
  assert(builderAssets.length === 64 && invalidBuilderAssets.length === 0,
    `Expected 64 locally bundled PC Builder JPEGs; found ${builderAssets.length} files and ${invalidBuilderAssets.length} invalid images.`);
  console.log("[PASS] all 64 PC Builder reference images are bundled as local JPEGs");
  const anonymousWrite = await fetch(base + "/api/supabase-local/rest/v1/user_role_grants", {
    method: "POST",
    headers: { ...keyHeaders, authorization: "Bearer " + anonToken, prefer: "return=representation" },
    body: JSON.stringify({ user_id: adminSession.user.id, role: "super_admin" }),
  });
  assert(anonymousWrite.status >= 400, "An anonymous request wrote an administrative role grant.");
  console.log("[PASS] anonymous catalog access is read only");

  const catalogResponse = await fetch(
    base + "/api/supabase-local/rest/v1/products?select=id&limit=1",
    { headers: accessHeaders },
  );
  assert(catalogResponse.status === 200, "Authenticated PostgREST catalog read failed.");
  const catalog = await jsonResponse(catalogResponse);
  assert(Array.isArray(catalog), "PostgREST catalog response was not a list.");
  console.log("[PASS] browser-facing gateway reaches central PostgREST");

  const tamperedToken = adminSession.access_token.slice(0, -1) + (adminSession.access_token.endsWith("a") ? "b" : "a");
  const invalidTokenResponse = await fetch(base + "/api/supabase-local/auth/v1/user", {
    headers: { ...keyHeaders, authorization: "Bearer " + tamperedToken },
  });
  assert(invalidTokenResponse.status === 401, "The gateway accepted a modified signed token.");
  const serviceRoleToken = signJwt(secret, {
    iss: "nodria-local", aud: "authenticated", role: "service_role",
    iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 60,
  });
  const serviceRoleBrowserRequest = await fetch(base + "/api/supabase-local/rest/v1/products?select=id&limit=1", {
    headers: { ...keyHeaders, authorization: "Bearer " + serviceRoleToken },
  });
  assert(serviceRoleBrowserRequest.status === 401, "The browser gateway accepted a privileged service-role token.");
  const requireFromProject = createRequire(import.meta.url);
  const { createClient } = requireFromProject("@supabase/supabase-js");
  const privilegedClient = createClient(base + "/api/supabase-local", apiKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set("authorization", "Bearer " + serviceRoleToken);
        return fetch(input, { ...init, headers, redirect: "error" });
      },
    },
  });
  const { error: serviceRoleRpcError } = await privilegedClient.rpc("resolve_demo_payment", {
    p_order_id: crypto.randomUUID(),
    p_outcome: "approved",
    p_event_id: crypto.randomUUID(),
  });
  assert(serviceRoleRpcError?.code === "P0002",
    "The server service client could not reach its allow-listed RPC or reached an unexpected database path.");
  const disallowedServiceRpc = await fetch(base + "/api/supabase-local/rest/v1/rpc/place_order", {
    method: "POST",
    headers: { ...keyHeaders, authorization: "Bearer " + serviceRoleToken },
    body: JSON.stringify({}),
  });
  assert(disallowedServiceRpc.status === 401, "A service-role token reached an RPC outside the server allow-list.");
  console.log("[PASS] service-role tokens reach only allow-listed server RPCs");

  const replayResponse = await fetch(base + "/api/supabase-local/auth/v1/token?grant_type=refresh_token", {
    method: "POST",
    headers: keyHeaders,
    body: JSON.stringify({ refresh_token: adminSession.refresh_token }),
  });
  assert(replayResponse.status === 200, "Valid refresh token could not rotate the session.");
  const rotatedSession = await jsonResponse(replayResponse);
  assert(rotatedSession.refresh_token && rotatedSession.refresh_token !== adminSession.refresh_token, "Refresh token was not rotated.");
  const replayedOldToken = await fetch(base + "/api/supabase-local/auth/v1/token?grant_type=refresh_token", {
    method: "POST",
    headers: keyHeaders,
    body: JSON.stringify({ refresh_token: adminSession.refresh_token }),
  });
  assert(replayedOldToken.status === 400, "A rotated refresh token was accepted a second time.");
  console.log("[PASS] refresh-token rotation rejects replay");

  const racedSignups = await Promise.all([1, 2].map((suffix) => fetch(base + "/api/supabase-local/auth/v1/signup", {
    method: "POST",
    headers: keyHeaders,
    body: JSON.stringify({
      email: "race-condition@example.test",
      password: "Local-Test-Password-Only-46",
      data: { full_name: "Concurrent Account " + suffix },
    }),
  })));
  assert(racedSignups.filter((response) => response.status === 200).length === 1,
    "Concurrent account creation created duplicate identities or failed to produce one account.");
  console.log("[PASS] concurrent signup preserves unique email identity");

  const otherSignup = await fetch(base + "/api/supabase-local/auth/v1/signup", {
    method: "POST",
    headers: keyHeaders,
    body: JSON.stringify({
      email: "portable-customer@example.test",
      password: "Local-Test-Password-Only-43",
      data: { full_name: "Portable Customer", roles: ["super_admin"] },
    }),
  });
  assert(otherSignup.status === 200, "A regular local account could not register.");
  const customerSession = await jsonResponse(otherSignup);
  assert(customerSession.user.id !== adminSession.user.id, "Separate accounts received the same identity.");
  const customerRolesResponse = await fetch(
    base + "/api/supabase-local/rest/v1/user_role_grants?select=role&user_id=eq." + customerSession.user.id,
    { headers: { ...keyHeaders, authorization: "Bearer " + customerSession.access_token } },
  );
  assert(customerRolesResponse.status === 200, "The customer role isolation query failed.");
  const customerRoles = await jsonResponse(customerRolesResponse);
  assert(Array.isArray(customerRoles) && customerRoles.length === 0, "Normal signup inherited an administrative role.");
  const privilegeAttempt = await fetch(base + "/api/supabase-local/rest/v1/user_role_grants", {
    method: "POST",
    headers: {
      ...keyHeaders,
      authorization: "Bearer " + customerSession.access_token,
      "content-type": "application/json",
      prefer: "return=representation",
    },
    body: JSON.stringify({ user_id: customerSession.user.id, role: "super_admin" }),
  });
  assert(privilegeAttempt.status >= 400, "A normal account could assign itself an administrative role.");
  console.log("[PASS] user metadata cannot grant elevated roles");

  const customerHeaders = { ...keyHeaders, authorization: "Bearer " + customerSession.access_token };
  const fileBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]);
  const fileId = crypto.randomUUID();
  const fileHash = crypto.createHash("sha256").update(fileBytes).digest("hex");
  const fileRpc = (functionName, parameters, headers = customerHeaders) => fetch(
    base + "/api/supabase-local/rest/v1/rpc/" + functionName,
    { method: "POST", headers, body: JSON.stringify(parameters) },
  );
  const fileParameters = {
    p_id: fileId, p_file_name: "fixture.png", p_content_type: "image/png",
    p_content_base64: fileBytes.toString("base64"), p_sha256: fileHash,
  };
  const storedFile = await fileRpc("store_my_local_account_file", fileParameters);
  assert(storedFile.status === 200, `The account file RPC rejected valid content (HTTP ${storedFile.status}).`);
  const fileRetry = await fileRpc("store_my_local_account_file", fileParameters);
  assert(fileRetry.status === 200, "Retrying a file registration created a duplicate or failed to return its original record.");
  const listedFilesResponse = await fileRpc("list_my_account_files", {});
  const listedFiles = await jsonResponse(listedFilesResponse);
  assert(listedFilesResponse.status === 200 && Array.isArray(listedFiles) && listedFiles.length === 1
    && listedFiles[0].id === fileId && listedFiles[0].sha256 === fileHash,
  "Account files are missing, duplicated, or not bound to the authenticated user.");
  const otherUserFile = await fileRpc("get_my_local_account_file", { p_id: fileId }, {
    ...keyHeaders, authorization: "Bearer " + rotatedSession.access_token,
  });
  const otherUserFileBody = await jsonResponse(otherUserFile);
  assert(otherUserFile.status === 200 && otherUserFileBody === null,
    `A different authenticated account could retrieve another user's file bytes (HTTP ${otherUserFile.status}; body ${JSON.stringify(otherUserFileBody)}).`);
  const directFileRead = await fetch(base + "/api/supabase-local/rest/v1/account_files?select=id", { headers: customerHeaders });
  assert(directFileRead.status >= 400, "Authenticated users can bypass account-file RPC authorization with direct table reads.");
  const badFileHash = await fileRpc("store_my_local_account_file", { ...fileParameters, p_id: crypto.randomUUID(), p_sha256: "0".repeat(64) });
  assert(badFileHash.status === 400, "The database accepted a file whose content did not match its SHA-256 metadata.");

  const largeFilePayload = {
    ...fileParameters,
    p_id: crypto.randomUUID(),
    p_content_base64: Buffer.alloc(825_000).toString("base64"),
    p_sha256: "0".repeat(64),
  };
  const largeFileRpc = await fileRpc("store_my_local_account_file", largeFilePayload);
  assert(largeFileRpc.status === 400, `The bounded file RPC was blocked by the generic 1 MiB gateway limit or accepted invalid data (HTTP ${largeFileRpc.status}).`);
  const largeUnrelatedRpc = await fileRpc("get_my_local_account_file", {
    p_id: fileId, unused: "x".repeat(1_100_000),
  });
  assert(largeUnrelatedRpc.status === 413, "The larger file-upload limit leaked to unrelated gateway RPCs.");
  const deletedFile = await fileRpc("delete_my_local_account_file", { p_id: fileId });
  assert(deletedFile.status === 200 && await jsonResponse(deletedFile) === true,
    "The owning account could not remove its local file through the protected RPC.");
  const emptyFiles = await jsonResponse(await fileRpc("list_my_account_files", {}));
  assert(Array.isArray(emptyFiles) && emptyFiles.length === 0, "Deleting a file did not clear the account's central file list.");
  console.log("[PASS] account files are owner-isolated, retry-safe, checksum-verified, deletable, and gateway-size bounded");

  const variantsUrl = new URL(base + "/api/supabase-local/rest/v1/product_variants");
  variantsUrl.searchParams.set("select", "id,product_id,products!inner(is_published)");
  variantsUrl.searchParams.set("is_active", "eq.true");
  variantsUrl.searchParams.set("products.is_published", "eq.true");
  variantsUrl.searchParams.set("limit", "20");
  const variantsResponse = await fetch(variantsUrl, { headers: customerHeaders });
  assert(variantsResponse.status === 200, "The customer could not resolve published variants for its cart.");
  const sellableVariants = await jsonResponse(variantsResponse);
  const sellableVariant = Array.isArray(sellableVariants) ? sellableVariants[0] : null;
  assert(sellableVariant?.id && sellableVariant?.product_id, "The isolated database did not provide a published variant cart fixture.");

  const cartRpc = async (operation, items) => fetch(base + "/api/supabase-local/rest/v1/rpc/mutate_my_cart", {
    method: "POST",
    headers: customerHeaders,
    body: JSON.stringify({ p_operation: operation, p_items: items }),
  });
  const initialCartAdd = await cartRpc("add", [{ variantId: sellableVariant.id, quantity: 2 }]);
  assert(initialCartAdd.status === 200, `Authenticated cart RPC rejected a valid add (HTTP ${initialCartAdd.status}).`);
  const customerCartsUrl = new URL(base + "/api/supabase-local/rest/v1/carts");
  customerCartsUrl.searchParams.set("select", "id,user_id,status");
  customerCartsUrl.searchParams.set("status", "eq.active");
  customerCartsUrl.searchParams.set("user_id", "eq." + customerSession.user.id);
  const activeCartResponse = await fetch(customerCartsUrl, { headers: customerHeaders });
  assert(activeCartResponse.status === 200, "The authenticated account could not read its active cart.");
  const activeCarts = await jsonResponse(activeCartResponse);
  assert(Array.isArray(activeCarts) && activeCarts.length === 1 && activeCarts[0].user_id === customerSession.user.id,
    "The account cart was missing, duplicated, or owned by another user.");

  const cartLinesUrl = new URL(base + "/api/supabase-local/rest/v1/cart_items");
  cartLinesUrl.searchParams.set("select", "cart_id,variant_id,quantity");
  cartLinesUrl.searchParams.set("cart_id", "eq." + activeCarts[0].id);
  cartLinesUrl.searchParams.set("variant_id", "eq." + sellableVariant.id);
  const addRaces = await Promise.all(Array.from({ length: 5 }, () =>
    cartRpc("add", [{ variantId: sellableVariant.id, quantity: 1 }]),
  ));
  assert(addRaces.every((response) => response.status === 200), "Concurrent shared-cart adds did not all complete.");
  const racedLineResponse = await fetch(cartLinesUrl, { headers: customerHeaders });
  const racedLines = await jsonResponse(racedLineResponse);
  assert(racedLineResponse.status === 200 && Array.isArray(racedLines) && racedLines.length === 1 && racedLines[0].quantity === 7,
    "Concurrent additions lost updates or duplicated the cart line.");

  const setCartQuantity = await cartRpc("set", [{ variantId: sellableVariant.id, quantity: 4 }]);
  assert(setCartQuantity.status === 200, "The customer could not set a shared cart quantity.");
  const mergePayload = [{ variantId: sellableVariant.id, quantity: 2 }];
  const mergeAttempts = await Promise.all([cartRpc("merge", mergePayload), cartRpc("merge", mergePayload)]);
  assert(mergeAttempts.every((response) => response.status === 200), "Retryable guest-cart import failed.");
  const mergedLinesResponse = await fetch(cartLinesUrl, { headers: customerHeaders });
  const mergedLines = await jsonResponse(mergedLinesResponse);
  assert(mergedLinesResponse.status === 200 && mergedLines.length === 1 && mergedLines[0].quantity === 4,
    "A repeated guest-cart import duplicated an existing shared quantity.");

  const currentAdminHeaders = { ...keyHeaders, authorization: "Bearer " + rotatedSession.access_token };
  const refreshedPeerCartResponse = await fetch(customerCartsUrl, { headers: currentAdminHeaders });
  const peerCarts = await jsonResponse(refreshedPeerCartResponse);
  assert(refreshedPeerCartResponse.status === 200 && Array.isArray(peerCarts) && peerCarts.length === 0,
    `A different authenticated user could read another account's cart (HTTP ${refreshedPeerCartResponse.status}, rows ${Array.isArray(peerCarts) ? peerCarts.length : "invalid"}).`);
  const directCartWrite = await fetch(base + "/api/supabase-local/rest/v1/cart_items", {
    method: "POST",
    headers: { ...customerHeaders, prefer: "return=representation" },
    body: JSON.stringify({ cart_id: activeCarts[0].id, variant_id: sellableVariant.id, quantity: 1 }),
  });
  assert(directCartWrite.status >= 400, "Authenticated users can bypass the serialized cart RPC with direct table writes.");
  const removeCartLine = await cartRpc("remove", [{ variantId: sellableVariant.id }]);
  assert(removeCartLine.status === 200, "The customer could not remove a shared cart line.");
  const removedLinesResponse = await fetch(cartLinesUrl, { headers: customerHeaders });
  const removedLines = await jsonResponse(removedLinesResponse);
  assert(removedLinesResponse.status === 200 && Array.isArray(removedLines) && removedLines.length === 0,
    "Removing a cart item did not persist centrally.");
  console.log("[PASS] shared carts are owner-isolated, retry-safe and retain concurrent increments");

  const preferencesRpc = async (functionName, parameters, headers = customerHeaders) => fetch(
    base + "/api/supabase-local/rest/v1/rpc/" + functionName,
    { method: "POST", headers, body: JSON.stringify(parameters) },
  );
  const readCustomerPreferences = async (headers = customerHeaders) => {
    const response = await preferencesRpc("get_my_store_preferences", {}, headers);
    assert(response.status === 200, `The account preference RPC failed (HTTP ${response.status}).`);
    return jsonResponse(response);
  };
  const mutateCustomerPreferences = (operation, payload) => preferencesRpc(
    "mutate_my_store_preferences", { p_operation: operation, p_payload: payload },
  );
  const emptyPreferences = await readCustomerPreferences();
  assert(emptyPreferences && Array.isArray(emptyPreferences.favorites) && emptyPreferences.favorites.length === 0
    && Array.isArray(emptyPreferences.compareProductIds) && emptyPreferences.compareProductIds.length === 0
    && Array.isArray(emptyPreferences.recentSearches) && emptyPreferences.recentSearches.length === 0
    && Array.isArray(emptyPreferences.savedBuilds) && emptyPreferences.savedBuilds.length === 0,
  "A new account did not receive an empty, user-scoped preference document.");

  const favoriteRaces = await Promise.all(Array.from({ length: 5 }, () =>
    mutateCustomerPreferences("favorite.add", { productId: sellableVariant.product_id }),
  ));
  const favoriteResults = await Promise.all(favoriteRaces.map(async (response) => ({
    status: response.status,
    error: response.status === 200 ? "" : await response.clone().json().then((body) =>
      [body.code, body.message].filter(Boolean).join(": ").slice(0, 180)).catch(() => "invalid error response"),
  })));
  assert(favoriteResults.every((response) => response.status === 200),
    `Concurrent idempotent favorite additions failed: ${favoriteResults.filter((response) => response.status !== 200).map((response) => `HTTP ${response.status} ${response.error}`).join("; ")}`);
  let accountPreferences = await readCustomerPreferences();
  assert(accountPreferences.favorites.length === 1 && accountPreferences.favorites[0] === sellableVariant.product_id,
    "Concurrent favorite writes produced duplicates or lost the account state.");

  const compareAdd = await mutateCustomerPreferences("compare.add", { productId: sellableVariant.product_id });
  const searchAdd = await mutateCustomerPreferences("search.add", { term: "switch poe" });
  assert(compareAdd.status === 200 && searchAdd.status === 200, "The account could not save comparison and search preferences.");
  const serverBuild = {
    id: "server-build",
    name: "Configuración central",
    savedAt: new Date().toISOString(),
    selection: { cpu: null, motherboard: null, memory: null, case: null, gpu: null, psu: null, storage: null, cooler: null },
  };
  const upsertServerBuild = await mutateCustomerPreferences("build.upsert", { build: serverBuild });
  assert(upsertServerBuild.status === 200, "A saved PC Builder configuration could not be persisted.");

  const guestBuilds = [
    { ...serverBuild, name: "Versión antigua del mismo montaje" },
    { ...serverBuild, id: "guest-build", name: "Montaje importado" },
  ];
  const guestState = {
    favorites: [sellableVariant.product_id, sellableVariant.product_id],
    compareProductIds: [sellableVariant.product_id],
    recentSearches: ["switch poe", "router wifi"],
    savedBuilds: guestBuilds,
  };
  const guestMerges = await Promise.all([
    mutateCustomerPreferences("merge", guestState),
    mutateCustomerPreferences("merge", guestState),
  ]);
  assert(guestMerges.every((response) => response.status === 200), "A retryable guest preference merge failed.");
  accountPreferences = await readCustomerPreferences();
  assert(accountPreferences.favorites.length === 1 && accountPreferences.compareProductIds.length === 1,
    "Guest merge introduced duplicate product preferences.");
  assert(accountPreferences.recentSearches.length === 2, "Guest search import duplicated terms or lost a unique search.");
  assert(accountPreferences.savedBuilds.length === 2
    && accountPreferences.savedBuilds[0].name === "Configuración central"
    && new Set(accountPreferences.savedBuilds.map((build) => build.id)).size === 2,
  "Guest merge overwrote an account build or duplicated a saved configuration.");

  const adminPreferenceHeaders = { ...keyHeaders, authorization: "Bearer " + rotatedSession.access_token };
  const adminPreferences = await readCustomerPreferences(adminPreferenceHeaders);
  assert(adminPreferences.favorites.length === 0 && adminPreferences.savedBuilds.length === 0,
    "A different account could read another user's storefront preferences.");
  const directPreferences = await fetch(base + "/api/supabase-local/rest/v1/user_store_preferences?select=user_id", {
    headers: customerHeaders,
  });
  assert(directPreferences.status >= 400, "Authenticated users can bypass the owner-scoped preference RPC with direct table reads.");

  const clearOperations = await Promise.all([
    mutateCustomerPreferences("favorite.remove", { productId: sellableVariant.product_id }),
    mutateCustomerPreferences("compare.clear", {}),
    mutateCustomerPreferences("search.clear", {}),
    mutateCustomerPreferences("build.remove", { id: "server-build" }),
    mutateCustomerPreferences("build.remove", { id: "guest-build" }),
  ]);
  assert(clearOperations.every((response) => response.status === 200), "The test account preferences could not be reset safely.");
  accountPreferences = await readCustomerPreferences();
  assert(accountPreferences.favorites.length === 0 && accountPreferences.compareProductIds.length === 0
    && accountPreferences.recentSearches.length === 0 && accountPreferences.savedBuilds.length === 0,
  "Preference cleanup did not leave an empty test account state.");
  console.log("[PASS] account preferences are transactional, retry-safe and isolated across users");

  const { chromium } = requireFromProject("@playwright/test");
  const browser = await chromium.launch({ headless: true });
  const externalRequests = [];
  async function newOfflinePage() {
    const context = await browser.newContext({ serviceWorkers: "block" });
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      const imageSource = url.pathname === "/_next/image" ? url.searchParams.get("url") : null;
      if ((["http:", "https:"].includes(url.protocol) && url.origin !== base)
        || (imageSource && /^https?:\/\//i.test(imageSource))) {
        externalRequests.push(url.host + url.pathname);
        await route.abort("blockedbyclient");
      } else {
        await route.continue();
      }
    });
    return context.newPage();
  }
  try {
    async function signIn(page, email, password) {
      const browserIssues = [];
      page.on("requestfailed", (request) => {
        const pathname = new URL(request.url()).pathname;
        browserIssues.push(`${pathname}: ${request.failure()?.errorText ?? "request failed"}`);
      });
      page.on("pageerror", (error) => browserIssues.push(`page error: ${error.message.slice(0, 160)}`));
      page.on("response", (response) => {
        if (response.status() >= 400) browserIssues.push(`${new URL(response.url()).pathname}: HTTP ${response.status()}`);
      });
      await page.goto(base + "/acceso?next=%2Fcarrito", { waitUntil: "domcontentloaded" });
      await page.getByLabel("Correo electrónico", { exact: true }).fill(email);
      await page.getByLabel("Contraseña", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Iniciar sesión", exact: true }).last().click();
      try {
        await page.waitForURL((url) => url.pathname === "/carrito", { timeout: 20_000 });
      } catch {
        const alerts = await page.locator('[role="alert"]').allTextContents().catch(() => []);
        const statuses = await page.locator('[role="status"]').allTextContents().catch(() => []);
        const busy = await page.locator('form[aria-busy]').getAttribute("aria-busy").catch(() => "none");
        throw new Error(`Browser sign-in did not reach the cart route (URL ${new URL(page.url()).pathname}, busy ${busy}, alerts ${alerts.join(" ").slice(0, 240) || "none"}, status ${statuses.join(" ").slice(0, 160) || "none"}, network ${browserIssues.slice(-6).join(" | ") || "none"}).`);
      }
    }
    async function readBrowserCart(page) {
      return page.evaluate(async () => {
        const response = await fetch("/api/storefront/cart", { cache: "no-store" });
        return { status: response.status, body: await response.json() };
      });
    }
    async function mutateBrowserCart(page, payload) {
      return page.evaluate(async (body) => {
        const response = await fetch("/api/storefront/cart", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        return { status: response.status, body: await response.json().catch(() => null) };
      }, payload);
    }
    async function readBrowserPreferences(page) {
      return page.evaluate(async () => {
        const response = await fetch("/api/storefront/preferences", { cache: "no-store" });
        return { status: response.status, body: await response.json().catch(() => null) };
      });
    }
    async function mutateBrowserPreferences(page, payload) {
      return page.evaluate(async (body) => {
        const response = await fetch("/api/storefront/preferences", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        return { status: response.status, body: await response.json().catch(() => null) };
      }, payload);
    }

    const customerPage = await newOfflinePage();
    await signIn(customerPage, "portable-customer@example.test", "Local-Test-Password-Only-43");
    await customerPage.getByRole("button", { name: "Abrir asistente de compras y soporte técnico NODRIA" }).click();
    await customerPage.getByLabel("Escribe tu consulta para el asistente").fill("Necesito un switch de 8 puertos");
    const chatbotResponse = customerPage.waitForResponse((response) => new URL(response.url()).pathname === "/api/chatbot"
      && response.request().method() === "POST");
    await customerPage.getByRole("button", { name: "Enviar mensaje" }).click();
    const chatbotResult = await chatbotResponse;
    assert(chatbotResult.status() === 200 && typeof (await chatbotResult.json()).text === "string",
      "The local chatbot did not answer with browser access to external origins blocked.");
    await customerPage.getByRole("button", { name: "Cerrar chat" }).click();
    console.log("[PASS] local chatbot responds with external browser requests blocked");
    const initialBrowserCart = await readBrowserCart(customerPage);
    assert(initialBrowserCart.status === 200 && initialBrowserCart.body.mode === "shared" &&
      initialBrowserCart.body.owner === customerSession.user.id && initialBrowserCart.body.lines.length === 0,
    "The storefront route did not bind the signed-in browser to its central account cart.");
    const browserAdd = await mutateBrowserCart(customerPage, {
      operation: "add", item: { variantId: sellableVariant.id, quantity: 2 },
    });
    assert(browserAdd.status === 200,
      `The authenticated storefront cart route rejected a valid add (HTTP ${browserAdd.status}, ${JSON.stringify(browserAdd.body).slice(0, 240)}).`);
    const addedBrowserCart = await readBrowserCart(customerPage);
    assert(addedBrowserCart.status === 200 && addedBrowserCart.body.lines.length === 1 &&
      addedBrowserCart.body.lines[0].quantity === 2 && addedBrowserCart.body.lines[0].variantId === sellableVariant.id,
    "The storefront cart route did not return the persisted line and server price.");
    await customerPage.evaluate(() => window.dispatchEvent(new Event("focus")));
    await customerPage.waitForFunction((productName) => document.body.innerText.includes(productName),
      addedBrowserCart.body.lines[0].name, { timeout: 8_000 });
    console.log("[PASS] the shared cart refreshes a newly added line in its browser session");

    const secondDevicePage = await newOfflinePage();
    await signIn(secondDevicePage, "portable-customer@example.test", "Local-Test-Password-Only-43");
    const secondDeviceCart = await readBrowserCart(secondDevicePage);
    assert(secondDeviceCart.status === 200 && secondDeviceCart.body.lines.length === 1 &&
      secondDeviceCart.body.lines[0].quantity === 2,
    "A second authenticated browser context could not read the same central cart.");
    const secondDeviceSet = await mutateBrowserCart(secondDevicePage, {
      operation: "set", item: { variantId: sellableVariant.id, quantity: 3 },
    });
    assert(secondDeviceSet.status === 200, "A second browser could not update the shared cart.");
    const firstDeviceUpdated = await readBrowserCart(customerPage);
    assert(firstDeviceUpdated.status === 200 && firstDeviceUpdated.body.lines[0]?.quantity === 3,
      "A change made from the second browser was not visible to the first browser.");
    await customerPage.evaluate(() => window.dispatchEvent(new Event("focus")));
    await customerPage.waitForFunction(() => document.querySelector(".quantity-control span")?.textContent === "3",
      null, { timeout: 8_000 });
    console.log("[PASS] the first browser refreshes a cart change made by the second session");

    await customerPage.goto(base + "/catalogo", { waitUntil: "domcontentloaded" });
    const firstCatalogCard = customerPage.locator(".product-card").first();
    const browserProductName = (await firstCatalogCard.locator("h3").textContent())?.trim();
    assert(browserProductName, "The browser catalog did not render a product for account preference checks.");
    await firstCatalogCard.locator("a.product-card-title").click();
    await customerPage.waitForURL((url) => url.pathname.startsWith("/producto/"), { timeout: 10_000 });
    const productActions = customerPage.locator(".product-detail-copy .product-actions");
    await productActions.getByRole("button", { name: "Guardar en favoritos", exact: true }).click();
    await customerPage.waitForFunction(async () => {
      const response = await fetch("/api/storefront/preferences", { cache: "no-store" });
      const payload = await response.json();
      return response.ok && payload.state?.favorites?.length === 1;
    }, null, { timeout: 10_000 });
    await productActions.getByRole("button", { name: "Comparar", exact: true }).click();
    await customerPage.waitForFunction(async () => {
      const response = await fetch("/api/storefront/preferences", { cache: "no-store" });
      const payload = await response.json();
      return response.ok && payload.state?.compareProductIds?.length === 1;
    }, null, { timeout: 10_000 });

    const searchBox = customerPage.getByRole("combobox", { name: "Buscar en NODRIA" });
    await searchBox.fill("routers profesionales");
    await searchBox.press("Enter");
    await customerPage.waitForURL((url) => url.pathname === "/catalogo" && url.searchParams.get("q") === "routers profesionales", { timeout: 10_000 });
    const build = {
      id: "portable-browser-build",
      name: "Montaje entre dispositivos",
      savedAt: new Date().toISOString(),
      selection: { cpu: null, motherboard: null, memory: null, case: null, gpu: null, psu: null, storage: null, cooler: null },
    };
    const savedBuild = await mutateBrowserPreferences(customerPage, { operation: "build.upsert", build });
    assert(savedBuild.status === 200 && savedBuild.body.state?.savedBuilds?.some((entry) => entry.id === build.id),
      "The authenticated storefront could not persist a PC Builder configuration.");
    const accountPreferences = await readBrowserPreferences(customerPage);
    assert(accountPreferences.status === 200 && accountPreferences.body.owner === customerSession.user.id
      && accountPreferences.body.state.favorites.length === 1
      && accountPreferences.body.state.compareProductIds.length === 1
      && accountPreferences.body.state.recentSearches.includes("routers profesionales"),
    "Storefront controls did not save preferences to the signed-in account.");

    await customerPage.goto(base + "/mi-cuenta/archivos", { waitUntil: "domcontentloaded" });
    const browserFileBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x02]);
    await customerPage.locator("#account-file").setInputFiles({ name: "captura-multidispositivo.png", mimeType: "image/png", buffer: browserFileBytes });
    await customerPage.getByRole("button", { name: "Guardar archivo", exact: true }).click();
    await customerPage.getByText("captura-multidispositivo.png", { exact: true }).waitFor({ timeout: 15_000 });
    await secondDevicePage.goto(base + "/mi-cuenta/archivos", { waitUntil: "domcontentloaded" });
    const sharedFileLink = secondDevicePage.getByRole("link", { name: "Descargar captura-multidispositivo.png", exact: true });
    await sharedFileLink.waitFor({ timeout: 15_000 });
    const sharedFileHref = await sharedFileLink.getAttribute("href");
    const downloadedFile = await secondDevicePage.evaluate(async (href) => {
      const response = await fetch(href);
      return {
        status: response.status,
        disposition: response.headers.get("content-disposition"),
        bytes: Array.from(new Uint8Array(await response.arrayBuffer())),
      };
    }, sharedFileHref);
    assert(downloadedFile.status === 200 && downloadedFile.disposition?.includes("attachment")
      && JSON.stringify(downloadedFile.bytes) === JSON.stringify([...browserFileBytes]),
    "The second authenticated browser could not download the same centrally stored file bytes.");
    console.log("[PASS] account file upload and download are shared across authenticated browser contexts");

    const adminPage = await newOfflinePage();
    await signIn(adminPage, "portable-admin@example.test", "Local-Test-Password-Only-42");
    const adminBrowserCart = await readBrowserCart(adminPage);
    assert(adminBrowserCart.status === 200 && adminBrowserCart.body.mode === "shared" &&
      adminBrowserCart.body.owner === adminSession.user.id && adminBrowserCart.body.lines.length === 0,
    "A different browser account received another customer's shared cart.");
    const adminBrowserPreferences = await readBrowserPreferences(adminPage);
    assert(adminBrowserPreferences.status === 200 && adminBrowserPreferences.body.owner === adminSession.user.id
      && adminBrowserPreferences.body.state.favorites.length === 0
      && adminBrowserPreferences.body.state.compareProductIds.length === 0
      && adminBrowserPreferences.body.state.savedBuilds.length === 0,
    "A different browser account received another customer's saved storefront preferences.");
    await adminPage.goto(base + "/mi-cuenta/archivos", { waitUntil: "domcontentloaded" });
    await adminPage.getByText("Aún no hay archivos guardados", { exact: true }).waitFor({ timeout: 10_000 });
    assert(await adminPage.getByText("captura-multidispositivo.png", { exact: true }).count() === 0,
      "A different account could see another user's uploaded file.");

    customerPage.once("dialog", (dialog) => dialog.accept());
    await customerPage.getByRole("button", { name: "Eliminar captura-multidispositivo.png", exact: true }).click();
    await customerPage.getByText("captura-multidispositivo.png", { exact: true }).waitFor({ state: "detached", timeout: 10_000 });

    await secondDevicePage.goto(base + "/favoritos", { waitUntil: "domcontentloaded" });
    await secondDevicePage.getByRole("heading", { name: browserProductName, exact: true }).waitFor({ timeout: 10_000 });
    await secondDevicePage.goto(base + "/comparar", { waitUntil: "domcontentloaded" });
    await secondDevicePage.getByRole("table").getByRole("link", { name: browserProductName, exact: false }).waitFor({ timeout: 10_000 });
    const secondDevicePreferences = await readBrowserPreferences(secondDevicePage);
    assert(secondDevicePreferences.status === 200
      && secondDevicePreferences.body.owner === customerSession.user.id
      && secondDevicePreferences.body.state.savedBuilds.some((entry) => entry.id === build.id),
    "A second authenticated browser could not read the saved PC Builder configuration from the account API.");
    await secondDevicePage.goto(base + "/configurador", { waitUntil: "domcontentloaded" });
    try {
      await secondDevicePage.getByText(build.name, { exact: true }).waitFor({ timeout: 20_000 });
    } catch {
      const currentPreferences = await readBrowserPreferences(secondDevicePage).catch(() => ({ status: 0, body: null }));
      const pageText = await secondDevicePage.locator("main").innerText().catch(() => "unavailable");
      const savedNames = currentPreferences.body?.state?.savedBuilds?.map((entry) => entry.name).join(", ") || "none";
      throw new Error(`The second browser API returned HTTP ${currentPreferences.status} with saved builds [${savedNames}], but the PC Builder UI did not render ${build.name}. Page: ${pageText.slice(0, 500)}`);
    }

    const browserRemove = await mutateBrowserCart(customerPage, {
      operation: "remove", item: { variantId: sellableVariant.id },
    });
    assert(browserRemove.status === 200, "The browser could not remove the shared test line.");
    await customerPage.goto(base + "/carrito", { waitUntil: "domcontentloaded" });
    await customerPage.evaluate(() => window.dispatchEvent(new Event("focus")));
    await customerPage.waitForFunction(() => document.body.innerText.includes("Empieza por algo que te inspire."),
      null, { timeout: 8_000 });
    console.log("[PASS] the shared cart removal is visible in the first browser");
    assert(externalRequests.length === 0, `Portable browser requested external resources: ${externalRequests.slice(0, 5).join(", ")}.`);
    console.log("[PASS] tested browser flows made no external HTTP requests");
    await browser.close();
  } catch (error) {
    await browser.close().catch(() => undefined);
    throw error;
  }
  console.log("[PASS] authenticated browser contexts share cart, favorites, comparison, searches and PC builds with account isolation");

  const recoverySignup = await fetch(base + "/api/supabase-local/auth/v1/signup", {
    method: "POST",
    headers: keyHeaders,
    body: JSON.stringify({
      email: "offline-recovery@example.test",
      password: "Local-Test-Password-Only-48",
      data: { full_name: "Offline Recovery Test" },
    }),
  });
  assert(recoverySignup.status === 200, "Could not create the isolated password-recovery test account.");
  const recoveryOriginalSession = await jsonResponse(recoverySignup);
  run(psql, [...psqlArgs, "-d", "nodria", "-c",
    "insert into public.user_role_grants(user_id, role) values ('" + recoveryOriginalSession.user.id + "', 'support_agent')"], { env });
  const recoveryPassword = "Recovery-Test-" + crypto.randomBytes(18).toString("hex");
  const recoveryEmailHex = Buffer.from("offline-recovery@example.test", "utf8").toString("hex");
  const recoveryPasswordHex = Buffer.from(recoveryPassword, "utf8").toString("hex");
  const recoveryOperatorHex = Buffer.from("Portable Test Operator", "utf8").toString("hex");
  const recoverySql = "select private.local_auth_admin_recover_password(" +
    "pg_catalog.convert_from(pg_catalog.decode('" + recoveryEmailHex + "', 'hex'), 'UTF8'), " +
    "pg_catalog.convert_from(pg_catalog.decode('" + recoveryPasswordHex + "', 'hex'), 'UTF8'), " +
    "pg_catalog.convert_from(pg_catalog.decode('" + recoveryOperatorHex + "', 'hex'), 'UTF8'));\n";
  const recoveryEventId = execFileSync(psql, [...psqlArgs, "-d", "nodria", "-qAt"], {
    env,
    input: recoverySql,
    encoding: "utf8",
    timeout: 30_000,
    windowsHide: true,
  }).trim();
  assert(/^[0-9a-f-]{36}$/i.test(recoveryEventId), "The local operator password reset did not return an audit event ID.");
  const invalidRecoverySql = "select private.local_auth_admin_recover_password(" +
    "pg_catalog.convert_from(pg_catalog.decode('" + recoveryEmailHex + "', 'hex'), 'UTF8'), " +
    "pg_catalog.convert_from(pg_catalog.decode('" + Buffer.from("short", "utf8").toString("hex") + "', 'hex'), 'UTF8'), " +
    "pg_catalog.convert_from(pg_catalog.decode('" + recoveryOperatorHex + "', 'hex'), 'UTF8'));\n";
  const invalidRecoveryResult = execFileSync(psql, [...psqlArgs, "-d", "nodria", "-qAt"], {
    env, input: invalidRecoverySql, encoding: "utf8", timeout: 30_000, windowsHide: true,
  }).trim();
  assert(invalidRecoveryResult === "", "The private recovery function accepted a password below its byte-length minimum.");
  const recoveryAudit = execFileSync(psql, [...psqlArgs, "-d", "nodria", "-qAt", "-c",
    "select operator_name || '|' || target_user_id::text || '|' || pg_catalog.encode(target_email_hash, 'hex') " +
    "from private.local_auth_admin_recovery_events where event_id = '" + recoveryEventId + "'"] , {
    env, encoding: "utf8", timeout: 30_000, windowsHide: true,
  }).trim();
  const expectedRecoveryEmailHash = crypto.createHash("sha256").update("offline-recovery@example.test", "utf8").digest("hex");
  assert(recoveryAudit === "Portable Test Operator|" + recoveryOriginalSession.user.id + "|" + expectedRecoveryEmailHash,
    "The recovery audit record did not capture the operator, target account, and normalized email hash.");
  const revokedRecoverySession = await fetch(base + "/api/supabase-local/auth/v1/user", {
    headers: { ...keyHeaders, authorization: "Bearer " + recoveryOriginalSession.access_token },
  });
  assert(revokedRecoverySession.status === 401, "The administrative reset left an existing account session active.");
  const oldRecoveryPassword = await fetch(base + "/api/supabase-local/auth/v1/token?grant_type=password", {
    method: "POST", headers: keyHeaders,
    body: JSON.stringify({ email: "offline-recovery@example.test", password: "Local-Test-Password-Only-48" }),
  });
  assert(oldRecoveryPassword.status === 400, "The previous password remained valid after administrative recovery.");
  const recoveredLogin = await fetch(base + "/api/supabase-local/auth/v1/token?grant_type=password", {
    method: "POST", headers: keyHeaders,
    body: JSON.stringify({ email: "offline-recovery@example.test", password: recoveryPassword }),
  });
  assert(recoveredLogin.status === 200, "The new locally set password could not authenticate.");
  const recoveredSession = await jsonResponse(recoveredLogin);
  const recoveredUser = await fetch(base + "/api/supabase-local/auth/v1/user", {
    headers: { ...keyHeaders, authorization: "Bearer " + recoveredSession.access_token },
  });
  assert(recoveredUser.status === 200, "The recovered account did not receive a valid independent session.");
  const recoveredRolesResponse = await fetch(
    base + "/api/supabase-local/rest/v1/user_role_grants?select=role&user_id=eq." + recoveryOriginalSession.user.id,
    { headers: { ...keyHeaders, authorization: "Bearer " + recoveredSession.access_token } },
  );
  const recoveredRoles = await jsonResponse(recoveredRolesResponse);
  assert(recoveredRolesResponse.status === 200 && Array.isArray(recoveredRoles)
    && recoveredRoles.length === 1 && recoveredRoles[0].role === "support_agent",
  "Password recovery changed or escalated the account's existing role grant.");

  const recoveryAccessState = execFileSync(psql, [...psqlArgs, "-d", "nodria", "-qAt", "-c",
    "select not pg_catalog.has_function_privilege('anon', 'private.local_auth_admin_recover_password(text,text,text)', 'EXECUTE') " +
    "and not pg_catalog.has_function_privilege('authenticated', 'private.local_auth_admin_recover_password(text,text,text)', 'EXECUTE') " +
    "and not pg_catalog.has_function_privilege('service_role', 'private.local_auth_admin_recover_password(text,text,text)', 'EXECUTE') " +
    "and not pg_catalog.has_table_privilege('anon', 'private.local_auth_admin_recovery_events', 'SELECT') " +
    "and not pg_catalog.has_table_privilege('authenticated', 'private.local_auth_admin_recovery_events', 'SELECT') " +
    "and not pg_catalog.has_table_privilege('service_role', 'private.local_auth_admin_recovery_events', 'SELECT')"], {
    env, encoding: "utf8", timeout: 30_000, windowsHide: true,
  }).trim();
  assert(recoveryAccessState === "t", "A PostgREST API role can invoke or read the private recovery mechanism.");
  const recoveryRpcExposure = await fetch(base + "/api/supabase-local/rest/v1/rpc/local_auth_admin_recover_password", {
    method: "POST", headers: { ...keyHeaders, authorization: "Bearer " + recoveredSession.access_token },
    body: JSON.stringify({ p_email: "offline-recovery@example.test", p_password: "Should-Not-Work-48", p_operator_name: "Browser" }),
  });
  assert(recoveryRpcExposure.status >= 400, "The private recovery function was exposed through browser PostgREST.");
  const recoveryAuditExposure = await fetch(base + "/api/supabase-local/rest/v1/local_auth_admin_recovery_events?select=*", {
    headers: { ...keyHeaders, authorization: "Bearer " + recoveredSession.access_token },
  });
  assert(recoveryAuditExposure.status >= 400, "The administrative recovery audit log was exposed through browser PostgREST.");

  const recoveryConfigRoot = path.join(root, "config");
  const recoveryInstancePath = path.join(recoveryConfigRoot, "instance.json");
  fs.mkdirSync(recoveryConfigRoot, { recursive: true });
  fs.writeFileSync(recoveryInstancePath, JSON.stringify({
    dbPort: pgPort,
    dbPassword: crypto.randomBytes(32).toString("hex"),
  }), { encoding: "utf8", flag: "wx" });
  let recoveryAdminOutput;
  try {
    const configEntries = fs.readdirSync(recoveryConfigRoot);
    assert(configEntries.length === 1 && configEntries[0] === "instance.json",
      "The recovery utility test requires a clean isolated installation configuration directory.");
    recoveryAdminOutput = execFileSync(getPowerShellExecutable(), [
      "-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
      path.join(root, "Administrar-Recuperacion-NODRIA.ps1"), "-Action", "Audit",
    ], {
      cwd: root, env, encoding: "utf8", timeout: 30_000, windowsHide: true,
    });
  } finally {
    if (fs.existsSync(recoveryInstancePath)) fs.unlinkSync(recoveryInstancePath);
    fs.rmdirSync(recoveryConfigRoot);
  }
  assert(recoveryAdminOutput.includes("Portable Test Operator") && recoveryAdminOutput.includes(recoveryEventId),
    "The packaged PowerShell recovery tool could not read the isolated audit record.");
  console.log("[PASS] offline administrative password reset changes credentials, revokes sessions, preserves roles, and audits the operator");
  console.log("[PASS] browser API roles cannot invoke recovery or read its private audit log");
  console.log("[PASS] packaged PowerShell recovery tool reads the isolated recovery audit");

  const lockedSignup = await fetch(base + "/api/supabase-local/auth/v1/signup", {
    method: "POST",
    headers: keyHeaders,
    body: JSON.stringify({ email: "locked@example.test", password: "Local-Test-Password-Only-47", data: { full_name: "Locked Test User" } }),
  });
  assert(lockedSignup.status === 200, "Could not create the isolated lockout test account.");
  for (let attempt = 0; attempt < 5; attempt++) {
    const failedLogin = await fetch(base + "/api/supabase-local/auth/v1/token?grant_type=password", {
      method: "POST", headers: keyHeaders,
      body: JSON.stringify({ email: "locked@example.test", password: "Incorrect-Local-Password" }),
    });
    assert(failedLogin.status === 400, "A wrong password was accepted during the lockout test.");
  }
  const lockedLogin = await fetch(base + "/api/supabase-local/auth/v1/token?grant_type=password", {
    method: "POST", headers: keyHeaders,
    body: JSON.stringify({ email: "locked@example.test", password: "Local-Test-Password-Only-47" }),
  });
  assert(lockedLogin.status === 400, "Password guessing did not trigger the local account lockout.");
  console.log("[PASS] repeated failed sign-ins trigger database-backed lockout");

  const logout = await fetch(base + "/api/supabase-local/auth/v1/logout?scope=local", {
    method: "POST",
    headers: accessHeaders,
  });
  assert(logout.status === 204, "Logout did not revoke the session.");
  const revokedUser = await fetch(base + "/api/supabase-local/auth/v1/user", { headers: accessHeaders });
  assert(revokedUser.status === 401, "A revoked access token remained usable.");
  console.log("[PASS] logout revokes an active database session");

  const badOrigin = await fetch(base + "/api/supabase-local/auth/v1/signup", {
    method: "POST",
    headers: { ...keyHeaders, origin: "https://attacker.invalid" },
    body: JSON.stringify({ email: "cross-site@example.test", password: "Local-Test-Password-Only-44", data: {} }),
  });
  assert(badOrigin.status === 403, "Cross-origin signup was not rejected.");
  console.log("[PASS] cross-origin auth mutations are rejected");

  const badHostStatus = await getWithHostHeader(
    base + "/api/supabase-local/auth/v1/health", "attacker.invalid", { apikey: apiKey },
  );
  assert(badHostStatus === 403, `The gateway accepted an unlisted Host header (HTTP ${badHostStatus}).`);
  console.log("[PASS] host allowlist rejects untrusted hosts");

  const checkoutRaceVariantId = execFileSync(psql, [...psqlArgs, "-d", "nodria", "-qAt", "-c", `
    SELECT v.id::text
    FROM public.product_variants v
    JOIN public.products p ON p.id = v.product_id
    WHERE v.is_active AND p.is_published AND v.currency = 'EUR'
      AND v.attributes->'nodria_store'->>'mode' = 'academic_demo'
      AND NOT EXISTS (
        SELECT 1 FROM public.inventory_reservations r
        WHERE r.variant_id = v.id AND r.released_at IS NULL AND r.fulfilled_at IS NULL
      )
    ORDER BY v.sku
    LIMIT 1
  `], { env, encoding: "utf8", timeout: 30_000, windowsHide: true }).trim();
  assert(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(checkoutRaceVariantId),
    "Could not prepare an isolated published catalog variant with exactly one stock unit.");
  run(psql, [...psqlArgs, "-d", "nodria", "-c", `
    UPDATE public.inventory
    SET on_hand = 0, reserved = 0, updated_at = pg_catalog.now()
    WHERE variant_id = '${checkoutRaceVariantId}'::uuid;
    INSERT INTO public.inventory (warehouse_id, variant_id, on_hand, reserved)
    VALUES (
      (SELECT id FROM public.warehouses WHERE is_active ORDER BY code, id LIMIT 1),
      '${checkoutRaceVariantId}'::uuid, 1, 0
    )
    ON CONFLICT (warehouse_id, variant_id)
    DO UPDATE SET on_hand = 1, reserved = 0, updated_at = pg_catalog.now();
  `], { env });

  const raceSessions = [customerSession, recoveredSession];
  const raceCartIds = [];
  for (const session of raceSessions) {
    const headers = { ...keyHeaders, authorization: "Bearer " + session.access_token };
    const cartResponse = await fetchWithStage("checkout race cart creation", base + "/api/supabase-local/rest/v1/rpc/get_or_create_my_cart", {
      method: "POST", headers, body: "{}",
    });
    const cartId = await jsonResponse(cartResponse);
    assert(cartResponse.status === 200 && typeof cartId === "string"
      && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cartId),
    `Could not prepare a central cart for the stock-race customer (HTTP ${cartResponse.status}).`);
    const cartWrite = await fetchWithStage("checkout race cart setup", base + "/api/supabase-local/rest/v1/rpc/mutate_my_cart", {
      method: "POST",
      headers,
      body: JSON.stringify({
        p_operation: "set",
        p_items: [{ variantId: checkoutRaceVariantId, quantity: 1 }],
      }),
    });
    assert(cartWrite.status === 200, `Could not prepare a one-unit checkout cart (HTTP ${cartWrite.status}).`);
    raceCartIds.push(cartId);
  }

  const checkoutRaceNamespace = crypto.randomUUID().replaceAll("-", "");
  const checkoutRaceKeys = [
    "checkout-race-a-" + checkoutRaceNamespace,
    "checkout-race-b-" + checkoutRaceNamespace,
  ];
  const checkoutAddress = {
    fullName: "Cliente de prueba",
    address: "Calle de Prueba 1",
    postalCode: "28001",
    city: "Madrid",
    countryCode: "ES",
  };
  const checkoutPayloads = raceSessions.map((session, index) => ({
    headers: { ...keyHeaders, authorization: "Bearer " + session.access_token },
    body: {
      p_cart_id: raceCartIds[index],
      p_idempotency_key: checkoutRaceKeys[index],
      p_items: [{ variant_id: checkoutRaceVariantId, quantity: 1 }],
      p_shipping_address: checkoutAddress,
      p_billing_address: checkoutAddress,
    },
  }));
  const checkoutRaceResults = await Promise.all(checkoutPayloads.map(async ({ headers, body }, index) => {
    const response = await fetchWithStage(`concurrent checkout attempt ${index + 1}`, base + "/api/supabase-local/rest/v1/rpc/place_order_from_checkout", {
      method: "POST", headers, body: JSON.stringify(body),
    });
    return { status: response.status, body: await jsonResponse(response) };
  }));
  const winnerIndex = checkoutRaceResults.findIndex((result) =>
    result.status === 200 && Array.isArray(result.body) && result.body.length === 1
      && typeof result.body[0]?.order_id === "string");
  const loserIndex = winnerIndex === 0 ? 1 : 0;
  const loser = checkoutRaceResults[loserIndex];
  assert(winnerIndex >= 0 && checkoutRaceResults.filter((result) => result.status === 200).length === 1
    && loser.status >= 400 && loser.body?.code === "P0001"
    && /insufficient inventory/i.test(loser.body.message ?? ""),
  "Concurrent authenticated checkouts did not yield one confirmed reservation and one insufficient-stock rejection: "
    + JSON.stringify(checkoutRaceResults.map((result) => ({
      status: result.status, code: result.body?.code, message: result.body?.message,
    }))));

  const winner = checkoutRaceResults[winnerIndex].body[0];
  const checkoutReplayResponse = await fetchWithStage("idempotent checkout retry", base + "/api/supabase-local/rest/v1/rpc/place_order_from_checkout", {
    method: "POST",
    headers: checkoutPayloads[winnerIndex].headers,
    body: JSON.stringify(checkoutPayloads[winnerIndex].body),
  });
  const checkoutReplayBody = await jsonResponse(checkoutReplayResponse);
  assert(checkoutReplayResponse.status === 200 && Array.isArray(checkoutReplayBody) && checkoutReplayBody.length === 1
    && checkoutReplayBody[0]?.order_id === winner.order_id,
  "A retry with the winning checkout idempotency key created a different order or failed.");

  const quotedRaceKeys = checkoutRaceKeys.map((key) => "'" + key + "'").join(", ");
  const raceIntegrity = execFileSync(psql, [...psqlArgs, "-d", "nodria", "-qAt", "-c", `
    SELECT
      (SELECT count(*) = 1 FROM public.orders WHERE idempotency_key IN (${quotedRaceKeys}))::text || '|' ||
      (SELECT coalesce(sum(oi.quantity), 0) = 1
       FROM public.order_items oi JOIN public.orders o ON o.id = oi.order_id
       WHERE o.idempotency_key IN (${quotedRaceKeys}))::text || '|' ||
      (SELECT o.subtotal = coalesce(sum(oi.line_subtotal), 0)
          AND o.tax_total = coalesce(sum(oi.tax_amount), 0)
          AND o.grand_total = coalesce(sum(oi.line_total), 0)
       FROM public.orders o JOIN public.order_items oi ON oi.order_id = o.id
       WHERE o.idempotency_key IN (${quotedRaceKeys})
       GROUP BY o.id)::text || '|' ||
      (SELECT count(*) = 1 FROM public.inventory_reservations r
       JOIN public.order_items oi ON oi.id = r.order_item_id
       JOIN public.orders o ON o.id = oi.order_id
       WHERE o.idempotency_key IN (${quotedRaceKeys})
         AND r.released_at IS NULL AND r.fulfilled_at IS NULL)::text || '|' ||
      (SELECT coalesce(sum(i.on_hand), 0) = 1 AND coalesce(sum(i.reserved), 0) = 1
       FROM public.inventory i WHERE i.variant_id = '${checkoutRaceVariantId}'::uuid)::text || '|' ||
      (SELECT coalesce(sum(r.quantity), 0) = 1 FROM public.inventory_reservations r
       JOIN public.order_items oi ON oi.id = r.order_item_id
       WHERE oi.variant_id = '${checkoutRaceVariantId}'::uuid
         AND r.released_at IS NULL AND r.fulfilled_at IS NULL)::text || '|' ||
      (SELECT c.status = 'active' AND EXISTS (
         SELECT 1 FROM public.cart_items ci
         WHERE ci.cart_id = c.id AND ci.variant_id = '${checkoutRaceVariantId}'::uuid AND ci.quantity = 1
       ) FROM public.carts c WHERE c.id = '${raceCartIds[loserIndex]}'::uuid)::text
  `], { env, encoding: "utf8", timeout: 30_000, windowsHide: true }).trim();
  assert(raceIntegrity === "true|true|true|true|true|true|true",
    `The concurrent checkout left inconsistent orders, stock, reservations, or the losing cart (${raceIntegrity}).`);
  console.log("[PASS] concurrent last-unit checkout admits one buyer, rejects the other, preserves the losing cart, and retries idempotently");

  if (process.env.NODRIA_TEST_LOAD === "true") {
    await runPortableLoadCheck({ base, apiKey, psql, psqlArgs, env,
      appPid: appProcess.pid, postgrestPid: postgrestProcess.pid,
      postgresPid: Number(fs.readFileSync(path.join(dbRoot, "postmaster.pid"), "utf8").split(/\r?\n/)[0]),
      powershell: getPowerShellExecutable(), signJwt, secret,
    });
  }

  run(pgCtl, ["stop", "-D", dbRoot, "-s", "-m", "fast"], { env });
  postgresStarted = false;
  run(pgCtl, ["start", "-D", dbRoot, "-s", "-w", "-l", path.join(logs, "postgresql.log"), "-o", "-h 127.0.0.1 -p " + pgPort], { env, stdio: "ignore" });
  postgresStarted = true;
  let loginAfterRestart = false;
  let restartLoginStatus = 0;
  let restartLoginError = "";
  await waitFor(async () => {
    const response = await fetch(base + "/api/supabase-local/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: keyHeaders,
      body: JSON.stringify({ email: "portable-admin@example.test", password: "Local-Test-Password-Only-42" }),
    });
    restartLoginStatus = response.status;
    if (response.status === 503) return false;
    if (response.status !== 200) {
      restartLoginError = (await response.text()).slice(0, 400);
      return true;
    }
    const session = await jsonResponse(response);
    loginAfterRestart = Boolean(session?.access_token && session?.user?.id);
    return true;
  }, "local authentication recovery after PostgreSQL restart", 30_000);
  assert(loginAfterRestart,
    `Account data did not survive a PostgreSQL restart (HTTP ${restartLoginStatus}): ${restartLoginError}`);
  console.log("[PASS] account persistence survives PostgreSQL restart");

  await stopOwned(appProcess, "test Next.js");
  appProcess = undefined;
  await stopOwned(postgrestProcess, "test PostgREST");
  postgrestProcess = undefined;
  const sourceSeed = path.resolve(portableScriptDirectory, "../../supabase/seed.sql");
  assert(fs.existsSync(sourceSeed), "The source Supabase seed file is missing.");
  run(psql, [...psqlArgs, "-d", "nodria", "-f", sourceSeed], { env });
  console.log("[PASS] current source seed applies and its required-reference assertions hold in the isolated PostgreSQL cluster");
  run(pgCtl, ["stop", "-D", dbRoot, "-s", "-m", "fast"], { env });
  postgresStarted = false;
  await runLauncherLifecycle(root);
  if (lanAddress) {
    // The local launcher lifecycle above consumes its installation's one-time
    // administrator code. Exercise LAN first-admin registration from a fresh
    // copy of the exact ZIP so the two mode tests have independent state.
    const lanSandbox = path.join(tempRoot, "NODRIA LAN Test Server");
    copyPackageWithoutData(sourcePackage, lanSandbox);
    console.log("[INFO] Created a separate clean installation for LAN auth tests.");
    await runWslLanClientProbe(lanSandbox);
  }
}

try {
  console.log("Running NODRIA portable checks in a new isolated temporary copy.");
  await main();
  console.log("Portable isolated test suite passed.");
} catch (error) {
  safeToRemoveSandbox = false;
  console.error("Portable isolated test suite failed: " + (error instanceof Error ? error.message : "unknown error"));
  process.exitCode = 1;
} finally {
  try { await stopOwned(appProcess, "Next.js"); } catch (error) { safeToRemoveSandbox = false; console.error(error.message); }
  try { await stopOwned(postgrestProcess, "PostgREST"); } catch (error) { safeToRemoveSandbox = false; console.error(error.message); }
  if (postgresStarted) {
    try {
      const pgCtl = path.join(sandbox, "bin", "pgsql", "bin", "pg_ctl.exe");
      run(pgCtl, ["stop", "-D", path.join(tempRoot, "database"), "-s", "-m", "fast"], {
        env: { ...process.env, PGDATA: path.join(tempRoot, "database") },
      });
      postgresStarted = false;
    } catch {
      safeToRemoveSandbox = false;
      console.error("Could not confirm that the test-owned PostgreSQL cluster stopped; its sandbox was preserved.");
    }
  }
  if (safeToRemoveSandbox) {
    const tempPath = path.resolve(tempBase);
    const realRoot = fs.realpathSync(tempRoot);
    const expectedPrefix = path.join(tempPath, "nodria-portable-test-").toLowerCase();
    assert(realRoot.toLowerCase().startsWith(expectedPrefix), "Refusing to remove a path outside the temporary NODRIA test area.");
    assert(!fs.lstatSync(realRoot).isSymbolicLink(), "Refusing to remove a symbolic-link test path.");
    fs.rmSync(realRoot, { recursive: true, force: true });
  } else {
    console.error("Temporary test artifacts were preserved for safe diagnosis at " + tempRoot);
  }
}
