import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { check, fetchRobots, siteOrigin } from '../src/index.js';

// One local server per scenario, picked by port: robots.txt found, missing (404), broken (503), and an HTML page.
const SCENARIOS = {
  ok: [200, 'text/plain', 'User-agent: *\nDisallow: /admin/\n\nUser-agent: GPTBot\nDisallow: /\n\nSitemap: https://example.com/sitemap.xml\n'],
  missing: [404, 'text/plain', 'not found'],
  broken: [503, 'text/plain', 'try later'],
  html: [200, 'text/html', '<!doctype html><html><body>Home</body></html>'],
};
const servers = {};
const base = {};
let lastUserAgent = '';

before(async () => {
  for (const [name, [status, type, body]] of Object.entries(SCENARIOS)) {
    const s = createServer((req, res) => {
      lastUserAgent = req.headers['user-agent'];
      if (req.url !== '/robots.txt') return res.writeHead(404).end();
      res.writeHead(status, { 'content-type': type }).end(body);
    });
    await new Promise((r) => s.listen(0, '127.0.0.1', r));
    servers[name] = s;
    base[name] = `http://127.0.0.1:${s.address().port}`;
  }
});
after(() => Object.values(servers).forEach((s) => s.close()));

test('siteOrigin', () => {
  assert.equal(siteOrigin('example.com'), 'https://example.com');
  assert.equal(siteOrigin('https://example.com/a/b?c'), 'https://example.com');
});

test('fetchRobots: found', async () => {
  const r = await fetchRobots(base.ok);
  assert.equal(r.found, true);
  assert.equal(r.access, 'rules');
  assert.equal(r.url, `${base.ok}/robots.txt`);
  assert.match(r.text, /GPTBot/);
  assert.match(lastUserAgent, /^robots-dot-txt/);
});

test('fetchRobots: 404 means crawl everything, 5xx means crawl nothing (RFC 9309)', async () => {
  const missing = await fetchRobots(base.missing);
  assert.equal(missing.found, false);
  assert.equal(missing.access, 'all');
  const broken = await fetchRobots(`${base.broken}/robots.txt`);
  assert.equal(broken.access, 'none');
  assert.match(broken.note, /503/);
});

test('fetchRobots: unreachable server means crawl nothing', async () => {
  const r = await fetchRobots('http://127.0.0.1:1', { timeout: 3000 });
  assert.equal(r.access, 'none');
  assert.equal(r.status, null);
});

test('check: validates and reports AI bots', async () => {
  const r = await check(base.ok);
  assert.equal(r.valid, true);
  assert.deepEqual(r.data.sitemaps, ['https://example.com/sitemap.xml']);
  assert.equal(r.ai.bots.find((b) => b.token === 'GPTBot').status, 'blocked');
  assert.equal(r.ai.bots.find((b) => b.token === 'ClaudeBot').status, 'allowed');
});

test('check: missing, broken and HTML files', async () => {
  const missing = await check(base.missing);
  assert.equal(missing.valid, true);
  assert.equal(missing.ai.blocked, 0);
  const broken = await check(base.broken);
  assert.equal(broken.valid, false);
  assert.equal(broken.ai.blocked, broken.ai.total);
  const html = await check(base.html);
  assert.equal(html.found, true);
  assert.equal(html.valid, false);
  assert.match(html.errors[0].message, /HTML/);
});

test('fetch can be replaced, e.g. for edge runtimes or tests', async () => {
  const fake = async (url) => new Response('User-agent: *\nDisallow: /\n', { status: 200, headers: { 'content-type': 'text/plain' } });
  const r = await check('example.org', { fetch: fake });
  assert.equal(r.url, 'https://example.org/robots.txt');
  assert.equal(r.ai.blocked, r.ai.total);
});
