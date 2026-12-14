import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { edgeRuntimeArtifacts, officialArtifactHosts } from "./edge-runtime-metadata.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "..", "..");
const runtimeRoot = path.join(rootDir, "portable-runtime");
const binDir = path.join(runtimeRoot, "bin");
const downloadsDir = path.join(runtimeRoot, "downloads");
const trustedHosts = new Set(officialArtifactHosts);

function assertPlainDirectory(directory) {
  if (!fs.existsSync(directory)) fs.mkdirSync(directory, { recursive: true });
  if (fs.lstatSync(directory).isSymbolicLink()) throw new Error(`Refusing a reparse point: ${directory}`);
}

function assertInside(parent, candidate) {
  const resolvedParent = fs.realpathSync(parent);
  const resolvedCandidate = path.resolve(candidate);
  const relative = path.relative(resolvedParent, resolvedCandidate);
  if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`Refusing a path outside the runtime directory: ${candidate}`);
  }
}

async function sha256(file) {
  const digest = createHash("sha256");
  await pipeline(fs.createReadStream(file), new Transform({
    transform(chunk, _encoding, callback) {
      digest.update(chunk);
      callback(null, chunk);
    },
  }), new Transform({ transform(_chunk, _encoding, callback) { callback(); } }));
  return digest.digest("hex");
}

async function downloadVerified({ name, url, expectedSha256, destination, maxBytes }) {
  if (fs.existsSync(destination)) {
    if (fs.lstatSync(destination).isSymbolicLink()) throw new Error(`Refusing a reparse point: ${destination}`);
    if (await sha256(destination) !== expectedSha256) throw new Error(`Existing verified artifact has a checksum mismatch and was left untouched: ${name}`);
    return destination;
  }

  let response;
  try {
    response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(120_000) });
  } catch (error) {
    const detail = error?.cause?.code ?? error?.cause?.message ?? error?.message ?? "unknown network error";
    throw new Error(`Official download failed for ${name}: ${detail}`);
  }
  const finalUrl = new URL(response.url);
  if (finalUrl.protocol !== "https:" || !trustedHosts.has(finalUrl.hostname.toLowerCase())) {
    throw new Error(`Download for ${name} redirected to an untrusted host.`);
  }
  if (!response.ok || !response.body) throw new Error(`Download failed for ${name}: HTTP ${response.status}`);
  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  if (declaredLength > maxBytes) throw new Error(`Refusing an oversized download for ${name}.`);

  const temporary = path.join(downloadsDir, `.verified-${randomUUID()}-${path.basename(destination)}`);
  const digest = createHash("sha256");
  let size = 0;
  try {
    await pipeline(Readable.fromWeb(response.body), new Transform({
      transform(chunk, _encoding, callback) {
        size += chunk.byteLength;
        if (size > maxBytes) return callback(new Error(`Refusing an oversized download for ${name}.`));
        digest.update(chunk);
        callback(null, chunk);
      },
    }), fs.createWriteStream(temporary, { flags: "wx" }));
    if (digest.digest("hex") !== expectedSha256) throw new Error(`Downloaded artifact failed its pinned SHA-256 check: ${name}`);
    if (fs.existsSync(destination)) throw new Error(`Artifact appeared during download; existing file was left untouched: ${name}`);
    fs.renameSync(temporary, destination);
  } catch (error) {
    if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: true });
    throw error;
  }
  return destination;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

async function verifyInstalledRuntime(directory, executable, manifestPath, expected) {
  if (!fs.existsSync(directory)) return false;
  if (fs.lstatSync(directory).isSymbolicLink()) throw new Error(`Refusing a reparse point: ${directory}`);
  if (!fs.existsSync(executable) || !fs.existsSync(manifestPath)) {
    throw new Error(`Existing ${expected.product} runtime is incomplete and was left untouched.`);
  }
  const manifest = readJson(manifestPath);
  if (manifest.product !== expected.product || manifest.version !== expected.version
      || manifest.platform !== expected.platform || manifest.artifactSha256 !== expected.archiveSha256
      || manifest.source !== expected.source || await sha256(executable) !== manifest.executableSha256
      || !/^[0-9a-f]{64}$/.test(manifest.executableSha256 ?? "")) {
    throw new Error(`Existing ${expected.product} runtime provenance failed validation and was left untouched.`);
  }
  return true;
}

async function verifyCaddy() {
  const caddy = edgeRuntimeArtifacts.caddy;
  const target = path.join(binDir, `caddy-${caddy.version}`);
  const executable = path.join(target, "caddy.exe");
  if (await verifyInstalledRuntime(target, executable, path.join(target, "runtime-manifest.json"), {
    product: caddy.product,
    version: caddy.version,
    platform: caddy.platform,
    archiveSha256: caddy.archiveSha256,
    source: caddy.source,
  })) {
    const manifest = readJson(path.join(target, "runtime-manifest.json"));
    if (manifest.executableSha256 !== caddy.executableSha256
        || manifest.licenseSha256 !== caddy.licenseSha256
        || manifest.sbom !== caddy.sbom
        || manifest.sbomSha256 !== caddy.sbomSha256
        || await sha256(path.join(target, "LICENSE")) !== caddy.licenseSha256
        || await sha256(path.join(target, caddy.sbom)) !== caddy.sbomSha256) {
      throw new Error("Existing Caddy license or SBOM failed its pinned checksum check.");
    }
    const version = execFileSync(executable, ["version"], { encoding: "utf8", windowsHide: true }).trim();
    if (version.split(/\s+/)[0] !== `v${caddy.version}`) throw new Error(`Existing Caddy reports an unexpected version: ${version}`);
    console.log(`Existing Caddy ${caddy.version} passed checksum, manifest and version checks.`);
    return;
  }

  const stageRoot = fs.mkdtempSync(path.join(binDir, `.verified-caddy-${randomUUID()}-`));
  try {
    const archive = await downloadVerified({
      name: caddy.archive,
      url: caddy.source,
      expectedSha256: caddy.archiveSha256,
      destination: path.join(downloadsDir, caddy.archive),
      maxBytes: 30 * 1024 * 1024,
    });
    const sbomPath = await downloadVerified({
      name: caddy.sbom,
      url: caddy.sbomSource,
      expectedSha256: caddy.sbomSha256,
      destination: path.join(downloadsDir, caddy.sbom),
      maxBytes: 4 * 1024 * 1024,
    });
    const licenseArtifact = path.join(stageRoot, "caddy-release");
    fs.mkdirSync(licenseArtifact);
    execFileSync("tar", ["-xf", archive, "-C", licenseArtifact], { stdio: "inherit", windowsHide: true });
    const stagedExecutable = path.join(licenseArtifact, caddy.executable);
    const stagedLicense = path.join(licenseArtifact, "LICENSE");
    if (!fs.existsSync(stagedExecutable) || !fs.existsSync(stagedLicense)) {
      throw new Error("Caddy release archive is missing its executable or license notice.");
    }
    const version = execFileSync(stagedExecutable, ["version"], { encoding: "utf8", windowsHide: true }).trim();
    if (version.split(/\s+/)[0] !== `v${caddy.version}`) throw new Error(`Downloaded Caddy reports an unexpected version: ${version}`);

    const stageDir = path.join(stageRoot, `caddy-${caddy.version}`);
    fs.mkdirSync(stageDir);
    fs.copyFileSync(stagedExecutable, path.join(stageDir, "caddy.exe"), fs.constants.COPYFILE_EXCL);
    fs.copyFileSync(stagedLicense, path.join(stageDir, "LICENSE"), fs.constants.COPYFILE_EXCL);
    fs.copyFileSync(sbomPath, path.join(stageDir, caddy.sbom), fs.constants.COPYFILE_EXCL);
    const manifest = {
      product: caddy.product,
      version: caddy.version,
      platform: caddy.platform,
      artifact: caddy.archive,
      artifactSha256: caddy.archiveSha256,
      executableSha256: await sha256(path.join(stageDir, "caddy.exe")),
      licenseSha256: await sha256(path.join(stageDir, "LICENSE")),
      sbom: caddy.sbom,
      sbomSha256: await sha256(path.join(stageDir, caddy.sbom)),
      source: caddy.source,
      sbomSource: caddy.sbomSource,
      verification: "pinned GitHub release asset SHA-256; official executable version checked",
    };
    if (manifest.executableSha256 !== caddy.executableSha256
        || manifest.licenseSha256 !== caddy.licenseSha256
        || manifest.sbomSha256 !== caddy.sbomSha256) {
      throw new Error("Extracted Caddy runtime files do not match their pinned checksums.");
    }
    fs.writeFileSync(path.join(stageDir, "runtime-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx" });
    assertInside(runtimeRoot, target);
    if (fs.existsSync(target)) throw new Error("Caddy destination appeared during preparation; it was left untouched.");
    fs.renameSync(stageDir, target);
    console.log(`Downloaded and verified Caddy ${caddy.version} from its pinned Windows x64 release.`);
  } finally {
    const resolvedStage = fs.realpathSync(stageRoot);
    if (path.dirname(resolvedStage).toLowerCase() !== fs.realpathSync(binDir).toLowerCase()
        || !path.basename(resolvedStage).startsWith(".verified-caddy-")) {
      throw new Error("Refusing to clean a staging path outside the Caddy runtime directory.");
    }
    fs.rmSync(stageRoot, { recursive: true, force: true });
  }
}

async function verifyWinSw() {
  const winSw = edgeRuntimeArtifacts.windowsServiceWrapper;
  const target = path.join(binDir, `winsw-${winSw.version}`);
  const executable = path.join(target, "WinSW.NET462.exe");
  if (await verifyInstalledRuntime(target, executable, path.join(target, "runtime-manifest.json"), {
    product: winSw.product,
    version: winSw.version,
    platform: winSw.platform,
    archiveSha256: winSw.sha256,
    source: winSw.source,
  })) {
    const manifest = readJson(path.join(target, "runtime-manifest.json"));
    if (manifest.license !== winSw.license
        || manifest.licenseSha256 !== winSw.licenseSha256
        || await sha256(path.join(target, winSw.license)) !== winSw.licenseSha256) {
      throw new Error("Existing WinSW license notice failed its pinned SHA-256 check.");
    }
    console.log(`Existing WinSW ${winSw.version} passed binary and license checks.`);
    return;
  }

  const stageRoot = fs.mkdtempSync(path.join(binDir, `.verified-winsw-${randomUUID()}-`));
  try {
    const [artifact, license] = await Promise.all([
      downloadVerified({
        name: winSw.artifact,
        url: winSw.source,
        expectedSha256: winSw.sha256,
        destination: path.join(downloadsDir, winSw.artifact),
        maxBytes: 4 * 1024 * 1024,
      }),
      downloadVerified({
        name: winSw.license,
        url: winSw.licenseSource,
        expectedSha256: winSw.licenseSha256,
        destination: path.join(downloadsDir, `winsw-${winSw.version}-${winSw.license}`),
        maxBytes: 128 * 1024,
      }),
    ]);
    const stageDir = path.join(stageRoot, `winsw-${winSw.version}`);
    fs.mkdirSync(stageDir);
    fs.copyFileSync(artifact, path.join(stageDir, winSw.artifact), fs.constants.COPYFILE_EXCL);
    fs.copyFileSync(license, path.join(stageDir, winSw.license), fs.constants.COPYFILE_EXCL);
    const manifest = {
      product: winSw.product,
      version: winSw.version,
      platform: winSw.platform,
      artifact: winSw.artifact,
      artifactSha256: winSw.sha256,
      executableSha256: await sha256(path.join(stageDir, winSw.artifact)),
      license: winSw.license,
      licenseSha256: await sha256(path.join(stageDir, winSw.license)),
      runtimeRequirement: winSw.runtimeRequirement,
      source: winSw.source,
      licenseSource: winSw.licenseSource,
      verification: "pinned GitHub release asset and license SHA-256",
    };
    fs.writeFileSync(path.join(stageDir, "runtime-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { flag: "wx" });
    assertInside(runtimeRoot, target);
    if (fs.existsSync(target)) throw new Error("WinSW destination appeared during preparation; it was left untouched.");
    fs.renameSync(stageDir, target);
    console.log(`Downloaded and verified WinSW ${winSw.version} from its pinned Windows x64 release.`);
  } finally {
    const resolvedStage = fs.realpathSync(stageRoot);
    if (path.dirname(resolvedStage).toLowerCase() !== fs.realpathSync(binDir).toLowerCase()
        || !path.basename(resolvedStage).startsWith(".verified-winsw-")) {
      throw new Error("Refusing to clean a staging path outside the WinSW runtime directory.");
    }
    fs.rmSync(stageRoot, { recursive: true, force: true });
  }
}

async function main() {
  if (process.platform !== "win32" || process.arch !== "x64") {
    throw new Error("Caddy and WinSW portable binaries are currently pinned for Windows x64.");
  }
  for (const directory of [runtimeRoot, binDir, downloadsDir]) assertPlainDirectory(directory);
  await Promise.all([verifyCaddy(), verifyWinSw()]);
}

main().catch((error) => {
  console.error(`Edge runtime preparation failed: ${error instanceof Error ? error.message : "unknown error"}`);
  process.exitCode = 1;
});
