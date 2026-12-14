import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, '..', '..');
const canonicalPackager = path.join(scriptDirectory, 'package-portable.mjs');
const result = spawnSync(process.execPath, [canonicalPackager], {
  cwd: repositoryRoot,
  env: process.env,
  stdio: 'inherit',
  windowsHide: true,
});
if (result.error) {
  console.error('Could not start the canonical portable packager:', result.error.message);
  process.exitCode = 1;
} else {
  process.exitCode = result.status ?? 1;
}