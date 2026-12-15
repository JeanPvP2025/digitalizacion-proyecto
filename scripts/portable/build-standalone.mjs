import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, '..', '..');
const buildDirName = process.env.NODRIA_PORTABLE_BUILD_DIR?.trim() || '.next-portable';
if (!/^\.next-portable(?:-[A-Za-z0-9_-]{1,64})?$/.test(buildDirName)) {
  throw new Error('NODRIA_PORTABLE_BUILD_DIR must be .next-portable or a simple suffixed variant.');
}
const publishedBuildDir = path.join(rootDir, buildDirName);
if (fs.existsSync(publishedBuildDir)) {
  throw new Error(`Refusing to overwrite an existing portable build directory: ${buildDirName}`);
}
const workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nodria-portable-build-'));
const buildDir = path.join(workspaceRoot, buildDirName);
const portableBuildSuffix = buildDirName === '.next-portable' ? 'portable' : buildDirName.slice('.next-portable-'.length);
const portableTsconfigName = `.tsconfig-portable-${portableBuildSuffix}.json`;
const portableTsconfigPath = path.join(workspaceRoot, portableTsconfigName);
function isInside(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative !== '' && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

function copyBuildTreeDereferenced(source, destination, active = new Set()) {
  const resolvedSource = fs.realpathSync(source);
  if (!isInside(workspaceRoot, resolvedSource)) {
    throw new Error(`Refusing a build output link outside the isolated workspace: ${source}`);
  }
  if (active.has(resolvedSource)) throw new Error(`Symlink cycle detected in isolated Next.js output: ${source}`);
  active.add(resolvedSource);
  try {
    const stat = fs.statSync(source);
    if (stat.isDirectory()) {
      fs.mkdirSync(destination);
      for (const entry of fs.readdirSync(source)) {
        copyBuildTreeDereferenced(path.join(source, entry), path.join(destination, entry), active);
      }
    } else if (stat.isFile()) {
      fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
    } else {
      throw new Error(`Unsupported file type in isolated Next.js output: ${source}`);
    }
  } finally {
    active.delete(resolvedSource);
  }
}

function copySourcesWithoutSecrets() {
  const ignoredRoots = new Set([
    '.git', '.data', '.next', 'dist', 'ENTREGABLE_NODRIA', 'node_modules', 'portable-runtime',
    'coverage', '.turbo', 'playwright-report', 'test-results',
  ]);
  fs.cpSync(rootDir, workspaceRoot, {
    recursive: true,
    dereference: true,
    filter(source) {
      const relative = path.relative(rootDir, source);
      if (!relative) return true;
      const segments = relative.split(path.sep);
      const first = segments[0];
      const basename = path.basename(source);
      if (ignoredRoots.has(first) || first.startsWith('.next-portable')
          || first.startsWith('.tsconfig-portable-') || basename === '.env'
          || basename.startsWith('.env.')) return false;
      const stat = fs.lstatSync(source);
      if (stat.isSymbolicLink()) {
        const resolved = fs.realpathSync(source);
        if (!isInside(rootDir, resolved)) throw new Error(`Refusing to copy a project link outside the repository: ${relative}`);
      }
      return true;
    },
  });
}

function portableInstallEnvironment() {
  return Object.fromEntries(
    [
      'PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH',
      'COMSPEC', 'PATHEXT', 'PNPM_HOME', 'COREPACK_HOME', 'HOME', 'XDG_DATA_HOME',
      'XDG_CACHE_HOME', 'LOCALAPPDATA', 'APPDATA',
    ]
      .filter((name) => process.env[name])
      .map((name) => [name, process.env[name]]),
  );
}

function resolvePnpmStoreDirectory(environment) {
  const isWindows = process.platform === 'win32';
  const executable = isWindows ? (environment.COMSPEC ?? 'cmd.exe') : 'pnpm';
  const args = isWindows
    ? ['/d', '/s', '/c', 'pnpm store path --silent']
    : ['store', 'path', '--silent'];
  const storeDirectory = execFileSync(executable, args, {
    cwd: rootDir,
    env: environment,
    encoding: 'utf8',
    windowsHide: true,
  }).trim();
  if (!path.isAbsolute(storeDirectory)) {
    throw new Error('pnpm returned a non-absolute store path; cannot safely reuse it for the isolated build.');
  }
  if (!fs.statSync(storeDirectory).isDirectory()) {
    throw new Error('pnpm returned a store path that is not an accessible directory.');
  }
  return storeDirectory;
}

function installIsolatedDependencies() {
  const args = process.platform === 'win32'
    ? ['/d', '/s', '/c', 'pnpm install --frozen-lockfile --offline']
    : ['install', '--frozen-lockfile', '--offline'];
  const executable = process.platform === 'win32' ? (process.env.ComSpec ?? 'cmd.exe') : 'pnpm';
  const installEnvironment = portableInstallEnvironment();
  try {
    installEnvironment.npm_config_store_dir = resolvePnpmStoreDirectory(installEnvironment);
    console.log('Reusing the repository pnpm store for the isolated offline build.');
    execFileSync(executable, args, { cwd: workspaceRoot, env: installEnvironment, stdio: 'inherit', windowsHide: true });
  } catch (error) {
    throw new Error(`Could not install the lockfile dependencies into the isolated build workspace. Ensure the lockfile packages are present in the local pnpm store. ${error instanceof Error ? error.message : ''}`);
  }
}

const inheritedNames = ['PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'COMSPEC', 'PATHEXT'];
const buildEnvironment = Object.fromEntries(inheritedNames.filter((name) => process.env[name]).map((name) => [name, process.env[name]]));
Object.assign(buildEnvironment, {
  NODE_ENV: 'production',
  NEXT_TELEMETRY_DISABLED: '1',
  NODRIA_PORTABLE_BUILD: 'true',
  NODRIA_PORTABLE_BUILD_DIR: buildDirName,
  NODRIA_PORTABLE_TSCONFIG_PATH: portableTsconfigName,
  NEXT_PUBLIC_PORTABLE_EDITION: 'true',
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:3000/api/supabase-local',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'portable-anon-key',
});

console.log(`Building standalone NODRIA into an isolated workspace (${buildDirName}); local env files and secrets are excluded.`);
let temporaryTsconfigCreated = false;
let publishedBuildCreated = false;
try {
  copySourcesWithoutSecrets();
  installIsolatedDependencies();
  const nextBin = path.join(workspaceRoot, 'node_modules', 'next', 'dist', 'bin', 'next');
  if (!fs.existsSync(nextBin)) throw new Error('The pinned local Next.js installation is missing from the isolated build workspace.');
  fs.copyFileSync(path.join(rootDir, 'tsconfig.json'), portableTsconfigPath, fs.constants.COPYFILE_EXCL);
  temporaryTsconfigCreated = true;
  execFileSync(process.execPath, [nextBin, 'build'], { cwd: workspaceRoot, env: buildEnvironment, stdio: 'inherit', windowsHide: true });
  const standaloneDir = path.join(buildDir, 'standalone');
  if (!fs.existsSync(path.join(standaloneDir, 'server.js'))) {
    throw new Error(`Next.js did not produce a standalone server at ${standaloneDir}.`);
  }
  if (!fs.existsSync(path.join(buildDir, 'static'))) {
    throw new Error(`Next.js static assets are missing from ${buildDir}.`);
  }
  if (!isInside(workspaceRoot, buildDir) || fs.existsSync(publishedBuildDir)) {
    throw new Error('Refusing to publish the isolated build outside the requested new directory.');
  }
  fs.mkdirSync(publishedBuildDir);
  publishedBuildCreated = true;
  for (const entry of fs.readdirSync(buildDir)) {
    copyBuildTreeDereferenced(path.join(buildDir, entry), path.join(publishedBuildDir, entry));
  }
  if (!fs.existsSync(path.join(publishedBuildDir, 'standalone', 'server.js'))
      || !fs.existsSync(path.join(publishedBuildDir, 'static'))) {
    throw new Error(`Published standalone build is incomplete at ${publishedBuildDir}.`);
  }
  console.log(`Standalone build verified at ${publishedBuildDir}. No repository env file was loaded.`);
} catch (error) {
  if (publishedBuildCreated && fs.existsSync(publishedBuildDir)) {
    const outputStat = fs.lstatSync(publishedBuildDir);
    if (!outputStat.isDirectory() || outputStat.isSymbolicLink()) {
      throw new Error('The generated build output changed into a non-directory or reparse point; left it unchanged.');
    }
    fs.rmSync(publishedBuildDir, { recursive: true, force: true });
  }
  console.error(`Portable build failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  process.exitCode = 1;
} finally {
  const resolvedTempRoot = fs.realpathSync(os.tmpdir());
  const resolvedWorkspace = fs.realpathSync(workspaceRoot);
  if (path.dirname(resolvedWorkspace).toLowerCase() !== resolvedTempRoot.toLowerCase()
      || !path.basename(resolvedWorkspace).startsWith('nodria-portable-build-')) {
    throw new Error('Refusing to clean an isolated build workspace outside the generated temp directory.');
  }
  if (temporaryTsconfigCreated && fs.existsSync(portableTsconfigPath)) {
    const temporaryStat = fs.lstatSync(portableTsconfigPath);
    if (!temporaryStat.isFile() || temporaryStat.isSymbolicLink()) {
      throw new Error(`Temporary TypeScript config changed type; refusing cleanup: ${portableTsconfigName}`);
    }
  }
  fs.rmSync(workspaceRoot, { recursive: true, force: true });
}
