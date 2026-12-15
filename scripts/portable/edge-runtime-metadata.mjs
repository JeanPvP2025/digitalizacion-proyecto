export const edgeRuntimeArtifacts = Object.freeze({
  caddy: Object.freeze({
    product: "Caddy",
    version: "2.11.9",
    platform: "win32-x64",
    archive: "caddy_2.11.9_windows_amd64.zip",
    archiveSha256: "ad93112d335ee687100c4c9f11bced16ca590377976b7fe7883882b9e797e472",
    executableSha256: "2622e239c79df700b0eb92cbd950d1edee365e155a7859f358f0e55f002df591",
    licenseSha256: "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30",
    source: "https://github.com/caddyserver/caddy/releases/download/v2.11.9/caddy_2.11.9_windows_amd64.zip",
    executable: "caddy.exe",
    sbom: "caddy_2.11.9_windows_amd64.sbom",
    sbomSha256: "a9efa5c18e63646db22af6277b43a5969cdc7fc6a5d262871c164ad0ba4a7da9",
    sbomSource: "https://github.com/caddyserver/caddy/releases/download/v2.11.9/caddy_2.11.9_windows_amd64.sbom",
  }),
  windowsServiceWrapper: Object.freeze({
    product: "WinSW",
    version: "2.15.0",
    platform: "win32-x64",
    artifact: "WinSW.NET462.exe",
    sha256: "ebe20e08107b2bb0b27125d22aee432018b1a55f33fb2f4d9acc678328d0515b",
    source: "https://github.com/winsw/winsw/releases/download/v2.15.0/WinSW.NET462.exe",
    license: "LICENSE.txt",
    licenseSha256: "1cdf703c10a70e5973bf3acf2a5eeabe7746237155b92db2034aeae26fdf7802",
    licenseSource: "https://raw.githubusercontent.com/winsw/winsw/v2.15.0/LICENSE.txt",
    runtimeRequirement: ".NET Framework 4.6.2 or newer",
  }),
});

export const officialArtifactHosts = Object.freeze([
  "github.com",
  "raw.githubusercontent.com",
  "release-assets.githubusercontent.com",
]);
