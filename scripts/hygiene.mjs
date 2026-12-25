#!/usr/bin/env node
// Public hygiene guard. Public text describes the product only.
// Usage: node scripts/hygiene.mjs            scan the working tree
//        node scripts/hygiene.mjs --message <file>   check a commit message
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { checkSubject, parseDenylist, scanText } from './lib/hygiene-core.mjs';

// The list of private terms is never in the repository: short names can be guessed from their
// hashes. It comes from a git-ignored file on each machine and from a secret in CI.
const LOCAL_LIST = '.hygiene/local.json';
const denied = parseDenylist(
  process.env.HYGIENE_DENYLIST,
  existsSync(LOCAL_LIST) ? readFileSync(LOCAL_LIST, 'utf8') : undefined,
);
if (denied.size === 0) {
  console.warn('hygiene: no private terms loaded, checking secrets and style only');
}

const args = process.argv.slice(2);
if (args[0] === '--message') {
  const msg = readFileSync(args[1], 'utf8').replace(/^#.*$/gm, '').trim();
  const subject = msg.split('\n')[0] ?? '';
  const problems = checkSubject(subject);
  const findings = scanText(msg, denied);
  for (const p of problems) console.error(`commit message: ${p}`);
  for (const f of findings) console.error(`commit message line ${f.line}: ${f.rule}`);
  process.exit(problems.length + findings.length ? 1 : 0);
}

const SKIP = [/^package-lock\.json$/, /\.(png|jpg|jpeg|gif|ico|woff2?|pdf)$/i, /^node_modules\//];
let files;
try {
  files = execSync('git ls-files -co --exclude-standard', { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean);
} catch {
  console.error('hygiene: not inside a git repository');
  process.exit(2);
}
let bad = 0;
for (const f of files.filter((name) => name.startsWith('.hygiene/'))) {
  console.error(`${f}: the private list must not be committed`);
  bad++;
}
for (const f of files) {
  if (SKIP.some((re) => re.test(f)) || !existsSync(f)) continue;
  const findings = scanText(readFileSync(f, 'utf8'), denied);
  for (const x of findings) {
    console.error(`${f}:${x.line}: ${x.rule}`);
    bad++;
  }
}
if (bad) {
  console.error(`hygiene: ${bad} problem(s)`);
  process.exit(1);
}
console.log(`hygiene: ${files.length} files checked, no problems`);
