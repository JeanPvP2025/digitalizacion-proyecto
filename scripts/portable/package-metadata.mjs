import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const LICENSE_FILE_PATTERN = /^(?:licen[cs]e|copying|notice)(?:[._ -].*)?$/i;
const PACKAGE_NAME_PATTERN = /^(?:@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i;

function compareStrings(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function safeSegment(value) {
  return value.replace(/^@/, '').replaceAll('/', '__').replace(/[^A-Za-z0-9._+-]/g, '_');
}

function isWithin(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === '' || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
}

export function sha256File(file) {
  const hash = createHash('sha256');
  const descriptor = fs.openSync(file, 'r');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytesRead;
    while ((bytesRead = fs.readSync(descriptor, buffer, 0, buffer.length, null)) > 0) {
      hash.update(buffer.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(descriptor);
  }
  return hash.digest('hex');
}

export function hashDirectoryTree(directory) {
  const root = fs.realpathSync(directory);
  const files = [];

  function collect(current) {
    const entries = fs.readdirSync(current, { withFileTypes: true })
      .sort((left, right) => compareStrings(left.name, right.name));
    for (const entry of entries) {
      const absolute = path.join(current, entry.name);
      const stat = fs.lstatSync(absolute);
      if (stat.isSymbolicLink()) throw new Error(`Tree digest refuses a symbolic link: ${absolute}`);
      if (stat.isDirectory()) collect(absolute);
      else if (stat.isFile()) files.push(absolute);
      else throw new Error(`Tree digest encountered an unsupported file: ${absolute}`);
    }
  }

  collect(root);
  files.sort((left, right) => compareStrings(
    path.relative(root, left).split(path.sep).join('/'),
    path.relative(root, right).split(path.sep).join('/'),
  ));

  const treeHash = createHash('sha256');
  let totalBytes = 0;
  for (const file of files) {
    const relative = path.relative(root, file).split(path.sep).join('/');
    const stat = fs.statSync(file);
    totalBytes += stat.size;
    treeHash.update(relative, 'utf8');
    treeHash.update('\0');
    treeHash.update(String(stat.size), 'utf8');
    treeHash.update('\0');
    treeHash.update(sha256File(file), 'ascii');
    treeHash.update('\n');
  }

  return { sha256: treeHash.digest('hex'), fileCount: files.length, totalBytes };
}

function flattenLicenseReport(report) {
  if (!report || typeof report !== 'object' || Array.isArray(report)) {
    throw new Error('pnpm license report must be an object grouped by license.');
  }

  const packages = [];
  for (const licenseGroup of Object.keys(report).sort(compareStrings)) {
    const entries = report[licenseGroup];
    if (!Array.isArray(entries)) throw new Error(`Invalid pnpm license group: ${licenseGroup}`);
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object' || typeof entry.name !== 'string'
          || !PACKAGE_NAME_PATTERN.test(entry.name)) {
        throw new Error('pnpm license report contains an invalid package name.');
      }
      const versions = Array.isArray(entry.versions)
        ? [...new Set(entry.versions.filter((version) => typeof version === 'string' && version.trim()))].sort(compareStrings)
        : [];
      if (versions.length === 0) throw new Error(`pnpm license report has no version for ${entry.name}.`);
      const declaredLicense = typeof entry.license === 'string' && entry.license.trim()
        ? entry.license.trim()
        : licenseGroup.trim() || 'NOASSERTION';
      const homepage = typeof entry.homepage === 'string' ? entry.homepage.trim() : '';
      let safeHomepage;
      try {
        const parsed = new URL(homepage);
        if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) safeHomepage = parsed.href;
      } catch { /* Invalid or non-HTTPS homepages are omitted from the distributable manifest. */ }

      packages.push({
        name: entry.name,
        versions,
        license: declaredLicense,
        ...(safeHomepage ? { homepage: safeHomepage } : {}),
        sourcePaths: Array.isArray(entry.paths) ? entry.paths.filter((item) => typeof item === 'string') : [],
      });
    }
  }

  packages.sort((left, right) => compareStrings(left.name, right.name)
    || compareStrings(left.versions.join(','), right.versions.join(','))
    || compareStrings(left.license, right.license));
  return packages;
}

export function normalizeDependencyLicenseReport(report) {
  return flattenLicenseReport(report).map((entry) => {
    const normalized = { ...entry };
    delete normalized.sourcePaths;
    return normalized;
  });
}

export function createDependencyLicenseBundle(report, { projectRoot, destinationRoot }) {
  const root = fs.realpathSync(projectRoot);
  fs.mkdirSync(destinationRoot, { recursive: true });
  const packageEntries = flattenLicenseReport(report);
  const merged = new Map();

  for (const entry of packageEntries) {
    const key = `${entry.name}\0${entry.versions.join(',')}\0${entry.license}`;
    let manifestEntry = merged.get(key);
    if (!manifestEntry) {
      manifestEntry = {
        name: entry.name,
        versions: entry.versions,
        license: entry.license,
        ...(entry.homepage ? { homepage: entry.homepage } : {}),
        licenseFiles: [],
      };
      merged.set(key, manifestEntry);
    }

    const sourceRoots = [];
    for (const sourcePath of entry.sourcePaths) {
      const resolved = fs.realpathSync(path.resolve(sourcePath));
      if (!isWithin(root, resolved)) throw new Error(`Dependency path is outside the project root for ${entry.name}.`);
      const stat = fs.statSync(resolved);
      if (!stat.isDirectory()) throw new Error(`Dependency path is not a directory for ${entry.name}.`);
      const packageJsonPath = path.join(resolved, 'package.json');
      if (!fs.existsSync(packageJsonPath)) throw new Error(`Dependency package metadata is missing for ${entry.name}.`);
      const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
      if (packageJson.name !== entry.name || typeof packageJson.version !== 'string') {
        throw new Error(`Dependency package identity does not match pnpm's report for ${entry.name}.`);
      }
      sourceRoots.push({ resolved, version: packageJson.version });
    }

    const uniqueRoots = [...new Map(sourceRoots.map((source) => [
      `${source.resolved.toLowerCase()}\0${source.version}`,
      source,
    ])).values()].sort((left, right) => compareStrings(
      `${left.version}\0${path.relative(root, left.resolved)}`,
      `${right.version}\0${path.relative(root, right.resolved)}`,
    ));

    for (const source of uniqueRoots) {
      const packageDirectory = path.join(destinationRoot, `${safeSegment(entry.name)}@${safeSegment(source.version)}`);
      const files = fs.readdirSync(source.resolved, { withFileTypes: true })
        .filter((file) => file.isFile() && LICENSE_FILE_PATTERN.test(file.name))
        .sort((left, right) => compareStrings(left.name.toLowerCase(), right.name.toLowerCase())
          || compareStrings(left.name, right.name));
      for (const file of files) {
        const sourceFile = path.join(source.resolved, file.name);
        const checksum = sha256File(sourceFile);
        fs.mkdirSync(packageDirectory, { recursive: true });
        const destinationFile = path.join(packageDirectory, file.name.replace(/[^A-Za-z0-9._+-]/g, '_'));
        if (fs.existsSync(destinationFile)) {
          if (sha256File(destinationFile) !== checksum) {
            throw new Error(`Conflicting dependency license texts for ${entry.name}@${source.version}.`);
          }
        } else {
          fs.copyFileSync(sourceFile, destinationFile, fs.constants.COPYFILE_EXCL);
        }
        const relative = path.relative(destinationRoot, destinationFile).split(path.sep).join('/');
        if (!manifestEntry.licenseFiles.some((item) => item.path === relative)) {
          manifestEntry.licenseFiles.push({ path: `third-party-licenses/${relative}`, sha256: checksum });
        }
      }
    }
  }

  const packages = [...merged.values()].sort((left, right) => compareStrings(left.name, right.name)
    || compareStrings(left.versions.join(','), right.versions.join(','))
    || compareStrings(left.license, right.license));
  for (const entry of packages) {
    entry.licenseFiles.sort((left, right) => compareStrings(left.path, right.path));
    entry.licenseTextStatus = entry.licenseFiles.length > 0 ? 'included' : 'not-found-in-package-root';
  }
  return packages;
}
