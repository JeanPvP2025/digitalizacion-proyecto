import assert from "node:assert/strict";
import test from "node:test";
import { edgeRuntimeArtifacts, officialArtifactHosts } from "./edge-runtime-metadata.mjs";

const checksum = /^[0-9a-f]{64}$/;

test("portable edge runtime artifacts are pinned to secure official HTTPS sources", () => {
  assert.deepEqual(officialArtifactHosts, [
    "github.com",
    "raw.githubusercontent.com",
    "release-assets.githubusercontent.com",
  ]);

  for (const artifact of Object.values(edgeRuntimeArtifacts)) {
    assert.match(artifact.version, /^\d+\.\d+\.\d+$/);
    assert.equal(artifact.platform, "win32-x64");
    const source = new URL(artifact.source);
    assert.equal(source.protocol, "https:");
    assert.ok(officialArtifactHosts.includes(source.hostname));
    assert.match(artifact.sha256 ?? artifact.archiveSha256, checksum);
  }

  const caddy = edgeRuntimeArtifacts.caddy;
  assert.equal(new URL(caddy.sbomSource).protocol, "https:");
  assert.ok(officialArtifactHosts.includes(new URL(caddy.sbomSource).hostname));
  assert.match(caddy.executableSha256, checksum);
  assert.match(caddy.licenseSha256, checksum);
  assert.match(caddy.sbomSha256, checksum);

  const winSw = edgeRuntimeArtifacts.windowsServiceWrapper;
  assert.equal(new URL(winSw.licenseSource).protocol, "https:");
  assert.ok(officialArtifactHosts.includes(new URL(winSw.licenseSource).hostname));
  assert.match(winSw.licenseSha256, checksum);
  assert.match(winSw.runtimeRequirement, /\.NET Framework/);
});
