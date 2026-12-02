// Generated from src/web.js by scripts/build-cjs.mjs. Do not edit.
'use strict';
// Fetch and check a website's robots.txt. Uses the global fetch(), so it works in Node.js 18+, Deno, Bun and edge runtimes.
const { aiReport, validate } = require('./core.cjs');

const UA = 'robots-dot-txt (+https://github.com/robots-dot-txt/robots.txt)';

/** Normalize "example.com" or "https://example.com/x" to "https://example.com". */
function siteOrigin(input) {
  const s = String(input).trim();
  return new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`).origin;
}

/**
 * Fetch a site's robots.txt and say what crawlers may do, following RFC 9309:
 * 2xx: use the file. 4xx: no rules, crawl everything. 5xx or no answer: crawl nothing.
 * @returns {Promise<{ url: string, status: number | null, found: boolean, text: string, access: 'rules' | 'all' | 'none', note: string }>}
 */
async function fetchRobots(site, { timeout = 15000, fetch: fetchImpl = globalThis.fetch } = {}) {
  const url = /\/robots\.txt$/i.test(String(site)) && /^https?:\/\//i.test(String(site)) ? String(site) : `${siteOrigin(site)}/robots.txt`;
  let res;
  try {
    res = await fetchImpl(url, { headers: { 'user-agent': UA, accept: 'text/plain,*/*;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(timeout) });
  } catch (e) {
    return { url, status: null, found: false, text: '', access: 'none', note: `Could not connect (${e.cause?.code ?? e.name ?? 'network error'}). Crawlers treat an unreachable robots.txt as "crawl nothing".` };
  }
  const finalUrl = res.url || url;
  if (res.status >= 500) {
    return { url: finalUrl, status: res.status, found: false, text: '', access: 'none', note: `The server answered HTTP ${res.status}. Crawlers treat a server error as "crawl nothing" until it is fixed.` };
  }
  if (!res.ok) {
    return { url: finalUrl, status: res.status, found: false, text: '', access: 'all', note: `No robots.txt (HTTP ${res.status}), so crawlers may visit every page.` };
  }
  const text = await res.text();
  return { url: finalUrl, status: res.status, found: true, text, access: 'rules', note: '' };
}

/**
 * Fetch, validate and summarize a site's robots.txt, including which AI bots it blocks.
 * @returns {Promise<{ site: string, url: string, status: number | null, found: boolean, access: 'rules' | 'all' | 'none', note: string,
 *   valid: boolean, errors: { line: number, message: string }[], warnings: { line: number, message: string }[],
 *   data: ReturnType<typeof import('./core.js').parse>, ai: ReturnType<typeof aiReport> }>}
 */
async function check(site, options = {}) {
  const r = await fetchRobots(site, options);
  const result = r.found ? validate(r.text) : { valid: r.access === 'all', errors: [], warnings: [], data: { groups: [], sitemaps: [], host: null, other: [] } };
  const blockAll = r.access === 'none' ? 'User-agent: *\nDisallow: /\n' : '';
  return {
    site: siteOrigin(site),
    url: r.url,
    status: r.status,
    found: r.found,
    access: r.access,
    note: r.note,
    valid: result.valid,
    errors: result.errors,
    warnings: result.warnings,
    data: result.data,
    ai: aiReport(r.found ? result.data : blockAll),
  };
}

Object.assign(module.exports, { siteOrigin, fetchRobots, check });
