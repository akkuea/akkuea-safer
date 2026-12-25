#!/usr/bin/env node
// Adds a private term (1 to 3 words) to .hygiene/local.json, which git ignores, and prints the
// value for the HYGIENE_DENYLIST secret in CI. Treat the hashes as private: they can be guessed.
// Usage: node scripts/hygiene-add.mjs "some term"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { hashTerm, normalize } from './lib/hygiene-core.mjs';

const term = process.argv.slice(2).join(' ');
const n = normalize(term).split(' ').filter(Boolean).length;
if (n < 1 || n > 3) {
  console.error('term must be 1 to 3 words');
  process.exit(1);
}
const file = '.hygiene/local.json';
const list = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
const h = hashTerm(term);
if (!list.includes(h)) list.push(h);
mkdirSync('.hygiene', { recursive: true });
writeFileSync(file, JSON.stringify(list.sort(), null, 2) + '\n');
console.log(`local list now has ${list.length} entries. HYGIENE_DENYLIST value for CI:`);
console.log(list.join(','));
