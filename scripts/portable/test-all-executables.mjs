import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const packageArg = process.argv.indexOf('--package');
const packageRoot = path.resolve(packageArg >= 0
  ? process.argv[packageArg + 1]
  : process.env.NODRIA_TEST_PACKAGE || path.join(rootDir, 'dist', 'NODRIA-Portable-LAN'));
const pgBin = path.join(packageRoot, 'bin', 'pgsql', 'bin');
const nodeBin = path.join(packageRoot, 'bin', 'node');
const environment = Object.fromEntries(
  ['PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'COMSPEC', 'PATHEXT']
    .filter((key) => process.env[key])
    .map((key) => [key, process.env[key]]),
);
environment.PATH = pgBin + path.delimiter + nodeBin + path.delimiter + (process.env.PATH ?? '');
const binaries = [
  { name: 'node.exe', file: path.join(nodeBin, 'node.exe'), args: ['--version'], includes: 'v24.22.3' },
  { name: 'node.js runtime', file: path.join(nodeBin, 'node.exe'), args: ['-e', 'console.log(12345)'], includes: '12345' },
  { name: 'postgrest.exe', file: path.join(packageRoot, 'bin', 'postgrest.exe'), args: ['--version'], includes: 'PostgREST 16.6' },
  ...[
    ['postgres.exe', 'postgres', '16.16'], ['initdb.exe', 'initdb', '16.16'], ['pg_ctl.exe', 'pg_ctl', '16.16'],
    ['psql.exe', 'psql', '16.16'], ['createdb.exe', 'createdb', '16.16'], ['dropdb.exe', 'dropdb', '16.16'],
    ['pg_dump.exe', 'pg_dump', '16.16'], ['pg_restore.exe', 'pg_restore', '16.16'], ['pg_isready.exe', 'pg_isready', '16.16'],
    ['vacuumdb.exe', 'vacuumdb', '16.16'], ['reindexdb.exe', 'reindexdb', '16.16'],
  ].map(([filename, label, version]) => ({
    name: filename,
    file: path.join(pgBin, filename),
    args: ['--version'],
    includes: version,
    label,
  })),
];

let failed = false;
console.log(`Checking the packaged executables in ${packageRoot}`);
for (const item of binaries) {
  try {
    if (!fs.existsSync(item.file)) throw new Error('file is missing');
    const output = execFileSync(item.file, item.args, { env: environment, timeout: 10_000, encoding: 'utf8', windowsHide: true }).trim();
    if (!output.includes(item.includes)) throw new Error(`unexpected version output: ${output.slice(0, 120)}`);
    console.log(`[PASS] ${item.name}: ${output.split(/\r?\n/)[0]}`);
  } catch (error) {
    failed = true;
    console.error(`[FAIL] ${item.name}: ${error instanceof Error ? error.message : 'execution failed'}`);
  }
}

if (failed) process.exitCode = 1;
else console.log('All packaged runtime executables passed their version checks.');
