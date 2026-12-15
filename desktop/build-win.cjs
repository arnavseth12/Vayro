'use strict';

/* Builds the Windows installer.
   1. Copies the site into desktop/site (build-site.cjs).
   2. Runs electron-builder into a temp folder, not inside the project, so a
      file watcher or antivirus lock on the project folder cannot block it.
   3. Copies Blumi-Setup.exe to ../download/Blumi-Setup.exe for the website. */

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const here = __dirname;
const out = path.join(os.tmpdir(), 'blumi-build');
const target = path.resolve(here, '..', 'download', 'Blumi-Setup.exe');
const cli = path.join(here, 'node_modules', 'electron-builder', 'out', 'cli', 'cli.js');

function run(args) {
  const result = spawnSync(process.execPath, args, {
    stdio: 'inherit',
    cwd: here,
    env: { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: 'false' }
  });
  if (result.status !== 0) process.exit(result.status || 1);
}

if (!fs.existsSync(cli)) {
  console.error('electron-builder is not installed. Run npm install in desktop/ first.');
  process.exit(1);
}

fs.rmSync(out, { recursive: true, force: true });
run([path.join(here, 'build-site.cjs')]);
run([
  cli,
  '--win', 'nsis', '--x64',
  '--publish', 'never',
  `--config.directories.output=${out}`
]);

const built = path.join(out, 'Blumi-Setup.exe');
if (!fs.existsSync(built)) {
  console.error('The build finished but Blumi-Setup.exe was not found.');
  process.exit(1);
}

fs.mkdirSync(path.dirname(target), { recursive: true });
fs.copyFileSync(built, target);
const mb = (fs.statSync(target).size / (1024 * 1024)).toFixed(1);
console.log(`Installer ready: ${target} (${mb} MB)`);
