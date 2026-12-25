import { createHash } from 'node:crypto';

export const hashTerm = (term) => createHash('sha256').update(normalize(term)).digest('hex');

/** Lowercase words only, joined by single spaces. */
export function normalize(text) {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join(' ');
}

/**
 * Merges the private lists. Throws on a malformed entry, so a broken secret never passes silently.
 * @param {string | undefined} env comma-separated sha256 hashes
 * @param {string | undefined} fileText JSON array of sha256 hashes
 * @returns {Set<string>}
 */
export function parseDenylist(env, fileText) {
  const fromEnv = (env ?? '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
  const all = [...fromEnv, ...(fileText ? JSON.parse(fileText) : [])];
  if (all.some((h) => !/^[0-9a-f]{64}$/.test(h))) {
    throw new Error('hygiene: every private list entry must be a sha256 hash');
  }
  return new Set(all);
}

const SECRET_PATTERNS = [
  [/\bS[A-Z2-7]{55}\b/, 'Stellar secret key'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key block'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'AWS access key id'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}\b/, 'GitHub token'],
  [/\bxox[abp]-[A-Za-z0-9-]{10,}\b/, 'Slack token'],
];

/**
 * Scans text and returns findings without ever echoing a blocked term.
 * @param {string} text
 * @param {Set<string>} denied sha256 of normalized 1 to 3 word terms
 * @returns {{line:number, rule:string}[]}
 */
export function scanText(text, denied) {
  const findings = [];
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    if (line.includes('\u2014')) findings.push({ line: i + 1, rule: 'em dash' });
    for (const [re, name] of SECRET_PATTERNS) {
      if (re.test(line)) findings.push({ line: i + 1, rule: `possible secret: ${name}` });
    }
    const words = normalize(line).split(' ').filter(Boolean);
    let hit = false;
    for (let n = 1; n <= 3 && !hit; n++) {
      for (let j = 0; j + n <= words.length; j++) {
        const h = createHash('sha256')
          .update(words.slice(j, j + n).join(' '))
          .digest('hex');
        if (denied.has(h)) {
          hit = true;
          break;
        }
      }
    }
    if (hit) findings.push({ line: i + 1, rule: 'non-public context (see CONTRIBUTING)' });
  });
  return findings;
}

const CONVENTIONAL =
  /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([a-z0-9-]+\))?!?: [a-z0-9].*[^.\s]$/;

/** Subject line rule: conventional commit, one line, lowercase start, no trailing period. Acronyms are fine. */
export function checkSubject(subject) {
  const problems = [];
  if (!CONVENTIONAL.test(subject))
    problems.push('subject must look like "type(scope): lowercase text" with no trailing period');
  if (subject.length > 100) problems.push('subject longer than 100 characters');
  return problems;
}
