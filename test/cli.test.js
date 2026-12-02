import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../src/cli.js', import.meta.url));
const run = (...args) =>
  new Promise((resolve) => {
    execFile(process.execPath, [CLI, ...args], (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr }));
  });

const GOOD = 'User-agent: *\nDisallow: /admin/\n\nUser-agent: GPTBot\nDisallow: /\n\nSitemap: https://example.com/sitemap.xml\n';
let dir;
let server;
let site;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'robots-dot-txt-cli-'));
  await writeFile(join(dir, 'good.txt'), GOOD);
  await writeFile(join(dir, 'bad.txt'), 'Disallow: /early\nUser-agent: *\nCrawl-delay: soon\n');
  server = createServer((req, res) => {
    if (req.url === '/robots.txt') res.writeHead(200, { 'content-type': 'text/plain' }).end(GOOD);
    else res.writeHead(404).end();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  site = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await rm(dir, { recursive: true, force: true });
});

test('--help prints usage', async () => {
  const r = await run('--help');
  assert.equal(r.code, 0);
  assert.match(r.stdout, /robots-dot-txt check <site>/);
});

test('validate: good file exits 0', async () => {
  const r = await run('validate', join(dir, 'good.txt'));
  assert.equal(r.code, 0);
  assert.match(r.stdout, /✔ Valid robots.txt: 2 groups, 2 rules, 1 sitemap/);
});

test('validate: bad file exits 1 with line numbers', async () => {
  const r = await run('validate', join(dir, 'bad.txt'));
  assert.equal(r.code, 1);
  assert.match(r.stdout, /✖ Invalid robots.txt: 2 errors/);
  assert.match(r.stdout, /line 1:/);
  assert.match(r.stdout, /line 3:/);
});

test('test: allowed and blocked paths', async () => {
  const ok = await run('test', join(dir, 'good.txt'), 'Googlebot', '/blog/');
  assert.equal(ok.code, 0);
  assert.match(ok.stdout, /✔ allowed {2}\/blog\//);
  const blocked = await run('test', join(dir, 'good.txt'), 'GPTBot', '/blog/', '/');
  assert.equal(blocked.code, 1);
  assert.match(blocked.stdout, /✖ blocked {2}\/blog\/\n.*line 5/);
});

test('check: a site', async () => {
  const r = await run('check', site);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /HTTP 200/);
  assert.match(r.stdout, /AI bots: 1 of \d+ blocked/);
});

test('ai: lists blocked bots, and --json', async () => {
  const r = await run('ai', join(dir, 'good.txt'));
  assert.match(r.stdout, /✖ Blocked \(1\)\n\s+GPTBot/);
  const j = JSON.parse((await run('ai', site, '--json')).stdout);
  assert.equal(j.blocked, 1);
});

test('parse: prints JSON', async () => {
  const r = await run('parse', join(dir, 'good.txt'));
  assert.deepEqual(JSON.parse(r.stdout).sitemaps, ['https://example.com/sitemap.xml']);
});

test('generate: block AI training bots and write a file', async () => {
  const out = join(dir, 'robots.txt');
  const r = await run('generate', '--block-ai', 'training', '--allow-ai', 'GPTBot', '--disallow', '/admin/', '--sitemap', 'https://example.com/sitemap.xml', '-o', out);
  assert.equal(r.code, 0);
  const text = await readFile(out, 'utf8');
  assert.match(text, /^User-agent: \*\nDisallow: \/admin\//);
  assert.match(text, /User-agent: ClaudeBot/);
  assert.doesNotMatch(text, /User-agent: GPTBot/);
  assert.match(text, /Sitemap: https:\/\/example.com\/sitemap.xml\n$/);
  const all = await run('generate', '--block-ai');
  assert.match(all.stdout, /AI bots \(all purposes\)/);
});

test('unknown command and missing file exit 2', async () => {
  assert.equal((await run('nope', 'x')).code, 2);
  const r = await run('validate', join(dir, 'missing.txt'));
  assert.equal(r.code, 2);
  assert.match(r.stderr, /File not found/);
});
