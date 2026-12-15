'use strict';

/* Copies the web app into desktop/site so the Windows app carries its own
   copy of the pages. Run before every build, and before `npm start`. */

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'site');

const PAGES = [
  'index.html',
  'app.html',
  'signin.html',
  'billing.html',
  'welcome.html',
  'privacy.html',
  'terms.html',
  'cookies.html',
  'refund.html',
  'accessibility.html',
  'numbers.html',
  'share.html',
  '404.html'
];

const DIRS = ['css', 'js', 'assets'];
const FILES = ['manifest.webmanifest', 'sw.js'];

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(source, target);
    else if (entry.isFile()) fs.copyFileSync(source, target);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

for (const page of PAGES) {
  const source = path.join(ROOT, page);
  if (!fs.existsSync(source)) throw new Error(`Missing page: ${page}`);
  fs.copyFileSync(source, path.join(OUT, page));
}

for (const dir of DIRS) {
  copyDir(path.join(ROOT, dir), path.join(OUT, dir));
}

for (const file of FILES) {
  fs.copyFileSync(path.join(ROOT, file), path.join(OUT, file));
}

/* The desktop bridge is only loaded inside the Windows app. It lives in
   js/desktop.js there and nowhere else. */
fs.copyFileSync(path.join(__dirname, 'renderer', 'desktop.js'), path.join(OUT, 'js', 'desktop.js'));

const count = (dir) => fs.readdirSync(dir, { withFileTypes: true })
  .reduce((sum, entry) => sum + (entry.isDirectory() ? count(path.join(dir, entry.name)) : 1), 0);

console.log(`Blumi site copied: ${count(OUT)} files in desktop/site`);
