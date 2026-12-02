// The CommonJS build must behave exactly like the ES modules.
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const cjs = require('@robotstxt/robots.txt');

const SAMPLE = 'User-agent: *\nDisallow: /private/\nAllow: /private/ok\n\nUser-agent: GPTBot\nDisallow: /\nfoo bar\n';

test('require() exposes the full API', () => {
  for (const name of ['parse', 'validate', 'isAllowed', 'explain', 'crawlDelay', 'sitemaps', 'generate', 'aiReport', 'fetchRobots', 'check', 'siteOrigin']) {
    assert.equal(typeof cjs[name], 'function', name);
  }
  assert.ok(Array.isArray(cjs.aiBots) && cjs.aiBots.length > 100);
  assert.deepEqual(cjs.AI_PURPOSES.slice(0, 2), ['training', 'search']);
});

test('CommonJS and ES module builds give identical results', async () => {
  const esm = await import('@robotstxt/robots.txt');
  assert.deepEqual(cjs.parse(SAMPLE), esm.parse(SAMPLE));
  assert.deepEqual(cjs.validate(SAMPLE), esm.validate(SAMPLE));
  assert.deepEqual(cjs.explain(SAMPLE, 'x', '/private/ok'), esm.explain(SAMPLE, 'x', '/private/ok'));
  assert.deepEqual(cjs.aiReport(SAMPLE), esm.aiReport(SAMPLE));
  assert.equal(cjs.generate({ blockAI: ['training'] }), esm.generate({ blockAI: ['training'] }));
});
