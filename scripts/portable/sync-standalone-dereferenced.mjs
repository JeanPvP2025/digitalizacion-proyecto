console.error('This legacy synchronizer is retired because it deleted existing package files.');
console.error('Use build-standalone.mjs followed by package-portable.mjs; both preserve existing outputs.');
process.exitCode = 2;
