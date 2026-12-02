#!/usr/bin/env node
import { readFile, writeFile, stat } from 'node:fs/promises';
import { AI_PURPOSES, aiReport, check, explain, fetchRobots, generate, parse, validate } from './index.js';

const HELP = `robots-dot-txt: check, test and generate robots.txt files

Usage:
  robots-dot-txt check <site>                         Fetch, validate and summarize a site's robots.txt
  robots-dot-txt validate <file | URL | site>         Find mistakes, with line numbers
  robots-dot-txt test <file | URL | site> <bot> <path...>   May this bot crawl these pages?
  robots-dot-txt ai <file | URL | site>               Which AI bots are blocked?
  robots-dot-txt parse <file | URL | site>            Print the rules as JSON
  robots-dot-txt generate [options]                   Write a robots.txt

Generate options:
  --block-ai [purposes]   Block AI bots: all of them, or only some purposes
                          (${AI_PURPOSES.join(', ')})
  --allow-ai <names>      Leave these AI bots allowed, e.g. ChatGPT-User,OAI-SearchBot
  --disallow <path>       Block a path for every crawler (repeatable)
  --allow <path>          Allow a path for every crawler (repeatable)
  --sitemap <url>         Add a Sitemap line (repeatable)
  -o, --out <file>        Write to a file instead of the terminal

Examples:
  npx @robotstxt/robots.txt check example.com
  npx @robotstxt/robots.txt test example.com GPTBot /blog/ /private/
  npx @robotstxt/robots.txt generate --block-ai training --sitemap https://example.com/sitemap.xml -o robots.txt
`;

function parseArgs(argv) {
  const opts = { _: [], disallow: [], allow: [], sitemap: [], allowAI: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '-o' || a === '--out') opts.out = next();
    else if (a === '--block-ai') opts.blockAI = argv[i + 1] && !argv[i + 1].startsWith('-') ? next() : true;
    else if (a === '--allow-ai') opts.allowAI.push(...next().split(',').map((s) => s.trim()).filter(Boolean));
    else if (a === '--disallow') opts.disallow.push(next());
    else if (a === '--allow') opts.allow.push(next());
    else if (a === '--sitemap') opts.sitemap.push(next());
    else if (a === '--json') opts.json = true;
    else if (a === '-h' || a === '--help') opts.help = true;
    else opts._.push(a);
  }
  return opts;
}

const isUrl = (s) => /^https?:\/\//i.test(s);
const exists = async (p) => stat(p).then((s) => s.isFile(), () => false);
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A file, a robots.txt URL, or a site (example.com). Returns the text and where it came from. */
async function readSource(input) {
  if (await exists(input)) return { text: await readFile(input, 'utf8'), from: input };
  if (!isUrl(input) && !/^[\w.-]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(input)) throw new Error(`File not found: ${input}`);
  const r = await fetchRobots(input);
  if (!r.found) {
    if (r.access === 'all') return { text: '', from: r.url, note: r.note };
    throw new Error(`${r.url}: ${r.note}`);
  }
  return { text: r.text, from: r.url };
}

function printIssues({ errors, warnings }, limit = Infinity) {
  const all = [...errors.map((e) => ({ ...e, icon: '✖' })), ...warnings.map((w) => ({ ...w, icon: '⚠' }))];
  for (const x of all.slice(0, limit)) console.log(`  ${x.icon} line ${x.line}: ${x.message}`);
  if (all.length > limit) console.log(`  … and ${all.length - limit} more (run "validate" for the full list)`);
}

function summary(data) {
  const rules = data.groups.reduce((n, g) => n + g.rules.length, 0);
  return `${count(data.groups.length, 'group')}, ${count(rules, 'rule')}, ${count(data.sitemaps.length, 'sitemap')}`;
}

function printAI(ai) {
  console.log(`  AI bots: ${ai.blocked} of ${ai.total} blocked${ai.partial ? ` · ${ai.partial} partly` : ''} · ${ai.allowed} allowed`);
  const parts = AI_PURPOSES.filter((p) => ai.byPurpose[p]).map((p) => `${p} ${ai.byPurpose[p].blocked}/${ai.byPurpose[p].total}`);
  console.log(`    blocked by purpose: ${parts.join(' · ')}`);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const opts = parseArgs(rest);
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h' || opts.help) {
    process.stdout.write(HELP);
    return 0;
  }

  if (cmd === 'generate') {
    const rules = opts.allow.length || opts.disallow.length ? [{ userAgent: '*', allow: opts.allow, disallow: opts.disallow }] : [];
    const text = generate({ rules, blockAI: opts.blockAI, allowAI: opts.allowAI, sitemaps: opts.sitemap });
    if (opts.out) {
      await writeFile(opts.out, text);
      console.error(`✔ Wrote ${opts.out}`);
      if (opts.blockAI) {
        const ai = aiReport(text);
        const label = opts.blockAI === true ? 'all purposes' : opts.blockAI;
        console.error(`  ${count(ai.blocked, 'AI bot')} blocked (${label}); search engines and visitors are not affected`);
      }
    } else process.stdout.write(text);
    return 0;
  }

  const target = opts._[0];
  if (!target) throw new Error(`"${cmd}" needs a file, URL or site. Run "robots-dot-txt --help".`);

  if (cmd === 'check') {
    const r = await check(target);
    console.log(`${r.url}${r.status ? `  (HTTP ${r.status})` : ''}`);
    if (!r.found) console.log(`  ${r.access === 'all' ? '–' : '✖'} ${r.note}`);
    else {
      const issues = r.errors.length + r.warnings.length;
      console.log(`  ${r.valid ? '✔' : '✖'} ${r.valid ? 'Valid robots.txt' : `${count(r.errors.length, 'error')}`}: ${summary(r.data)}${r.valid && issues ? ` (${count(r.warnings.length, 'warning')})` : ''}`);
      printIssues(r, 8);
    }
    printAI(r.ai);
    return r.access !== 'none' && r.valid ? 0 : 1;
  }

  const src = await readSource(target);
  if (src.note) console.error(`– ${src.note}`);

  if (cmd === 'validate') {
    const result = validate(src.text);
    if (result.valid) console.log(`✔ Valid robots.txt: ${summary(result.data)}${result.warnings.length ? ` (${count(result.warnings.length, 'warning')})` : ''}`);
    else console.log(`✖ Invalid robots.txt: ${count(result.errors.length, 'error')}`);
    printIssues(result);
    return result.valid ? 0 : 1;
  }

  if (cmd === 'parse') {
    process.stdout.write(JSON.stringify(parse(src.text), null, 2) + '\n');
    return 0;
  }

  if (cmd === 'test') {
    const [, bot, ...paths] = opts._;
    if (!bot) throw new Error('Usage: robots-dot-txt test <file | URL | site> <bot> <path...>');
    let blocked = 0;
    for (const p of paths.length ? paths : ['/']) {
      const e = explain(src.text, bot, p);
      if (!e.allowed) blocked++;
      console.log(`${e.allowed ? '✔ allowed' : '✖ blocked'}  ${p}`);
      console.log(`    ${e.reason}`);
    }
    return blocked ? 1 : 0;
  }

  if (cmd === 'ai') {
    const ai = aiReport(src.text);
    if (opts.json) {
      process.stdout.write(JSON.stringify(ai, null, 2) + '\n');
      return 0;
    }
    console.log(src.from);
    printAI(ai);
    const icon = { blocked: '✖', partial: '◐', allowed: '✔' };
    for (const status of ['blocked', 'partial', 'allowed']) {
      const list = ai.bots.filter((b) => b.status === status);
      if (!list.length) continue;
      console.log(`\n${icon[status]} ${status[0].toUpperCase() + status.slice(1)} (${list.length})`);
      for (const b of list) console.log(`    ${b.token.padEnd(28)} ${b.operator.padEnd(22)} ${b.purpose}`);
    }
    return 0;
  }

  throw new Error(`Unknown command "${cmd}". Run "robots-dot-txt --help".`);
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(`✖ ${e.message}`);
    process.exit(2);
  },
);
