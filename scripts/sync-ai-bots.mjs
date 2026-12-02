// Refreshes src/ai-bots.js from AI Bots DB (https://aibotsdb.com), the open database of AI crawlers.
// Usage: node scripts/sync-ai-bots.mjs [--from path/to/bots.json] [--check]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src', 'ai-bots.js');
const SOURCE = 'https://raw.githubusercontent.com/ai-bots-db/ai-bots-db/main/dist/bots.json';

const args = process.argv.slice(2);
const from = args.includes('--from') ? args[args.indexOf('--from') + 1] : null;
const check = args.includes('--check');

const raw = from ? JSON.parse(readFileSync(from, 'utf8')) : await (await fetch(SOURCE)).json();
const list = Array.isArray(raw) ? raw : raw.bots;
if (!Array.isArray(list) || list.length < 50) throw new Error('AI Bots DB data looks wrong; refusing to update.');

const seen = new Set();
const bots = list
  .filter((b) => b.status !== 'deprecated' && b.robotsTxt?.token)
  .map((b) => ({ token: b.robotsTxt.token, name: b.name, operator: b.operator?.name ?? 'Unknown', purpose: b.purpose ?? 'unknown' }))
  .filter((b) => !seen.has(b.token.toLowerCase()) && seen.add(b.token.toLowerCase()))
  .sort((a, b) => a.token.localeCompare(b.token, 'en', { sensitivity: 'base' }));

const code = `// Generated from AI Bots DB (https://aibotsdb.com) by scripts/sync-ai-bots.mjs. Do not edit.
// purpose: training | search | user-fetch | agent | data-provider | unknown

export const aiBots = [
${bots.map((b) => `  ${JSON.stringify(b)},`).join('\n')}
];
`;

const current = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
if (current === code) console.log(`✔ AI bot list is up to date (${bots.length} bots)`);
else if (check) {
  console.error('✖ AI bot list is out of date. Run "npm run sync".');
  process.exit(1);
} else {
  writeFileSync(OUT, code);
  console.log(`✔ Updated src/ai-bots.js (${bots.length} bots)`);
}
