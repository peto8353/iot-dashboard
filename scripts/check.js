/**
 * check.js – kontrola syntaxe a štruktúry zdrojového kódu.
 *
 * Spustenie:  node scripts/check.js   alebo   make check
 *
 * Kontroluje:
 *   1. syntax všetkých JavaScript súborov (node --check),
 *   2. HTML: povinné prvky a existenciu odkazovaných CSS/JS súborov,
 *   3. CSS: vyváženie zátvoriek { } a ukončenie komentárov.
 *
 * Pri akejkoľvek chybe skončí s kódom 1 (make aj CI potom zlyhá).
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data');
const errors = [];
let checked = 0;

/** Rekurzívne nájde súbory s danou príponou. */
function findFiles(dir, ext) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return findFiles(full, ext);
    return entry.name.endsWith(ext) ? [full] : [];
  });
}

const rel = (file) => path.relative(ROOT, file);

/* ---------- 1. JavaScript ---------- */
const jsFiles = [DATA, path.join(ROOT, 'scripts'), path.join(ROOT, 'tests')]
  .flatMap((dir) => findFiles(dir, '.js'));

for (const file of jsFiles) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  checked++;
  if (result.status !== 0) {
    errors.push(`${rel(file)}: chyba syntaxe\n${result.stderr.trim()}`);
  }
}

/* ---------- 2. HTML ---------- */
for (const file of findFiles(DATA, '.html')) {
  const html = fs.readFileSync(file, 'utf8');
  checked++;

  const required = [
    [/^<!DOCTYPE html>/i, 'chýba <!DOCTYPE html> na začiatku'],
    [/<html[^>]*\blang="[a-z-]+"/i, 'chýba atribút lang v <html>'],
    [/<meta[^>]*charset="?utf-8"?/i, 'chýba <meta charset="UTF-8">'],
    [/<meta[^>]*name="viewport"/i, 'chýba <meta name="viewport"> (responzivita)'],
    [/<title>[^<]+<\/title>/i, 'chýba <title>'],
    [/<\/html>\s*$/i, 'chýba ukončenie </html>']
  ];
  for (const [pattern, message] of required) {
    if (!pattern.test(html)) errors.push(`${rel(file)}: ${message}`);
  }

  // Odkazované lokálne súbory (href/src) musia existovať
  for (const match of html.matchAll(/\b(?:href|src)="([^"#:?]+)"/g)) {
    const target = path.resolve(path.dirname(file), match[1]);
    if (!fs.existsSync(target)) {
      errors.push(`${rel(file)}: odkazovaný súbor neexistuje: ${match[1]}`);
    }
  }

  // Duplicitné id by spôsobili chyby v JavaScripte
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (duplicates.length) {
    errors.push(`${rel(file)}: duplicitné id: ${[...new Set(duplicates)].join(', ')}`);
  }
}

/* ---------- 3. CSS ---------- */
for (const file of findFiles(DATA, '.css')) {
  const css = fs.readFileSync(file, 'utf8');
  checked++;

  const opened = (css.match(/\/\*/g) || []).length;
  const closed = (css.match(/\*\//g) || []).length;
  if (opened !== closed) {
    errors.push(`${rel(file)}: neukončený komentár /* */`);
    continue;
  }
  const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let depth = 0;
  for (const char of code) {
    if (char === '{') depth++;
    if (char === '}') depth--;
    if (depth < 0) break;
  }
  if (depth !== 0) errors.push(`${rel(file)}: nevyvážené zátvorky { }`);
}

/* ---------- Výsledok ---------- */
if (errors.length) {
  console.error(`Kontrola zlyhala (${errors.length} chýb):`);
  errors.forEach((e) => console.error(' - ' + e));
  process.exit(1);
}
console.log(`Kontrola OK: ${checked} súborov bez chýb.`);
