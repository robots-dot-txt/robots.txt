// Builds the ready-to-download robots.txt files in robots/ with generate().
// Usage: node scripts/build-files.mjs [--check]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate, validate } from '../src/index.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const HEADER = (what) =>
  `robots.txt: ${what}\nFrom robots-dot-txt (https://github.com/robots-dot-txt/robots.txt), AI bots from AI Bots DB (https://aibotsdb.com).\nUpdated weekly. Add your own rules and a "Sitemap:" line, then save it as /robots.txt on your site.`;

const FILES = {
  'block-ai.txt': generate({ comment: HEADER('block every AI bot, keep search engines'), blockAI: true }),
  'block-ai-training.txt': generate({ comment: HEADER('block AI training bots, keep AI search, AI assistants and search engines'), blockAI: ['training'] }),
  'block-ai-training-and-data.txt': generate({
    comment: HEADER('block AI training bots and AI data collectors, keep AI search, AI assistants and search engines'),
    blockAI: ['training', 'data-provider'],
  }),
  'block-all.txt': generate({ comment: HEADER('block every crawler, for staging and private sites'), rules: [{ userAgent: '*', disallow: '/' }] }),
};

mkdirSync(join(ROOT, 'robots'), { recursive: true });
const stale = [];
for (const [name, text] of Object.entries(FILES)) {
  if (!validate(text).valid) throw new Error(`robots/${name} is not valid`);
  const path = join(ROOT, 'robots', name);
  if (existsSync(path) && readFileSync(path, 'utf8') === text) continue;
  stale.push(`robots/${name}`);
  if (!check) writeFileSync(path, text);
}
if (check && stale.length) {
  console.error(`✖ robots/ files are out of date. Run "npm run build".\n${stale.map((s) => `  - ${s}`).join('\n')}`);
  process.exit(1);
}
console.log(check ? '✔ robots/ files are up to date' : `✔ Built robots/ (${stale.length} file(s) changed)`);
