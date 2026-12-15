import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDependencyLicenseBundle, hashDirectoryTree } from './package-metadata.mjs';
import { normalizeZipTimestamps } from './zip-normalizer.mjs';
import { edgeRuntimeArtifacts } from './edge-runtime-metadata.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..', '..');
const distDir = path.join(rootDir, 'dist');
const outputName = process.env.NODRIA_PORTABLE_OUTPUT_NAME?.trim() || 'NODRIA-Portable-LAN';
const buildDirName = process.argv[2] ?? process.env.NODRIA_PORTABLE_BUILD_DIR ?? '.next-portable';
if (!/^[A-Za-z0-9._-]+$/.test(outputName) || outputName === '.' || outputName === '..') {
  throw new Error('NODRIA_PORTABLE_OUTPUT_NAME must be a simple file name.');
}
if (!/^\.next-portable(?:-[A-Za-z0-9_-]{1,64})?$/.test(buildDirName)) {
  throw new Error('The portable build directory must be .next-portable or a simple suffixed variant.');
}

const targetDir = path.join(distDir, outputName);
const zipPath = path.join(distDir, outputName + '.zip');
const runtimeBin = path.join(rootDir, 'portable-runtime', 'bin');
const nodeExe = path.join(runtimeBin, 'node-24.22.3', 'node.exe');
const nodeManifestPath = path.join(runtimeBin, 'node-24.22.3', 'runtime-manifest.json');
const postgrestSource = path.join(runtimeBin, 'postgrest-16.6', 'postgrest.exe');
const postgresSource = path.join(runtimeBin, 'postgresql-16.16', 'pgsql');
const postgresManifestPath = path.join(runtimeBin, 'postgresql-16.16', 'runtime-manifest.json');
const postgrestManifestPath = path.join(runtimeBin, 'postgrest-16.6', 'runtime-manifest.json');
const caddyRuntimeDir = path.join(runtimeBin, `caddy-${edgeRuntimeArtifacts.caddy.version}`);
const caddySource = path.join(caddyRuntimeDir, 'caddy.exe');
const caddyManifestPath = path.join(caddyRuntimeDir, 'runtime-manifest.json');
const caddySbomSource = path.join(caddyRuntimeDir, edgeRuntimeArtifacts.caddy.sbom);
const caddyLicenseSource = path.join(caddyRuntimeDir, 'LICENSE');
const winSwRuntimeDir = path.join(runtimeBin, `winsw-${edgeRuntimeArtifacts.windowsServiceWrapper.version}`);
const winSwSource = path.join(winSwRuntimeDir, edgeRuntimeArtifacts.windowsServiceWrapper.artifact);
const winSwManifestPath = path.join(winSwRuntimeDir, 'runtime-manifest.json');
const winSwLicenseSource = path.join(winSwRuntimeDir, edgeRuntimeArtifacts.windowsServiceWrapper.license);
const buildRoot = path.join(rootDir, buildDirName);
const standaloneSource = path.join(buildRoot, 'standalone');
const staticSource = path.join(buildRoot, 'static');

function sha256(file) {
  const hash = createHash('sha256');
  const fd = fs.openSync(file, 'r');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytesRead;
    while ((bytesRead = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0) hash.update(buffer.subarray(0, bytesRead));
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function assertRuntimeManifest(file, product, version, checksum, executable) {
  if (!fs.existsSync(file)) throw new Error(`Verified ${product} runtime manifest is missing: ${file}`);
  const manifest = readJson(file);
  const artifactSha256 = manifest.artifactSha256 ?? manifest.archiveSha256;
  if (manifest.product !== product || manifest.version !== version || manifest.platform !== 'win32-x64'
      || artifactSha256 !== checksum || !manifest.source || !manifest.verification
      || !/^[0-9a-f]{64}$/.test(manifest.executableSha256 ?? '') || sha256(executable) !== manifest.executableSha256) {
    throw new Error(`${product} runtime provenance does not match the pinned artifact.`);
  }
}

function verifyNodeAuthenticode() {
  const check = "$s = Get-AuthenticodeSignature -LiteralPath $env:NODRIA_PORTABLE_NODE_PATH; if ($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch 'CN=OpenJS Foundation') { exit 1 }; Write-Output $s.SignerCertificate.Subject";
  const powerShell = (process.env.PATH ?? '').split(path.delimiter)
    .map((directory) => path.join(directory, 'pwsh.exe'))
    .find((candidate) => fs.existsSync(candidate)) ?? 'powershell.exe';
  return execFileSync(powerShell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', check], {
    encoding: 'utf8', windowsHide: true,
    env: { ...process.env, NODRIA_PORTABLE_NODE_PATH: nodeExe },
  }).trim();
}

function assertNodeRuntimeManifest() {
  if (!fs.existsSync(nodeManifestPath)) throw new Error(`Verified Node.js runtime manifest is missing: ${nodeManifestPath}`);
  const manifest = readJson(nodeManifestPath);
  if (manifest.product !== 'Node.js' || manifest.version !== '24.22.3' || manifest.platform !== 'win32-x64'
      || manifest.artifact !== 'node-v24.22.3-win-x64-node.exe'
      || manifest.artifactSha256 !== '86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6'
      || !manifest.source?.startsWith('https://nodejs.org/dist/v24.22.3/')
      || !manifest.officialRelease?.startsWith('https://nodejs.org/en/blog/release/v24.22.3')
      || !/^[0-9a-f]{64}$/.test(manifest.executableSha256 ?? '')
      || manifest.executableSha256 !== sha256(nodeExe)
      || !manifest.authenticodeSigner?.includes('CN=OpenJS Foundation')) {
    throw new Error('Node.js runtime provenance does not match the pinned official artifact.');
  }
}

function verifyRuntime() {
  for (const required of [nodeExe, postgrestSource, postgresManifestPath, postgrestManifestPath,
    caddySource, caddyManifestPath, caddySbomSource, caddyLicenseSource,
    winSwSource, winSwManifestPath, winSwLicenseSource,
    path.join(postgresSource, 'bin', 'postgres.exe'), path.join(postgresSource, 'bin', 'initdb.exe'),
    path.join(postgresSource, 'bin', 'pg_ctl.exe'), path.join(postgresSource, 'bin', 'createdb.exe'),
    path.join(postgresSource, 'bin', 'psql.exe'), path.join(postgresSource, 'bin', 'pg_dump.exe'),
    path.join(postgresSource, 'bin', 'pg_restore.exe')]) {
    if (!fs.existsSync(required)) throw new Error(`Required verified portable runtime component is missing: ${required}`);
  }
  assertRuntimeManifest(postgresManifestPath, 'PostgreSQL', '16.16', '5c0d06f3d26a929ecb36dd931409f1e51a4181355794a259b90aae8bffc57a9f', path.join(postgresSource, 'bin', 'postgres.exe'));
  assertRuntimeManifest(postgrestManifestPath, 'PostgREST', '16.6', '77c9e51d7c177a8e1a1e7399f1c43ebecd4c0a895c231b58a3e524a87df115ea', postgrestSource);
  assertRuntimeManifest(caddyManifestPath, edgeRuntimeArtifacts.caddy.product, edgeRuntimeArtifacts.caddy.version,
    edgeRuntimeArtifacts.caddy.archiveSha256, caddySource);
  assertRuntimeManifest(winSwManifestPath, edgeRuntimeArtifacts.windowsServiceWrapper.product,
    edgeRuntimeArtifacts.windowsServiceWrapper.version, edgeRuntimeArtifacts.windowsServiceWrapper.sha256, winSwSource);
  const caddyManifest = readJson(caddyManifestPath);
  const winSwManifest = readJson(winSwManifestPath);
  if (caddyManifest.sbom !== edgeRuntimeArtifacts.caddy.sbom
      || caddyManifest.sbomSha256 !== edgeRuntimeArtifacts.caddy.sbomSha256
      || caddyManifest.executableSha256 !== edgeRuntimeArtifacts.caddy.executableSha256
      || caddyManifest.licenseSha256 !== edgeRuntimeArtifacts.caddy.licenseSha256
      || sha256(caddySbomSource) !== edgeRuntimeArtifacts.caddy.sbomSha256
      || sha256(caddySource) !== edgeRuntimeArtifacts.caddy.executableSha256
      || sha256(caddyLicenseSource) !== edgeRuntimeArtifacts.caddy.licenseSha256) {
    throw new Error('Caddy SBOM or license provenance does not match the pinned release.');
  }
  if (winSwManifest.licenseSha256 !== edgeRuntimeArtifacts.windowsServiceWrapper.licenseSha256
      || sha256(winSwLicenseSource) !== edgeRuntimeArtifacts.windowsServiceWrapper.licenseSha256) {
    throw new Error('WinSW license provenance does not match the pinned release.');
  }
  assertNodeRuntimeManifest();

  const nodeVersion = execFileSync(nodeExe, ['--version'], { encoding: 'utf8', windowsHide: true }).trim();
  if (nodeVersion !== 'v24.22.3') throw new Error(`Portable Node.js version is not the pinned LTS build: ${nodeVersion}`);
  const nodeSigner = verifyNodeAuthenticode();
  const postgresVersion = execFileSync(path.join(postgresSource, 'bin', 'postgres.exe'), ['--version'], { encoding: 'utf8', windowsHide: true }).trim();
  if (!postgresVersion.endsWith('16.16')) throw new Error(`Portable PostgreSQL version is not pinned: ${postgresVersion}`);
  const postgrestVersion = execFileSync(postgrestSource, ['--version'], {
    encoding: 'utf8', windowsHide: true,
    env: { ...process.env, PATH: path.join(postgresSource, 'bin') + path.delimiter + process.env.PATH },
  }).trim();
  if (postgrestVersion !== 'PostgREST 16.6') throw new Error(`Portable PostgREST version is not pinned: ${postgrestVersion}`);
  const caddyVersion = execFileSync(caddySource, ['version'], { encoding: 'utf8', windowsHide: true }).trim();
  if (caddyVersion.split(/\s+/)[0] !== `v${edgeRuntimeArtifacts.caddy.version}`) {
    throw new Error(`Portable Caddy version is not pinned: ${caddyVersion}`);
  }
  return nodeSigner;
}

function assertNoSecretFilename(name) {
  if (/^\.env(?:\.|$)/i.test(name) || /(?:^|\.)((?:pem|pfx|p12|key))$/i.test(name)
      || /^(?:instance\.json|service-role\.json)$/i.test(name)) {
    throw new Error(`Refusing to package a secret/configuration file: ${name}`);
  }
}

function copyDirDereferenced(source, destination, filterFn, active = new Set()) {
  if (!fs.existsSync(source)) throw new Error(`Required package input is missing: ${source}`);
  const resolvedSource = fs.realpathSync(source);
  const resolvedRoot = fs.realpathSync(rootDir);
  const relativeSource = path.relative(resolvedRoot, resolvedSource);
  if (relativeSource === '..' || relativeSource.startsWith('..' + path.sep) || path.isAbsolute(relativeSource)) {
    throw new Error(`Refusing to package a symlink outside the project root: ${source}`);
  }
  if (active.has(resolvedSource)) throw new Error(`Symlink cycle detected while packaging: ${source}`);
  active.add(resolvedSource);
  fs.mkdirSync(destination, { recursive: true });
  try {
    for (const entry of fs.readdirSync(source, { withFileTypes: true })
      .sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
      const sourcePath = path.join(source, entry.name);
      const destinationPath = path.join(destination, entry.name);
      if (filterFn && !filterFn(sourcePath, entry)) continue;
      assertNoSecretFilename(entry.name);
      const realEntryPath = fs.realpathSync(sourcePath);
      const relativeEntry = path.relative(resolvedRoot, realEntryPath);
      if (relativeEntry === '..' || relativeEntry.startsWith('..' + path.sep) || path.isAbsolute(relativeEntry)) {
        throw new Error(`Refusing to package a symlink outside the project root: ${sourcePath}`);
      }
      const stat = fs.statSync(sourcePath);
      if (stat.isDirectory()) copyDirDereferenced(sourcePath, destinationPath, filterFn, active);
      else if (stat.isFile()) fs.copyFileSync(sourcePath, destinationPath, fs.constants.COPYFILE_EXCL);
      else throw new Error(`Unsupported runtime file while packaging: ${sourcePath}`);
    }
  } finally {
    active.delete(resolvedSource);
  }
}

function copyFile(source, destination) {
  if (!fs.existsSync(source)) throw new Error(`Required package file is missing: ${source}`);
  assertNoSecretFilename(path.basename(source));
  fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
}

function ensureFreshDirectory(directory) {
  if (fs.lstatSync(directory).isSymbolicLink()) throw new Error(`Refusing a reparse point at package destination: ${directory}`);
  const pathExists = (candidate) => {
    try { fs.lstatSync(candidate); return true; } catch (error) {
      if (error?.code === 'ENOENT') return false;
      throw error;
    }
  };
  if (pathExists(targetDir) || pathExists(zipPath)) {
    throw new Error('The selected output already exists. Existing packages were left untouched; choose another NODRIA_PORTABLE_OUTPUT_NAME.');
  }
}

if (process.platform !== 'win32' || process.arch !== 'x64') {
  throw new Error('The portable runtime is currently available for Windows x64 only.');
}
if (!fs.existsSync(standaloneSource) || !fs.existsSync(path.join(standaloneSource, 'server.js'))
    || !fs.existsSync(staticSource)) {
  throw new Error(`Standalone build is missing or incomplete. Run build-standalone.mjs for ${buildDirName} first.`);
}
const nodeSigner = verifyRuntime();
if (!fs.existsSync(distDir)) fs.mkdirSync(distDir, { recursive: true });
ensureFreshDirectory(distDir);

const stagingRoot = fs.mkdtempSync(path.join(distDir, '.nodria-package-'));
const stagedPackage = path.join(stagingRoot, outputName);
const stagedZip = path.join(distDir, `.nodria-package-${randomUUID()}.zip`);
const verificationZip = path.join(distDir, `.nodria-package-${randomUUID()}.zip`);
let publishedDirectory = false;

try {
  fs.mkdirSync(stagedPackage);
  const scriptsToCopy = [
    'NODRIA.bat', 'Detener-NODRIA.bat', 'Instalar-Servicio-NODRIA.bat', 'Desinstalar-Servicio-NODRIA.bat', 'Copia-de-Seguridad.bat',
    'Restaurar-Copia-NODRIA.bat', 'Configurar-Firewall-NODRIA.bat',
    'Administrar-Recuperacion-NODRIA.bat', 'Administrar-Recuperacion-NODRIA.ps1',
    'Firewall-NODRIA.ps1', 'Diagnostico-LAN-NODRIA.ps1', 'Firewall-Rule-Assessment.psm1', 'Start-NODRIA.ps1', 'Stop-NODRIA.ps1',
    'Launch-NODRIA.ps1', 'Install-Service-NODRIA.ps1', 'Uninstall-Service-NODRIA.ps1', 'Service-Host.ps1',
    'Backup-NODRIA.ps1', 'Restore-NODRIA.ps1', 'https-probe.mjs',
  ];
  for (const script of scriptsToCopy) copyFile(path.join(scriptDir, script), path.join(stagedPackage, script));

  const targetBin = path.join(stagedPackage, 'bin');
  fs.mkdirSync(targetBin);
  const targetNode = path.join(targetBin, 'node');
  fs.mkdirSync(targetNode);
  copyFile(nodeExe, path.join(targetNode, 'node.exe'));
  copyFile(postgrestSource, path.join(targetBin, 'postgrest.exe'));
  copyFile(caddySource, path.join(targetBin, 'caddy.exe'));
  copyFile(winSwSource, path.join(targetBin, 'NODRIA-Service.exe'));
  copyFile(postgresManifestPath, path.join(targetBin, 'postgresql-runtime-manifest.json'));
  copyFile(postgrestManifestPath, path.join(targetBin, 'postgrest-runtime-manifest.json'));
  copyFile(caddyManifestPath, path.join(targetBin, 'caddy-runtime-manifest.json'));
  copyFile(winSwManifestPath, path.join(targetBin, 'winsw-runtime-manifest.json'));
  const targetPostgres = path.join(targetBin, 'pgsql');
  fs.mkdirSync(targetPostgres);
  for (const directory of ['bin', 'lib', 'share']) {
    copyDirDereferenced(path.join(postgresSource, directory), path.join(targetPostgres, directory));
  }

  const targetApp = path.join(stagedPackage, 'app');
  copyDirDereferenced(standaloneSource, targetApp);
  // Next's standalone tree uses pnpm's virtual store. Once symlinks are
  // dereferenced for a Windows-friendly ZIP, packages under
  // node_modules/.pnpm/node_modules are no longer on Node's resolution path
  // for the flattened top-level packages (notably @swc/helpers).
  const transitiveNodeModules = path.join(standaloneSource, 'node_modules', '.pnpm', 'node_modules');
  const packagedNodeModules = path.join(targetApp, 'node_modules');
  if (fs.existsSync(transitiveNodeModules)) {
    for (const entry of fs.readdirSync(transitiveNodeModules, { withFileTypes: true })
      .sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0)) {
      const source = path.join(transitiveNodeModules, entry.name);
      const destination = path.join(packagedNodeModules, entry.name);
      if (!fs.existsSync(destination)) copyDirDereferenced(source, destination);
    }
  }
  try {
    const nextRequire = createRequire(path.join(packagedNodeModules, 'next', 'package.json'));
    nextRequire.resolve('@swc/helpers/_/_interop_require_default');
  } catch (error) {
    throw new Error(`Portable Next.js dependency resolution is incomplete: ${error.message}`);
  }
  // The standalone server's baked Next.js config uses the requested distDir
  // (for example `.next-portable-release12`), not the default `.next` path.
  // Keep browser chunks beside that exact build directory or HTML loads while
  // every client-side route and interaction fails with a static 404.
  const packagedStatic = path.join(targetApp, buildDirName, 'static');
  copyDirDereferenced(staticSource, packagedStatic);
  if (!fs.existsSync(path.join(targetApp, buildDirName, 'BUILD_ID'))
      || !fs.existsSync(path.join(packagedStatic, 'chunks'))) {
    throw new Error(`Portable Next.js static output was not packaged beside its configured distDir (${buildDirName}).`);
  }
  copyDirDereferenced(path.join(rootDir, 'public'), path.join(targetApp, 'public'));

  const targetMigrations = path.join(stagedPackage, 'migrations');
  fs.mkdirSync(targetMigrations);
  copyFile(path.join(scriptDir, 'bootstrap-local-db.sql'), path.join(targetMigrations, 'bootstrap-local-db.sql'));
  copyFile(path.join(scriptDir, 'local-auth.sql'), path.join(targetMigrations, 'local-auth.sql'));
  copyFile(path.join(scriptDir, 'z-local-auth-admin-recovery.sql'), path.join(targetMigrations, 'z-local-auth-admin-recovery.sql'));
  const migrationSource = path.join(rootDir, 'supabase', 'migrations');
  for (const name of fs.readdirSync(migrationSource).filter((item) => item.endsWith('.sql')).sort()) {
    copyFile(path.join(migrationSource, name), path.join(targetMigrations, name));
  }

  const packageJson = readJson(path.join(rootDir, 'package.json'));
  const productionLicenseReport = JSON.parse(execFileSync(process.env.ComSpec || 'cmd.exe', [
    '/d', '/s', '/c', 'pnpm licenses list --prod --json',
  ], { cwd: rootDir, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, windowsHide: true }));
  const bundledLicenseDirectory = path.join(stagedPackage, 'third-party-licenses');
  const dependencyPackages = createDependencyLicenseBundle(productionLicenseReport, {
    projectRoot: rootDir,
    destinationRoot: bundledLicenseDirectory,
  });
  const caddyLicenses = path.join(bundledLicenseDirectory, 'caddy');
  const winSwLicenses = path.join(bundledLicenseDirectory, 'winsw');
  fs.mkdirSync(caddyLicenses);
  fs.mkdirSync(winSwLicenses);
  copyFile(caddyLicenseSource, path.join(caddyLicenses, 'LICENSE'));
  copyFile(caddySbomSource, path.join(caddyLicenses, path.basename(caddySbomSource)));
  copyFile(winSwLicenseSource, path.join(winSwLicenses, 'LICENSE.txt'));
  fs.writeFileSync(path.join(stagedPackage, 'DEPENDENCIES.json'), JSON.stringify({
    schemaVersion: 1,
    project: { name: packageJson.name, version: packageJson.version, packageManager: packageJson.packageManager },
    scope: 'pnpm production dependency graph',
    generatedBy: 'pnpm licenses list --prod --json',
    packages: dependencyPackages,
  }, null, 2) + '\n', { flag: 'wx' });

  const applicationTree = hashDirectoryTree(targetApp);
  const sourceCommit = execFileSync('git', ['-C', rootDir, 'rev-parse', 'HEAD'], {
    cwd: rootDir, encoding: 'utf8', windowsHide: true,
  }).trim();
  if (!/^[0-9a-f]{40,64}$/i.test(sourceCommit)) throw new Error('Could not identify the source Git revision for the package.');
  const sourceWorkingTreeDirty = execFileSync('git', ['-C', rootDir, 'status', '--porcelain', '--untracked-files=normal'], {
    cwd: rootDir, encoding: 'utf8', windowsHide: true,
  }).trim().length > 0;
  const manifest = {
    product: 'NODRIA portable LAN',
    applicationVersion: packageJson.version,
    artifactName: outputName,
    platform: 'Windows x64',
    sourceCommit,
    sourceWorkingTreeDirty,
    sourceBuildDirectory: buildDirName,
    applicationTreeSha256: applicationTree.sha256,
    applicationTreeFileCount: applicationTree.fileCount,
    applicationTreeBytes: applicationTree.totalBytes,
    productionDependencyCount: dependencyPackages.length,
    dependencyLicenseTextsIncluded: dependencyPackages.reduce((count, item) => count + item.licenseFiles.length, 0),
    dependencyPackagesWithoutRootLicenseText: dependencyPackages
      .filter((item) => item.licenseTextStatus === 'not-found-in-package-root').map((item) => item.name),
    node: {
      version: '24.22.3', sha256: sha256(nodeExe), authenticodeSigner: nodeSigner,
      officialArtifactSha256: '86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6',
      source: readJson(nodeManifestPath).source, officialRelease: readJson(nodeManifestPath).officialRelease,
    },
    postgresql: { version: '16.16', archiveSha256: '5c0d06f3d26a929ecb36dd931409f1e51a4181355794a259b90aae8bffc57a9f' },
    postgrest: { version: '16.6', archiveSha256: '77c9e51d7c177a8e1a1e7399f1c43ebecd4c0a895c231b58a3e524a87df115ea' },
    caddy: {
      version: edgeRuntimeArtifacts.caddy.version,
      archiveSha256: edgeRuntimeArtifacts.caddy.archiveSha256,
      executableSha256: edgeRuntimeArtifacts.caddy.executableSha256,
      sbomSha256: edgeRuntimeArtifacts.caddy.sbomSha256,
      source: edgeRuntimeArtifacts.caddy.source,
      sbomSource: edgeRuntimeArtifacts.caddy.sbomSource,
    },
    windowsServiceWrapper: {
      version: edgeRuntimeArtifacts.windowsServiceWrapper.version,
      artifactSha256: edgeRuntimeArtifacts.windowsServiceWrapper.sha256,
      licenseSha256: edgeRuntimeArtifacts.windowsServiceWrapper.licenseSha256,
      source: edgeRuntimeArtifacts.windowsServiceWrapper.source,
      runtimeRequirement: edgeRuntimeArtifacts.windowsServiceWrapper.runtimeRequirement,
    },
  };
  fs.writeFileSync(path.join(stagedPackage, 'runtime-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });

  const readme = `NODRIA — SERVIDOR PORTABLE PARA WINDOWS x64\n\n` +
    `Versiones incluidas: Node.js 24.22.3, PostgreSQL 16.16, PostgREST 16.6 y Caddy ${edgeRuntimeArtifacts.caddy.version}; WinSW ${edgeRuntimeArtifacts.windowsServiceWrapper.version} permite instalar el servicio opcional de Windows.\n` +
    `Inicia con NODRIA.bat, elige LAN o local y comparte la URL HTTPS LAN mostrada tras validar TLS.\n` +
    `En LAN, Caddy sirve HTTPS en la IP elegida; Next.js, PostgreSQL y PostgREST escuchan solo en loopback.\n` +
    `Cada cliente debe confiar expresamente en data\\Caddy\\pki\\authorities\\local\\root.crt o usar una CA ya confiable.\n` +
    `El modo local individual queda restringido a http://127.0.0.1.\n\n` +
    `En la primera instalación se muestra un código de un solo uso. El administrador debe crear su cuenta con ese código.\n` +
    `Las contraseñas, sesiones y datos de negocio se guardan en PostgreSQL en data\\db. No borres esa carpeta.\n` +
    `Usa Detener-NODRIA.bat para detener esta instalación y Copia-de-Seguridad.bat para generar una copia validada.\n` +
    `Tras reclamar la cuenta administradora, Instalar-Servicio-NODRIA.bat (elevado) registra el servicio opcional como NT AUTHORITY\\LocalService; Desinstalar-Servicio-NODRIA.bat lo retira sin borrar datos.\n` +
    `La restauración requiere NODRIA detenido, valida SHA-256 y conserva la base anterior para recuperación.\n` +
    `Administrar-Recuperacion-NODRIA.bat permite restablecer una contraseña desde la consola local; la acción revoca sesiones y deja auditoría en PostgreSQL.\n` +
    `Configurar-Firewall-NODRIA.bat -Action Enable crea una regla limitada a Caddy, el puerto web, el perfil Private y LocalSubnet; -Action Disable elimina solo esa regla.\n` +
    `La recuperación por correo, pagos reales y proveedores externos requieren Internet y no se simulan como éxitos en modo offline.\n\n` +
    `Consulta MANUAL-SERVIDOR.md, MANUAL-USUARIO.md, SEGURIDAD.md y SOLUCION-DE-PROBLEMAS.md antes de exponer el servicio.\n`;
  fs.writeFileSync(path.join(stagedPackage, 'LEEME.txt'), readme, 'utf8');
  for (const doc of ['MANUAL-SERVIDOR.md', 'MANUAL-USUARIO.md', 'SEGURIDAD.md', 'SOLUCION-DE-PROBLEMAS.md', 'REQUISITOS.md']) {
    copyFile(path.join(rootDir, 'docs', 'portable', doc), path.join(stagedPackage, doc));
  }
  for (const doc of ['LICENSING.md', 'CHANGELOG.md']) {
    copyFile(path.join(rootDir, 'docs', 'portable', doc), path.join(stagedPackage, doc));
  }
  const releaseDocs = path.join(stagedPackage, 'docs');
  fs.mkdirSync(releaseDocs);
  for (const doc of ['ARCHITECTURE.md', 'STATUS.md', 'TESTING.md', 'LAN_MODE_EXECUTION.md', 'FUNCTIONAL_PARITY_MATRIX.md', 'RELEASE_READINESS.md']) {
    copyFile(path.join(rootDir, 'docs', doc), path.join(releaseDocs, doc));
  }
  const releaseVerificationDocs = path.join(releaseDocs, 'portable');
  fs.mkdirSync(releaseVerificationDocs);
  for (const doc of ['VERIFICATION-v66.md', 'VERIFICATION-v67.md', 'VERIFICATION-v68.md', 'VERIFICATION-v69.md', 'VERIFICATION-v70.md', 'VERIFICATION-v71.md', 'VERIFICATION-v72.md', 'VERIFICATION-v73.md', 'VERIFICATION-v74.md', 'VERIFICATION-v75.md', 'VERIFICATION-v76.md', 'VERIFICATION-v77.md', 'VERIFICATION-v78.md']) {
    copyFile(path.join(rootDir, 'docs', 'portable', doc), path.join(releaseVerificationDocs, doc));
  }

  const fixedArchiveTime = '1980-01-01 00:00 UTC';
  execFileSync('tar', ['-a', '-cf', stagedZip, '--mtime', fixedArchiveTime, '-C', stagingRoot, outputName], { stdio: 'inherit', windowsHide: true });
  normalizeZipTimestamps(stagedZip);
  const listing = execFileSync('tar', ['-tf', stagedZip], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  const archiveEntries = new Set(listing.split(/\r?\n/));
  if (!['VERIFICATION-v66.md', 'VERIFICATION-v67.md', 'VERIFICATION-v68.md', 'VERIFICATION-v69.md', 'VERIFICATION-v70.md', 'VERIFICATION-v71.md', 'VERIFICATION-v72.md', 'VERIFICATION-v73.md', 'VERIFICATION-v74.md', 'VERIFICATION-v75.md', 'VERIFICATION-v76.md', 'VERIFICATION-v77.md', 'VERIFICATION-v78.md']
    .every((doc) => archiveEntries.has(outputName + '/docs/portable/' + doc))) {
    throw new Error('The portable archive is missing a linked verification report.');
  }
  if (!listing.split(/\r?\n/).some((line) => line.startsWith(outputName + '/'))) {
    throw new Error('The generated archive did not contain the NODRIA package root.');
  }
  const zipHash = sha256(stagedZip);
  const zipBytes = fs.statSync(stagedZip).size;
  if (zipBytes < 1_000_000) throw new Error('The generated archive is unexpectedly small.');

  execFileSync('tar', ['-a', '-cf', verificationZip, '--mtime', fixedArchiveTime, '-C', stagingRoot, outputName], {
    stdio: 'inherit', windowsHide: true,
  });
  normalizeZipTimestamps(verificationZip);
  if (fs.statSync(verificationZip).size !== zipBytes || sha256(verificationZip) !== zipHash) {
    throw new Error('The same staged portable package produced different ZIP bytes on a second serialization.');
  }

  ensureFreshDirectory(distDir);
  fs.renameSync(stagedPackage, targetDir);
  publishedDirectory = true;
  fs.linkSync(stagedZip, zipPath);
  fs.unlinkSync(stagedZip);
  fs.unlinkSync(verificationZip);
  console.log(`Portable package created: ${zipPath}`);
  console.log(`Size: ${(zipBytes / (1024 * 1024)).toFixed(2)} MiB`);
  console.log(`SHA-256: ${zipHash}`);
} catch (error) {
  console.error(`Packaging failed${publishedDirectory ? '; the verified expanded folder was preserved' : ''}: ${error instanceof Error ? error.message : 'unknown error'}`);
  process.exitCode = 1;
} finally {
  const resolvedDist = fs.realpathSync(distDir);
  const resolvedStage = fs.realpathSync(stagingRoot);
  if (path.dirname(resolvedStage).toLowerCase() !== resolvedDist.toLowerCase()
      || !path.basename(resolvedStage).startsWith('.nodria-package-')) {
    throw new Error('Refusing to clean a staging path outside the generated NODRIA package directory.');
  }
  fs.rmSync(stagingRoot, { recursive: true, force: true });
  if (fs.existsSync(stagedZip)) fs.rmSync(stagedZip, { force: true });
  if (fs.existsSync(verificationZip)) fs.rmSync(verificationZip, { force: true });
}
