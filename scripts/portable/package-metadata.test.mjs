import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  createDependencyLicenseBundle,
  hashDirectoryTree,
  normalizeDependencyLicenseReport,
} from './package-metadata.mjs';

function makeTempRoot(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nodria-package-metadata-test-'));
  t.after(() => {
    const resolved = fs.realpathSync(root);
    const expectedPrefix = path.join(fs.realpathSync(os.tmpdir()), 'nodria-package-metadata-test-');
    assert.ok(resolved.toLowerCase().startsWith(expectedPrefix.toLowerCase()));
    fs.rmSync(resolved, { recursive: true, force: true });
  });
  return root;
}

test('dependency manifest is sorted and excludes local install paths', () => {
  const report = {
    MIT: [
      {
        name: 'zod', versions: ['4.0.0'], paths: ['C:\\Users\\private\\node_modules\\zod'],
        license: 'MIT', homepage: 'https://zod.dev/',
      },
      {
        name: '@scope/example', versions: ['1.0.0'], paths: ['/home/private/node_modules/example'],
        license: 'MIT', homepage: 'file:///private/homepage',
      },
    ],
  };

  const packages = normalizeDependencyLicenseReport(report);
  assert.deepEqual(packages.map((entry) => entry.name), ['@scope/example', 'zod']);
  const serialized = JSON.stringify(packages);
  assert.equal(serialized.includes('paths'), false);
  assert.equal(serialized.includes('C:\\Users'), false);
  assert.equal(serialized.includes('/home/private'), false);
  assert.equal(serialized.includes('file:///'), false);
  assert.equal(packages[1].homepage, 'https://zod.dev/');
});

test('directory digest is stable across file timestamps and changes with content', (t) => {
  const root = makeTempRoot(t);
  const nested = path.join(root, 'nested');
  fs.mkdirSync(nested);
  const source = path.join(nested, 'asset.bin');
  fs.writeFileSync(source, 'first payload');

  const first = hashDirectoryTree(root);
  fs.utimesSync(source, new Date('2001-01-01T00:00:00Z'), new Date('2001-01-01T00:00:00Z'));
  assert.deepEqual(hashDirectoryTree(root), first);

  fs.writeFileSync(source, 'second payload');
  assert.notEqual(hashDirectoryTree(root).sha256, first.sha256);
  assert.equal(first.fileCount, 1);
  assert.equal(first.totalBytes, Buffer.byteLength('first payload'));
});

test('license bundle copies root notices and records packages with no notice file', (t) => {
  const root = makeTempRoot(t);
  const packageRoot = path.join(root, 'node_modules', '@scope', 'sample');
  const noNoticeRoot = path.join(root, 'node_modules', 'no-notice');
  const destinationRoot = path.join(root, 'stage', 'third-party-licenses');
  fs.mkdirSync(packageRoot, { recursive: true });
  fs.mkdirSync(noNoticeRoot, { recursive: true });
  fs.mkdirSync(path.dirname(destinationRoot), { recursive: true });
  fs.writeFileSync(path.join(packageRoot, 'package.json'), JSON.stringify({ name: '@scope/sample', version: '1.2.3' }));
  fs.writeFileSync(path.join(packageRoot, 'LICENSE-MIT'), 'MIT license text\n');
  fs.writeFileSync(path.join(noNoticeRoot, 'package.json'), JSON.stringify({ name: 'no-notice', version: '2.0.0' }));

  const packages = createDependencyLicenseBundle({
    MIT: [
      { name: '@scope/sample', versions: ['1.2.3'], paths: [packageRoot], license: 'MIT' },
      { name: 'no-notice', versions: ['2.0.0'], paths: [noNoticeRoot], license: 'MIT' },
    ],
  }, { projectRoot: root, destinationRoot });

  const sample = packages.find((entry) => entry.name === '@scope/sample');
  const missing = packages.find((entry) => entry.name === 'no-notice');
  assert.equal(sample.licenseTextStatus, 'included');
  assert.equal(sample.licenseFiles.length, 1);
  assert.match(sample.licenseFiles[0].path, /^third-party-licenses\//);
  assert.equal(sample.licenseFiles[0].sha256, createHash('sha256').update('MIT license text\n').digest('hex'));
  assert.equal(fs.readFileSync(path.join(root, 'stage', sample.licenseFiles[0].path.replaceAll('/', path.sep)), 'utf8'), 'MIT license text\n');
  assert.equal(missing.licenseTextStatus, 'not-found-in-package-root');
  assert.deepEqual(missing.licenseFiles, []);
  assert.equal(JSON.stringify(packages).includes(root), false);
});

test('license bundler rejects package paths outside the source tree', (t) => {
  const root = makeTempRoot(t);
  const outside = makeTempRoot(t);
  fs.writeFileSync(path.join(outside, 'package.json'), JSON.stringify({ name: 'external', version: '1.0.0' }));
  assert.throws(() => createDependencyLicenseBundle({
    MIT: [{ name: 'external', versions: ['1.0.0'], paths: [outside], license: 'MIT' }],
  }, { projectRoot: root, destinationRoot: path.join(root, 'stage', 'third-party-licenses') }), /outside the project root/);
});

test('malformed package report fails closed', () => {
  assert.throws(() => normalizeDependencyLicenseReport({ MIT: [{ name: '../unsafe', versions: ['1.0.0'] }] }), /invalid package name/);
  assert.throws(() => normalizeDependencyLicenseReport({ MIT: {} }), /Invalid pnpm license group/);
});
