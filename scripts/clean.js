/**
 * clean.js – odstránenie vygenerovaných súborov (adresár dist/).
 *
 * Spustenie:  node scripts/clean.js   alebo   make clean
 * Funguje rovnako na Windows aj Linux (na rozdiel od príkazu rm -rf).
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DIST = path.resolve(__dirname, '..', 'dist');

if (fs.existsSync(DIST)) {
  fs.rmSync(DIST, { recursive: true, force: true });
  console.log('Odstránený adresár dist/');
} else {
  console.log('Nie je čo mazať (dist/ neexistuje).');
}
