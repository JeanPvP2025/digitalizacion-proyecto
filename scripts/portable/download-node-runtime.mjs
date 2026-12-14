import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..', '..');
const runtimeRoot = path.join(rootDir, 'portable-runtime');
const binDir = path.join(runtimeRoot, 'bin');
const downloadsDir = path.join(runtimeRoot, 'downloads');
const version = '24.22.3';
const filename = `node-v${version}-win-x64-node.exe`;
const source = `https://nodejs.org/dist/v${version}/win-x64/node.exe`;
const officialRelease = `https://nodejs.org/en/blog/release/v${version}`;
// Pinned from the PGP-signed SHASUMS in the official Node.js v24.22.3 release.
const sha256Expected = '86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6';
const destination = path.join(binDir, `node-${version}`);
const executable = path.join(destination, 'node.exe');
const manifestPath = path.join(destination, 'runtime-manifest.json');
const artifactPath = path.join(downloadsDir, filename);
const maxBytes = 150 * 1024 * 1024;

function assertInside(parent, candidate) {
  const realParent = fs.realpathSync(parent);
  const resolved = path.resolve(candidate);
  const relative = path.relative(realParent, resolved);
  if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    throw new Error(`Refusing a path outside the runtime directory: ${candidate}`);
  }
}

function assertPlainDirectory(directory) {
  if (!fs.existsSync(directory)) fs.mkdirSync(directory, { recursive: true });
  if (fs.lstatSync(directory).isSymbolicLink()) throw new Error(`Refusing a reparse point: ${directory}`);
}

async function hashFile(file) {
  const digest = createHash('sha256');
  await pipeline(fs.createReadStream(file), new Transform({
    transform(chunk, _encoding, callback) {
      digest.update(chunk);
      callback(null, chunk);
    },
  }), new Transform({ transform(_chunk, _encoding, callback) { callback(); } }));
  return digest.digest('hex');
}

function checkVersion(file) {
  const value = execFileSync(file, ['--version'], { encoding: 'utf8', windowsHide: true }).trim();
  if (value !== `v${version}`) throw new Error(`Expected Node.js v${version}, found ${value}.`);
}

function checkAuthenticode(file) {
  const command = "$signature = Get-AuthenticodeSignature -LiteralPath $env:NODRIA_NODE_PATH; if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'CN=OpenJS Foundation') { exit 1 }; Write-Output $signature.SignerCertificate.Subject";
  const powershell = (process.env.PATH ?? '').split(path.delimiter)
    .map((directory) => path.join(directory, 'pwsh.exe'))
    .find((candidate) => fs.existsSync(candidate)) ?? 'powershell.exe';
  const signer = execFileSync(powershell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command], {
    encoding: 'utf8', windowsHide: true,
    env: {
      SystemRoot: process.env.SystemRoot,
      WINDIR: process.env.WINDIR,
      PATH: process.env.PATH,
      NODRIA_NODE_PATH: file,
    },
  }).trim();
  if (!signer.includes('CN=OpenJS Foundation')) throw new Error('Node.js Authenticode signer is not OpenJS Foundation.');
  return signer;
}

async function verifyInstalledRuntime() {
  if (!fs.existsSync(destination)) return false;
  if (fs.lstatSync(destination).isSymbolicLink()) throw new Error(`Refusing a reparse point: ${destination}`);
  if (!fs.existsSync(executable) || !fs.existsSync(manifestPath)) {
    throw new Error(`Existing Node.js runtime is incomplete and was left untouched: ${destination}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (fs.statSync(executable).size > maxBytes) throw new Error('Existing Node.js executable exceeded the pinned artifact size limit.');
  const actualHash = await hashFile(executable);
  if (manifest.product !== 'Node.js' || manifest.version !== version || manifest.platform !== 'win32-x64'
      || manifest.artifact !== filename || manifest.artifactSha256 !== sha256Expected
      || manifest.source !== source || manifest.officialRelease !== officialRelease
      || !/^[0-9a-f]{64}$/.test(manifest.executableSha256 ?? '')
      || actualHash !== manifest.executableSha256 || actualHash !== sha256Expected) {
    throw new Error(`Existing Node.js runtime provenance failed validation and was left untouched: ${destination}`);
  }
  checkVersion(executable);
  const signer = checkAuthenticode(executable);
  if (manifest.authenticodeSigner !== signer) throw new Error('Existing Node.js Authenticode provenance does not match its manifest.');
  console.log(`Existing Node.js ${version} passed hash, version and Authenticode checks.`);
  return true;
}

async function downloadArtifact(tempDir) {
  if (fs.existsSync(artifactPath)) {
    if (fs.lstatSync(artifactPath).isSymbolicLink()) throw new Error(`Refusing a reparse point: ${artifactPath}`);
    const actualHash = await hashFile(artifactPath);
    if (actualHash !== sha256Expected) throw new Error(`Existing Node.js artifact checksum mismatch; it was left untouched: ${filename}`);
    console.log(`Verified existing official Node.js artifact: ${filename}`);
    return artifactPath;
  }

  let response;
  try {
    response = await fetch(source, { redirect: 'follow', signal: AbortSignal.timeout(120_000) });
  } catch (error) {
    const detail = error?.cause?.code ?? error?.cause?.message ?? error?.message ?? 'unknown network error';
    throw new Error(`Official Node.js download failed: ${detail}`);
  }
  const finalUrl = new URL(response.url);
  if (finalUrl.protocol !== 'https:' || finalUrl.hostname.toLowerCase() !== 'nodejs.org') {
    throw new Error('Node.js download redirected to an untrusted host.');
  }
  if (!response.ok || !response.body) throw new Error(`Node.js download failed: HTTP ${response.status}`);
  const declaredLength = Number(response.headers.get('content-length') ?? 0);
  if (declaredLength > maxBytes) throw new Error('Refusing an oversized Node.js download.');

  const tempArtifact = path.join(tempDir, filename);
  const digest = createHash('sha256');
  let size = 0;
  await pipeline(
    Readable.fromWeb(response.body),
    new Transform({
      transform(chunk, _encoding, callback) {
        size += chunk.byteLength;
        if (size > maxBytes) return callback(new Error('Refusing an oversized Node.js download.'));
        digest.update(chunk);
        callback(null, chunk);
      },
    }),
    fs.createWriteStream(tempArtifact, { flags: 'wx' }),
  );
  if (digest.digest('hex') !== sha256Expected) throw new Error('Downloaded Node.js binary failed the official SHA-256 check.');
  if (fs.existsSync(artifactPath)) throw new Error('A Node.js artifact appeared during download; existing file was left untouched.');
  fs.renameSync(tempArtifact, artifactPath);
  console.log(`Downloaded and SHA-256 verified from nodejs.org: ${filename}`);
  return artifactPath;
}

async function main() {
  if (process.platform !== 'win32' || process.arch !== 'x64') {
    throw new Error('The pinned portable Node.js runtime is currently available for Windows x64 only.');
  }
  for (const directory of [runtimeRoot, binDir, downloadsDir]) assertPlainDirectory(directory);
  if (await verifyInstalledRuntime()) return;
  assertInside(runtimeRoot, destination);

  const tempDownloadDir = fs.mkdtempSync(path.join(downloadsDir, `.verified-node-download-${randomUUID()}-`));
  const stageRoot = fs.mkdtempSync(path.join(binDir, `.verified-node-runtime-${randomUUID()}-`));
  try {
    const artifact = await downloadArtifact(tempDownloadDir);
    const stageDir = path.join(stageRoot, `node-${version}`);
    fs.mkdirSync(stageDir);
    const stageExecutable = path.join(stageDir, 'node.exe');
    fs.copyFileSync(artifact, stageExecutable, fs.constants.COPYFILE_EXCL);
    if ((await hashFile(stageExecutable)) !== sha256Expected) throw new Error('Staged Node.js executable failed the pinned SHA-256 check.');
    checkVersion(stageExecutable);
    const signer = checkAuthenticode(stageExecutable);
    const manifest = {
      product: 'Node.js', version, platform: 'win32-x64',
      artifact: filename, artifactSha256: sha256Expected,
      executableSha256: await hashFile(stageExecutable),
      source, officialRelease,
      verification: 'official pinned SHA-256 and valid OpenJS Foundation Authenticode signature',
      authenticodeSigner: signer,
    };
    fs.writeFileSync(path.join(stageDir, 'runtime-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
    if (fs.existsSync(destination)) throw new Error('Node.js destination appeared during preparation; existing files were left untouched.');
    fs.renameSync(stageDir, destination);
    console.log(`Verified Node.js ${version} installed side by side; previous runtimes were left untouched.`);
  } finally {
    const resolvedBin = fs.realpathSync(binDir);
    const resolvedStage = fs.realpathSync(stageRoot);
    const resolvedDownloads = fs.realpathSync(downloadsDir);
    const resolvedTemp = fs.realpathSync(tempDownloadDir);
    if (path.dirname(resolvedStage).toLowerCase() !== resolvedBin.toLowerCase()
        || !path.basename(resolvedStage).startsWith('.verified-node-runtime-')
        || path.dirname(resolvedTemp).toLowerCase() !== resolvedDownloads.toLowerCase()
        || !path.basename(resolvedTemp).startsWith('.verified-node-download-')) {
      throw new Error('Refusing to clean a staging path outside its generated Node.js runtime directory.');
    }
    fs.rmSync(stageRoot, { recursive: true, force: true });
    fs.rmSync(tempDownloadDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`Node.js runtime preparation failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  process.exitCode = 1;
});
