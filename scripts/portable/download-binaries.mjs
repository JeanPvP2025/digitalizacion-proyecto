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
const postgres = {
  version: '16.16',
  file: 'postgresql-16.16-1-windows-x64-binaries.zip',
  url: 'https://get.enterprisedb.com/postgresql/postgresql-16.16-1-windows-x64-binaries.zip',
  allowedHosts: new Set(['get.enterprisedb.com']),
  sha256: '5c0d06f3d26a929ecb36dd931409f1e51a4181355794a259b90aae8bffc57a9f',
  destination: path.join(binDir, 'postgresql-16.16'),
  maxBytes: 500 * 1024 * 1024,
};
const postgrest = {
  version: '16.6',
  file: 'postgrest-v16.6-windows-x86-64.zip',
  url: 'https://github.com/PostgREST/postgrest/releases/download/v16.6/postgrest-v16.6-windows-x86-64.zip',
  allowedHosts: new Set(['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com']),
  sha256: '77c9e51d7c177a8e1a1e7399f1c43ebecd4c0a895c231b58a3e524a87df115ea',
  destination: path.join(binDir, 'postgrest-16.6'),
  maxBytes: 50 * 1024 * 1024,
};

function assertInside(parent, candidate) {
  const realParent = fs.realpathSync(parent);
  const resolved = path.resolve(candidate);
  const relative = path.relative(realParent, resolved);
  if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    throw new Error(`Refusing a path outside the runtime directory: ${candidate}`);
  }
}

async function sha256(file) {
  const digest = createHash('sha256');
  await pipeline(fs.createReadStream(file), new Transform({
    transform(chunk, _encoding, callback) {
      digest.update(chunk);
      callback(null, chunk);
    },
  }), new Transform({ transform(_chunk, _encoding, callback) { callback(); } }));
  return digest.digest('hex');
}

async function verifiedArchive(entry, tempDir) {
  const archivePath = path.join(downloadsDir, entry.file);
  if (fs.existsSync(archivePath)) {
    const actual = await sha256(archivePath);
    if (actual !== entry.sha256) {
      throw new Error(`Existing archive checksum mismatch; it was left untouched: ${entry.file}`);
    }
    console.log(`Verified existing archive: ${entry.file}`);
    return archivePath;
  }

  if (entry === postgres) {
    let checksumResponse;
    try {
      checksumResponse = await fetch(entry.url + '.sha256', { redirect: 'follow', signal: AbortSignal.timeout(20_000) });
    } catch (error) {
      const detail = error?.cause?.code ?? error?.cause?.message ?? error?.message ?? 'unknown network error';
      throw new Error(`Official checksum request failed for ${entry.file}: ${detail}`);
    }
    if (!entry.allowedHosts.has(new URL(checksumResponse.url).hostname.toLowerCase())) {
      throw new Error(`Unexpected checksum source for ${entry.file}.`);
    }
    if (!checksumResponse.ok) throw new Error(`Could not verify the official EDB checksum sidecar for ${entry.file}.`);
    const publishedHash = /^([a-f0-9]{64})\s+/i.exec((await checksumResponse.text()).trim())?.[1]?.toLowerCase();
    if (publishedHash !== entry.sha256) throw new Error(`The published EDB checksum does not match the pinned artifact for ${entry.file}.`);
  }

  let response;
  try {
    response = await fetch(entry.url, { redirect: 'follow', signal: AbortSignal.timeout(120_000) });
  } catch (error) {
    const detail = error?.cause?.code ?? error?.cause?.message ?? error?.message ?? 'unknown network error';
    throw new Error(`Network request failed for ${entry.file}: ${detail}`);
  }
  if (!entry.allowedHosts.has(new URL(response.url).hostname.toLowerCase())) {
    throw new Error(`Unexpected download source for ${entry.file}.`);
  }
  if (!response.ok || !response.body) throw new Error(`Download failed for ${entry.file}: HTTP ${response.status}`);
  const declaredLength = Number(response.headers.get('content-length') ?? 0);
  if (declaredLength > entry.maxBytes) throw new Error(`Refusing oversized download: ${entry.file}`);

  let size = 0;
  const digest = createHash('sha256');
  const tempPath = path.join(tempDir, entry.file);
  try {
    await pipeline(
      Readable.fromWeb(response.body),
      new Transform({
        transform(chunk, _encoding, callback) {
          size += chunk.byteLength;
          if (size > entry.maxBytes) return callback(new Error(`Refusing oversized download: ${entry.file}`));
          digest.update(chunk);
          callback(null, chunk);
        },
      }),
      fs.createWriteStream(tempPath, { flags: 'wx' }),
    );
  } catch (error) {
    const detail = error?.cause?.code ?? error?.cause?.message ?? error?.message ?? 'unknown stream error';
    throw new Error(`Download stream failed for ${entry.file}: ${detail}`);
  }
  const actual = digest.digest('hex');
  if (actual !== entry.sha256) throw new Error(`Downloaded archive checksum mismatch: ${entry.file}`);

  if (fs.existsSync(archivePath)) throw new Error(`Archive appeared during download; existing file was left untouched: ${entry.file}`);
  fs.renameSync(tempPath, archivePath);
  console.log(`Downloaded and SHA-256 verified: ${entry.file}`);
  return archivePath;
}

function extractVerifiedArchive(entry, archivePath, stageDir, expectedPath, expectedVersion, runtimePath = '') {
  execFileSync('tar', ['-xf', archivePath, '-C', stageDir], { stdio: 'inherit', windowsHide: true });
  const executable = path.join(stageDir, expectedPath);
  if (!fs.existsSync(executable)) throw new Error(`Archive is missing its expected executable: ${expectedPath}`);
  const versionOutput = execFileSync(executable, ['--version'], {
    encoding: 'utf8', windowsHide: true,
    env: runtimePath ? { ...process.env, PATH: runtimePath + path.delimiter + process.env.PATH } : process.env,
  }).trim();
  if (!versionOutput.includes(expectedVersion)) {
    throw new Error(`Extracted ${entry.file} did not report the pinned version ${expectedVersion}.`);
  }
  return executable;
}

async function main() {
  if (process.platform !== 'win32' || process.arch !== 'x64') {
    throw new Error('The bundled PostgreSQL and PostgREST artifacts are currently pinned for Windows x64.');
  }
  for (const directory of [runtimeRoot, binDir, downloadsDir]) {
    if (!fs.existsSync(directory)) fs.mkdirSync(directory, { recursive: true });
    if (fs.lstatSync(directory).isSymbolicLink()) throw new Error(`Refusing a reparse point: ${directory}`);
  }
  const postgresExists = fs.existsSync(postgres.destination);
  const postgrestExists = fs.existsSync(postgrest.destination);
  if (postgresExists || postgrestExists) {
    if (!postgresExists || !postgrestExists) throw new Error('Only part of the pinned runtime exists; existing files were left untouched.');
    const postgresManifest = JSON.parse(fs.readFileSync(path.join(postgres.destination, 'runtime-manifest.json'), 'utf8'));
    const postgrestManifest = JSON.parse(fs.readFileSync(path.join(postgrest.destination, 'runtime-manifest.json'), 'utf8'));
    const postgresExe = path.join(postgres.destination, 'pgsql', 'bin', 'postgres.exe');
    const postgrestExe = path.join(postgrest.destination, 'postgrest.exe');
    if (postgresManifest.version !== postgres.version || postgresManifest.archiveSha256 !== postgres.sha256
        || postgresManifest.executableSha256 !== await sha256(postgresExe)
        || postgrestManifest.version !== postgrest.version || postgrestManifest.archiveSha256 !== postgrest.sha256
        || postgrestManifest.executableSha256 !== await sha256(postgrestExe)) {
      throw new Error('An existing pinned runtime failed integrity verification; it was left untouched.');
    }
    const checkedPostgres = execFileSync(postgresExe, ['--version'], { encoding: 'utf8', windowsHide: true }).trim();
    const checkedPostgrest = execFileSync(postgrestExe, ['--version'], {
      encoding: 'utf8', windowsHide: true,
      env: { ...process.env, PATH: path.join(postgres.destination, 'pgsql', 'bin') + path.delimiter + process.env.PATH },
    }).trim();
    if (!checkedPostgres.endsWith(postgres.version) || checkedPostgrest !== `PostgREST ${postgrest.version}`) {
      throw new Error('An existing pinned runtime reports an unexpected version; it was left untouched.');
    }
    console.log(`Existing PostgreSQL ${postgres.version} and PostgREST ${postgrest.version} passed integrity checks.`);
    return;
  }
  assertInside(runtimeRoot, postgres.destination);
  assertInside(runtimeRoot, postgrest.destination);

  const stageRoot = fs.mkdtempSync(path.join(binDir, `.verified-runtime-${randomUUID()}-`));
  const tempRoot = fs.mkdtempSync(path.join(downloadsDir, `.verified-download-${randomUUID()}-`));
  try {
    const [postgresArchive, postgrestArchive] = await Promise.all([
      verifiedArchive(postgres, tempRoot),
      verifiedArchive(postgrest, tempRoot),
    ]);
    const postgresStage = path.join(stageRoot, 'postgresql-16.16');
    const postgrestStage = path.join(stageRoot, 'postgrest-16.6');
    fs.mkdirSync(postgresStage);
    fs.mkdirSync(postgrestStage);
    const postgresExecutable = extractVerifiedArchive(postgres, postgresArchive, postgresStage, path.join('pgsql', 'bin', 'postgres.exe'), `PostgreSQL) ${postgres.version}`);
    extractVerifiedArchive(postgrest, postgrestArchive, postgrestStage, 'postgrest.exe', postgrest.version, path.dirname(postgresExecutable));
    const postgresManifest = {
      product: 'PostgreSQL', version: postgres.version, platform: 'win32-x64',
      archive: postgres.file, archiveSha256: postgres.sha256,
      executableSha256: await sha256(postgresExecutable),
      source: postgres.url, verification: 'pinned official EDB SHA-256',
    };
    const postgrestManifest = {
      product: 'PostgREST', version: postgrest.version, platform: 'win32-x64',
      archive: postgrest.file, archiveSha256: postgrest.sha256,
      executableSha256: await sha256(path.join(postgrestStage, 'postgrest.exe')),
      source: postgrest.url, verification: 'pinned GitHub release asset SHA-256',
    };
    fs.writeFileSync(path.join(postgresStage, 'runtime-manifest.json'), JSON.stringify(postgresManifest, null, 2) + '\n', { flag: 'wx' });
    fs.writeFileSync(path.join(postgrestStage, 'runtime-manifest.json'), JSON.stringify(postgrestManifest, null, 2) + '\n', { flag: 'wx' });

    fs.renameSync(postgresStage, postgres.destination);
    fs.renameSync(postgrestStage, postgrest.destination);

    console.log(`Verified PostgreSQL ${postgres.version} and PostgREST ${postgrest.version} installed side by side.`);
  } finally {
    fs.rmSync(stageRoot, { recursive: true, force: true });
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`Runtime preparation failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  process.exitCode = 1;
});
