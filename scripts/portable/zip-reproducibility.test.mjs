import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { normalizeZipTimestamps } from './zip-normalizer.mjs';

const tarVersion = (() => {
  try { return execFileSync('tar', ['--version'], { encoding: 'utf8', windowsHide: true }); }
  catch { return ''; }
})();
const supportedHost = process.platform === 'win32' && /bsdtar/i.test(tarVersion);

test('Windows bsdtar serializes the same ZIP payload identically with a fixed timestamp', { skip: !supportedHost }, (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nodria-zip-repro-test-'));
  t.after(() => {
    const resolved = fs.realpathSync(root);
    const expectedPrefix = path.join(fs.realpathSync(os.tmpdir()), 'nodria-zip-repro-test-');
    assert.ok(resolved.toLowerCase().startsWith(expectedPrefix.toLowerCase()));
    fs.rmSync(resolved, { recursive: true, force: true });
  });

  const payload = path.join(root, 'payload');
  fs.mkdirSync(payload);
  fs.writeFileSync(path.join(payload, 'stable.txt'), 'stable payload\n');
  const firstZip = path.join(root, 'first.zip');
  const secondZip = path.join(root, 'second.zip');
  const archive = (destination) => execFileSync('tar', [
    '-a', '-cf', destination, '--mtime', '1980-01-01 00:00 UTC', '-C', root, 'payload',
  ], { windowsHide: true });

  archive(firstZip);
  const firstNormalization = normalizeZipTimestamps(firstZip);
  archive(secondZip);
  const secondNormalization = normalizeZipTimestamps(secondZip);
  assert.deepEqual(secondNormalization, firstNormalization);
  const first = fs.readFileSync(firstZip);
  const second = fs.readFileSync(secondZip);
  if (!first.equals(second)) {
    let offset = 0;
    while (offset < Math.min(first.length, second.length) && first[offset] === second[offset]) offset += 1;
    const contextStart = Math.max(0, offset - 16);
    const contextEnd = Math.min(Math.max(first.length, second.length), offset + 32);
    const firstHex = first.subarray(contextStart, Math.min(first.length, contextEnd)).toString('hex');
    const secondHex = second.subarray(contextStart, Math.min(second.length, contextEnd)).toString('hex');
    assert.fail(`ZIP output differs at byte ${offset}; first=${firstHex}; second=${secondHex}`);
  }
});
