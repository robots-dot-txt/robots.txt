import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiBots, aiReport, crawlDelay, explain, generate, isAllowed, parse, sitemaps, validate } from '../src/index.js';

const SAMPLE = `# Example
User-agent: *
Disallow: /private/
Allow: /private/public/
Disallow: /*.pdf$
Crawl-delay: 5

User-agent: Googlebot
User-agent: Bingbot
Disallow: /no-search/

User-agent: GPTBot
Disallow: /

Sitemap: https://example.com/sitemap.xml
`;

test('parse: groups, rules, sitemaps', () => {
  const d = parse(SAMPLE);
  assert.equal(d.groups.length, 3);
  assert.deepEqual(d.groups[1].userAgents, ['Googlebot', 'Bingbot']);
  assert.deepEqual(d.groups[0].rules[0], { type: 'disallow', path: '/private/', line: 3 });
  assert.equal(d.groups[0].crawlDelay, 5);
  assert.deepEqual(d.sitemaps, ['https://example.com/sitemap.xml']);
  assert.deepEqual(sitemaps(SAMPLE), ['https://example.com/sitemap.xml']);
});

test('parse: blank lines and comments do not end a group (RFC 9309)', () => {
  const d = parse('User-agent: a\n\n# note\nUser-agent: b\nDisallow: /x\n');
  assert.equal(d.groups.length, 1);
  assert.deepEqual(d.groups[0].userAgents, ['a', 'b']);
});

test('parse: BOM, CRLF and case-insensitive directives', () => {
  const d = parse('﻿USER-AGENT: *\r\ndisallow: /a\r\n');
  assert.equal(d.groups[0].rules[0].path, '/a');
});

test('matching: longest rule wins, Allow wins ties', () => {
  assert.equal(isAllowed(SAMPLE, 'SomeBot', '/private/x'), false);
  assert.equal(isAllowed(SAMPLE, 'SomeBot', '/private/public/x'), true);
  assert.equal(isAllowed(SAMPLE, 'SomeBot', '/about'), true);
  const tie = 'User-agent: *\nDisallow: /page\nAllow: /page\n';
  assert.equal(isAllowed(tie, 'x', '/page'), true);
});

test('matching: * and $ wildcards', () => {
  assert.equal(isAllowed(SAMPLE, 'x', '/files/a.pdf'), false);
  assert.equal(isAllowed(SAMPLE, 'x', '/files/a.pdf?download=1'), true);
  const r = 'User-agent: *\nDisallow: /*/edit\nAllow: /$\nDisallow: /\n';
  assert.equal(isAllowed(r, 'x', '/'), true);
  assert.equal(isAllowed(r, 'x', '/docs/edit'), false);
  assert.equal(isAllowed(r, 'x', '/anything'), false);
});

test('matching: the most specific group applies, not "*"', () => {
  assert.equal(isAllowed(SAMPLE, 'Googlebot', '/private/x'), true);
  assert.equal(isAllowed(SAMPLE, 'googlebot', '/no-search/'), false);
  assert.equal(isAllowed(SAMPLE, 'Bingbot', '/no-search/'), false);
  assert.equal(isAllowed(SAMPLE, 'GPTBot', '/'), false);
  // A full user-agent string finds the named group.
  assert.equal(isAllowed(SAMPLE, 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)', '/'), false);
  // "Googlebot-Image" is a different crawler from "Googlebot".
  assert.equal(explain(SAMPLE, 'Googlebot-Image', '/').userAgent, '*');
});

test('matching: groups for the same crawler are combined', () => {
  const r = 'User-agent: a\nDisallow: /x\n\nUser-agent: b\nDisallow: /y\n\nUser-agent: a\nDisallow: /z\n';
  assert.equal(isAllowed(r, 'a', '/x'), false);
  assert.equal(isAllowed(r, 'a', '/z'), false);
  assert.equal(isAllowed(r, 'a', '/y'), true);
});

test('matching: empty Disallow, no matching group, /robots.txt', () => {
  assert.equal(isAllowed('User-agent: *\nDisallow:\n', 'x', '/anything'), true);
  assert.equal(isAllowed('User-agent: a\nDisallow: /\n', 'b', '/'), true);
  assert.equal(isAllowed('User-agent: *\nDisallow: /\n', 'x', '/robots.txt'), true);
  assert.equal(isAllowed('', 'x', '/'), true);
});

test('matching: full URLs, query strings and percent-encoding', () => {
  const r = 'User-agent: *\nDisallow: /café\nDisallow: /search?q=\n';
  assert.equal(isAllowed(r, 'x', 'https://example.com/caf%C3%A9/menu'), false);
  assert.equal(isAllowed(r, 'x', '/café'), false);
  assert.equal(isAllowed(r, 'x', '/search?q=robots'), false);
  assert.equal(isAllowed(r, 'x', '/search'), true);
  assert.equal(isAllowed(r, 'x', 'private'), true);
});

test('explain: names the deciding rule', () => {
  const e = explain(SAMPLE, 'SomeBot', '/private/x');
  assert.equal(e.allowed, false);
  assert.deepEqual(e.rule, { type: 'disallow', path: '/private/', line: 3 });
  assert.match(e.reason, /line 3/);
});

test('crawlDelay', () => {
  assert.equal(crawlDelay(SAMPLE, 'SomeBot'), 5);
  assert.equal(crawlDelay(SAMPLE, 'Googlebot'), null);
});

test('validate: a good file is valid with no warnings', () => {
  const r = validate(SAMPLE);
  assert.equal(r.valid, true);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
});

test('validate: errors with line numbers', () => {
  const r = validate('Disallow: /early\nUser-agent: *\nDisallow: https://example.com/x\nCrawl-delay: soon\nSitemap: /sitemap.xml\nthis is not a directive\n');
  assert.equal(r.valid, false);
  assert.deepEqual(r.errors.map((e) => e.line), [1, 3, 4, 5, 6]);
});

test('validate: HTML served as robots.txt', () => {
  const r = validate('<!DOCTYPE html><html><body>Home</body></html>');
  assert.equal(r.valid, false);
  assert.match(r.errors[0].message, /HTML/);
});

test('validate: warnings for risky lines', () => {
  const r = validate('User-agent: *\nDissallow: /a\nDisallow private/\nNoindex: /b\nFoo: bar\nUser-agent: Googlebot/2.1\nUser-agent: Google*\nDisallow: /x\nUser-agent: *\nDisallow: /y\nHost: example.com\n');
  assert.equal(r.valid, true);
  const text = r.warnings.map((w) => `${w.line} ${w.message}`).join('\n');
  assert.match(text, /^2 .*misspelled/m);
  assert.match(text, /^3 .*Missing ":"/m);
  assert.match(text, /^3 .*start with "\/"/m);
  assert.match(text, /^4 .*2019/m);
  assert.match(text, /^5 .*Unknown directive "Foo"/m);
  assert.match(text, /^6 .*only the crawler's name.*Googlebot/m);
  assert.match(text, /^7 .*Wildcards/m);
  assert.match(text, /^9 .*2 separate groups/m);
  assert.match(text, /^11 .*Yandex/m);
  // The misspelled line still works, like it does for Google.
  assert.equal(isAllowed('User-agent: *\nDissallow: /a\n', 'x', '/a'), false);
});

test('validate: blocking the whole site and empty files are warnings', () => {
  assert.match(validate('User-agent: *\nDisallow: /\n').warnings[0].message, /whole site/);
  assert.match(validate('').warnings[0].message, /empty/);
  assert.match(validate('User-agent: lonely\n').warnings[0].message, /no Allow or Disallow/);
});

test('validate: real-world google.com-style file', () => {
  const r = validate('User-agent: *\nDisallow: /search\nAllow: /search/about\nAllow: /search/static\nDisallow: /sdch\nAllow: /maps/$\n\nUser-agent: AdsBot-Google\nDisallow: /maps/api/js/\n\nSitemap: https://www.google.com/sitemap.xml\n');
  assert.equal(r.valid, true);
  assert.equal(r.warnings.length, 0);
});

test('generate: default allows everything and validates', () => {
  const text = generate();
  assert.equal(text, 'User-agent: *\nAllow: /\n');
  assert.equal(validate(text).valid, true);
});

test('generate: rules, sitemaps and comments', () => {
  const text = generate({
    comment: 'Hello',
    rules: [{ userAgent: '*', disallow: ['/admin/', '/tmp/'], allow: '/admin/public/' }, { userAgent: ['Googlebot', 'Bingbot'], crawlDelay: 2 }],
    sitemaps: 'https://example.com/sitemap.xml',
  });
  assert.equal(
    text,
    '# Hello\n\nUser-agent: *\nAllow: /admin/public/\nDisallow: /admin/\nDisallow: /tmp/\n\nUser-agent: Googlebot\nUser-agent: Bingbot\nDisallow:\nCrawl-delay: 2\n\nSitemap: https://example.com/sitemap.xml\n',
  );
  const r = validate(text);
  assert.equal(r.valid, true);
  assert.deepEqual(r.warnings, []);
});

test('generate: block AI bots by purpose, with exceptions', () => {
  const text = generate({ blockAI: ['training'], allowAI: ['GPTBot'] });
  const training = aiBots.filter((b) => b.purpose === 'training');
  assert.ok(training.length > 20);
  assert.equal(isAllowed(text, 'ClaudeBot', '/'), false);
  assert.equal(isAllowed(text, 'CCBot', '/'), true); // data-provider, not training
  assert.equal(isAllowed(text, 'GPTBot', '/'), true);
  assert.equal(isAllowed(text, 'Googlebot', '/'), true);
  const report = aiReport(text);
  assert.equal(report.byPurpose.training.blocked, training.length - 1);
  assert.equal(report.byPurpose.search.blocked, 0);
  assert.equal(validate(text).valid, true);
});

test('generate: blockAI true blocks every AI bot, own rules win', () => {
  const text = generate({ rules: [{ userAgent: '*', allow: '/' }, { userAgent: 'ClaudeBot', disallow: '/private/' }], blockAI: true });
  const report = aiReport(text);
  assert.equal(report.blocked, aiBots.length - 1);
  assert.equal(isAllowed(text, 'ClaudeBot', '/blog/'), true);
  assert.throws(() => generate({ blockAI: 'nonsense' }), /Unknown AI bot purpose/);
});

test('aiReport: blocked, partial and allowed', () => {
  const r = aiReport('User-agent: GPTBot\nDisallow: /\n\nUser-agent: ClaudeBot\nDisallow: /private/\n\nUser-agent: *\nDisallow: /admin/\n');
  const by = Object.fromEntries(r.bots.map((b) => [b.token, b]));
  assert.equal(by.GPTBot.status, 'blocked');
  assert.equal(by.GPTBot.line, 2);
  assert.equal(by.ClaudeBot.status, 'partial');
  assert.equal(by.CCBot.status, 'allowed');
  assert.equal(by.CCBot.named, false);
  assert.equal(r.blocked + r.partial + r.allowed, r.total);
});

test('aiBots: data from AI Bots DB', () => {
  assert.ok(aiBots.length > 100);
  for (const b of aiBots) {
    assert.ok(b.token && b.name && b.operator);
    assert.ok(['training', 'search', 'user-fetch', 'agent', 'data-provider', 'unknown'].includes(b.purpose), b.purpose);
  }
  assert.ok(aiBots.some((b) => b.token === 'GPTBot'));
});
