// Generated from src/core.js by scripts/build-cjs.mjs. Do not edit.
'use strict';
// Parse, validate, generate and test robots.txt files, following RFC 9309 (the Robots Exclusion Protocol)
// and the way Google reads robots.txt. No I/O here, so this runs in Node.js, Deno, Bun, browsers and edge runtimes.
const { aiBots } = require('./ai-bots.cjs');

/** Google stops reading a robots.txt after this many bytes (RFC 9309 requires crawlers to read at least this much). */
const MAX_SIZE = 500 * 1024;

const KNOWN = new Set(['user-agent', 'allow', 'disallow', 'sitemap', 'crawl-delay', 'host', 'clean-param', 'noindex', 'nofollow', 'request-rate', 'visit-time', 'content-signal']);
// Misspellings, keyed without spaces, dashes or underscores. Google accepts several of these; other crawlers may not.
const TYPOS = {
  useragent: 'user-agent', useragents: 'user-agent', useragnet: 'user-agent',
  disalow: 'disallow', dissallow: 'disallow', dissalow: 'disallow', disallaw: 'disallow', diasllow: 'disallow', disallowed: 'disallow', dissallowed: 'disallow',
  alow: 'allow', allowed: 'allow',
  sitemap: 'sitemap', sitemaps: 'sitemap', sitmap: 'sitemap',
  crawldelay: 'crawl-delay', cleanparam: 'clean-param',
};
const PROPER = { 'user-agent': 'User-agent', allow: 'Allow', disallow: 'Disallow', sitemap: 'Sitemap', 'crawl-delay': 'Crawl-delay', 'clean-param': 'Clean-param' };

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function readDirective(content) {
  let m = /^([^:]*?)\s*:\s*(.*)$/.exec(content);
  let colon = true;
  if (!m) {
    m = /^(\S+)\s+(.*)$/.exec(content);
    colon = false;
  }
  if (!m || !m[1]) return null;
  const key = m[1].trim();
  const lower = key.toLowerCase();
  if (KNOWN.has(lower)) return { key, directive: lower, value: m[2].trim(), colon, typo: false };
  const fixed = TYPOS[lower.replace(/[\s_-]+/g, '')];
  if (fixed) return { key, directive: fixed, value: m[2].trim(), colon, typo: true };
  return colon ? { key, directive: null, value: m[2].trim(), colon, typo: false } : null;
}

/** Read a robots.txt file line by line into groups, plus every problem found on the way. */
function scan(input) {
  const text = String(input ?? '').replace(/^﻿/, '');
  const groups = [];
  const sitemaps = [];
  const other = [];
  const errors = [];
  const warnings = [];
  let host = null;
  let current = null;
  let collectingAgents = false;

  text.split(/\r\n|\r|\n/).forEach((raw, i) => {
    const line = i + 1;
    const content = raw.replace(/#.*$/, '').trim();
    if (!content) return; // Blank lines and comments don't end a group (RFC 9309, and Google).
    const d = readDirective(content);
    if (!d) {
      errors.push({ line, message: `Can't read "${content.slice(0, 60)}". Every line must look like "Disallow: /path".` });
      return;
    }
    if (d.typo) warnings.push({ line, message: `"${d.key}" is misspelled. Write "${PROPER[d.directive] ?? d.directive}"; some crawlers ignore misspelled lines.` });
    else if (!d.colon) warnings.push({ line, message: `Missing ":" after "${d.key}". Write "${d.key}: ${d.value}".` });

    switch (d.directive) {
      case 'user-agent': {
        if (!d.value) {
          warnings.push({ line, message: 'Empty User-agent line; crawlers ignore it.' });
          return;
        }
        if (!current || !collectingAgents) {
          current = { userAgents: [], rules: [], line };
          groups.push(current);
        }
        current.userAgents.push(d.value);
        collectingAgents = true;
        if (d.value !== '*' && d.value.includes('*')) warnings.push({ line, message: `Wildcards don't work in User-agent. Only "*" on its own matches every crawler; "${d.value}" is matched literally.` });
        else if (/[/(]/.test(d.value)) {
          const token = /^[\w.-]+/.exec(d.value)?.[0];
          warnings.push({ line, message: `Use only the crawler's name in User-agent${token ? `, for example "User-agent: ${token}"` : ''}, not a full user-agent string or version.` });
        }
        return;
      }
      case 'allow':
      case 'disallow': {
        if (!current) {
          errors.push({ line, message: `"${PROPER[d.directive]}" comes before any User-agent line, so crawlers ignore it. Add "User-agent: *" above it.` });
          return;
        }
        collectingAgents = false;
        current.rules.push({ type: d.directive, path: d.value, line });
        if (/^[a-z][a-z0-9+.-]*:\/\//i.test(d.value)) errors.push({ line, message: `Use a path like "/private/", not a full URL. Crawlers ignore "${d.value}".` });
        else if (d.value && !d.value.startsWith('/') && !d.value.startsWith('*')) warnings.push({ line, message: `Paths should start with "/" (for example "/${d.value}"). Some crawlers ignore "${d.value}".` });
        return;
      }
      case 'crawl-delay': {
        if (!current) {
          errors.push({ line, message: '"Crawl-delay" comes before any User-agent line, so crawlers ignore it.' });
          return;
        }
        collectingAgents = false;
        const n = Number(d.value);
        if (!d.value || !Number.isFinite(n) || n < 0) errors.push({ line, message: `Crawl-delay must be a number of seconds, like "Crawl-delay: 10". Got "${d.value}".` });
        else current.crawlDelay = n;
        return;
      }
      case 'sitemap': {
        if (!/^https?:\/\/[^\s/]+/i.test(d.value)) errors.push({ line, message: `Sitemap must be a full URL, like "Sitemap: https://example.com/sitemap.xml". Got "${d.value}".` });
        else sitemaps.push(d.value);
        return;
      }
      case 'host':
        host = d.value;
        warnings.push({ line, message: '"Host" was only used by Yandex, which no longer reads it. Use a redirect to your main domain instead.' });
        return;
      case 'noindex':
      case 'nofollow':
        if (current) collectingAgents = false;
        other.push({ key: d.key, value: d.value, line });
        warnings.push({ line, message: `Google stopped supporting "${d.key}" in robots.txt in 2019. Use a <meta name="robots"> tag or the X-Robots-Tag header instead.` });
        return;
      case null:
        if (current) collectingAgents = false;
        other.push({ key: d.key, value: d.value, line });
        warnings.push({ line, message: `Unknown directive "${d.key}"; most crawlers ignore it.` });
        return;
      default:
        if (current) collectingAgents = false;
        other.push({ key: d.key, value: d.value, line });
    }
  });

  return { text, groups, sitemaps, host, other, errors, warnings };
}

/**
 * Parse a robots.txt file.
 * @returns {{ groups: { userAgents: string[], rules: { type: 'allow'|'disallow', path: string, line: number }[], crawlDelay?: number, line: number }[],
 *   sitemaps: string[], host: string | null, other: { key: string, value: string, line: number }[] }}
 */
function parse(text) {
  const { groups, sitemaps, host, other } = scan(text);
  return { groups, sitemaps, host, other };
}

/** Check a robots.txt file. Errors are lines crawlers will ignore or misread; warnings are risky but working lines. */
function validate(text) {
  const s = scan(text);
  const { errors, warnings, groups } = s;

  if (/^\s*<(!doctype|html|head|body|\?xml)/i.test(s.text)) {
    return {
      valid: false,
      errors: [{ line: 1, message: 'This is an HTML or XML page, not a robots.txt. The server probably sends its home page for /robots.txt; serve a plain-text file instead.' }],
      warnings: [],
      data: parse(''),
    };
  }
  if (!s.text.trim()) warnings.push({ line: 1, message: 'The file is empty, so every crawler may visit every page.' });
  const bytes = new TextEncoder().encode(s.text).length;
  if (bytes > MAX_SIZE) warnings.push({ line: 1, message: `The file is ${Math.round(bytes / 1024)} KiB. Google ignores everything after the first 500 KiB.` });

  const seen = new Map();
  for (const g of groups) {
    for (const key of new Set(g.userAgents.map((ua) => ua.toLowerCase()))) {
      if (!seen.has(key)) seen.set(key, []);
      seen.get(key).push(g.line);
    }
    if (!g.rules.length && g.crawlDelay === undefined) {
      warnings.push({ line: g.line, message: `"User-agent: ${g.userAgents.join(', ')}" has no Allow or Disallow lines below it, so ${g.userAgents.length > 1 ? 'they' : 'it'} may crawl everything.` });
    }
    if (g.userAgents.includes('*') && g.rules.some((r) => r.type === 'disallow' && r.path === '/') && !g.rules.some((r) => r.type === 'allow' && r.path)) {
      const r = g.rules.find((x) => x.type === 'disallow' && x.path === '/');
      warnings.push({ line: r.line, message: '"Disallow: /" for every crawler blocks your whole site, including from Google and Bing. Fine for a staging site; make sure this is intended.' });
    }
  }
  for (const [ua, lines] of seen) {
    if (lines.length > 1) warnings.push({ line: lines[1], message: `"${ua === '*' ? '*' : ua}" has ${lines.length} separate groups (lines ${lines.join(', ')}). Crawlers combine them, but one group is easier to read.` });
  }

  errors.sort((a, b) => a.line - b.line);
  warnings.sort((a, b) => a.line - b.line);
  return { valid: errors.length === 0, errors, warnings, data: { groups, sitemaps: s.sitemaps, host: s.host, other: s.other } };
}

// ---------- Matching (RFC 9309 section 2.2) ----------

const toData = (robots) => (typeof robots === 'string' || robots == null ? parse(robots ?? '') : robots);
const escapeRe = (s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');

/** Percent-encode non-ASCII characters and normalize escapes, so "/café" and "/caf%C3%A9" match. */
function normalizePath(path) {
  let out = '';
  for (const ch of path) {
    const c = ch.codePointAt(0);
    out += c > 0x7e || c <= 0x20 ? encodeURIComponent(ch) : ch;
  }
  return out.replace(/%([0-9a-f]{2})/gi, (_, h) => {
    const ch = String.fromCharCode(parseInt(h, 16));
    return /[A-Za-z0-9\-._~]/.test(ch) ? ch : `%${h.toUpperCase()}`;
  });
}

const compiled = new Map();
function matches(pattern, path) {
  let re = compiled.get(pattern);
  if (!re) {
    const anchored = pattern.endsWith('$');
    const body = anchored ? pattern.slice(0, -1) : pattern;
    re = new RegExp(`^${body.split('*').map(escapeRe).join('.*')}${anchored ? '$' : ''}`);
    if (compiled.size > 5000) compiled.clear();
    compiled.set(pattern, re);
  }
  return re.test(path);
}

function pathOf(url) {
  const s = String(url ?? '/').trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    const u = new URL(s);
    return (u.pathname || '/') + u.search;
  }
  const p = s.replace(/#.*$/, '');
  return p.startsWith('/') ? p : `/${p}`;
}

const WORD = /[A-Za-z0-9_-]/;
function containsToken(ua, token) {
  let from = 0;
  while (true) {
    const i = ua.indexOf(token, from);
    if (i < 0) return false;
    const before = ua[i - 1];
    const after = ua[i + token.length];
    if ((!before || !WORD.test(before)) && (!after || !WORD.test(after))) return true;
    from = i + 1;
  }
}

/** Find the groups that apply to a crawler: its own name (most specific wins), otherwise "*". */
function selectGroups(data, userAgent) {
  const ua = String(userAgent ?? '').trim().toLowerCase();
  let best = null;
  for (const g of data.groups) {
    for (const a of g.userAgents) {
      const name = a.toLowerCase();
      if (name === '*') continue;
      if (name === ua || (ua && containsToken(ua, name))) {
        if (!best || name.length > best.length) best = name;
      }
    }
  }
  const agent = best ?? (data.groups.some((g) => g.userAgents.includes('*')) ? '*' : null);
  if (!agent) return { agent: null, groups: [] };
  const groups = data.groups.filter((g) => g.userAgents.some((a) => a.toLowerCase() === agent));
  const original = groups[0].userAgents.find((a) => a.toLowerCase() === agent);
  return { agent: original, groups };
}

/**
 * Explain whether a crawler may fetch a URL, and which rule decided it.
 * @param robots robots.txt text, or the result of parse()
 * @param userAgent a crawler name ("GPTBot") or a full user-agent string
 * @param url a path ("/private/x") or a full URL
 */
function explain(robots, userAgent, url = '/') {
  const data = toData(robots);
  const path = normalizePath(pathOf(url));
  const { agent, groups } = selectGroups(data, userAgent);
  if (path === '/robots.txt') return { allowed: true, userAgent: agent, rule: null, reason: '/robots.txt itself is always allowed.' };
  if (!agent) return { allowed: true, userAgent: null, rule: null, reason: `No group matches "${userAgent}" and there is no "User-agent: *" group, so everything is allowed.` };

  let winner = null;
  let winnerLen = -1;
  for (const g of groups) {
    for (const r of g.rules) {
      if (!r.path) continue; // "Disallow:" with no path matches nothing.
      const pattern = normalizePath(r.path);
      if (!matches(pattern, path)) continue;
      const len = pattern.length;
      // The longest match wins; on a tie, Allow wins (RFC 9309).
      if (len > winnerLen || (len === winnerLen && r.type === 'allow' && winner.type !== 'allow')) {
        winner = r;
        winnerLen = len;
      }
    }
  }
  const allowed = !winner || winner.type === 'allow';
  const who = agent === '*' ? 'the "User-agent: *" group' : `the "User-agent: ${agent}" group`;
  const reason = winner
    ? `"${winner.type === 'allow' ? 'Allow' : 'Disallow'}: ${winner.path}" on line ${winner.line} in ${who} matches.`
    : `No rule in ${who} matches this path, so it is allowed.`;
  return { allowed, userAgent: agent, rule: winner ? { type: winner.type, path: winner.path, line: winner.line } : null, reason };
}

/** May this crawler fetch this URL? */
function isAllowed(robots, userAgent, url = '/') {
  return explain(robots, userAgent, url).allowed;
}

/** The Crawl-delay (in seconds) that applies to a crawler, or null. */
function crawlDelay(robots, userAgent) {
  const { groups } = selectGroups(toData(robots), userAgent);
  const g = groups.find((x) => x.crawlDelay !== undefined);
  return g ? g.crawlDelay : null;
}

/** The Sitemap URLs listed in a robots.txt file. */
function sitemaps(robots) {
  return toData(robots).sitemaps;
}

// ---------- AI bots ----------

const AI_PURPOSES = ['training', 'search', 'user-fetch', 'agent', 'data-provider', 'unknown'];

function purposesOf(option) {
  if (option === true || option === 'all') return AI_PURPOSES;
  if (!option) return [];
  const list = Array.isArray(option) ? option : String(option).split(',');
  const out = list.map((p) => p.trim().toLowerCase()).filter(Boolean);
  for (const p of out) if (!AI_PURPOSES.includes(p)) throw new Error(`Unknown AI bot purpose "${p}". Use: ${AI_PURPOSES.join(', ')}.`);
  return out;
}

/**
 * Which AI bots does a robots.txt block? Uses the AI Bots DB list.
 * @returns {{ total: number, blocked: number, partial: number, allowed: number,
 *   byPurpose: Record<string, { total: number, blocked: number, partial: number, allowed: number }>,
 *   bots: { token: string, name: string, operator: string, purpose: string, status: 'blocked'|'partial'|'allowed', named: boolean, line: number | null }[] }}
 */
function aiReport(robots, { bots = aiBots } = {}) {
  const data = toData(robots);
  const out = { total: bots.length, blocked: 0, partial: 0, allowed: 0, byPurpose: {}, bots: [] };
  for (const b of bots) {
    const e = explain(data, b.token, '/');
    const { agent, groups } = selectGroups(data, b.token);
    const named = Boolean(agent && agent !== '*');
    // "partial": the site names this bot and blocks some of its pages, but not the home page.
    const restricted = named && groups.some((g) => g.rules.some((r) => r.type === 'disallow' && r.path));
    const status = !e.allowed ? 'blocked' : restricted ? 'partial' : 'allowed';
    out[status]++;
    const p = (out.byPurpose[b.purpose] ??= { total: 0, blocked: 0, partial: 0, allowed: 0 });
    p.total++;
    p[status]++;
    out.bots.push({ ...b, status, named, line: e.rule?.line ?? (named ? groups[0].line : null) });
  }
  return out;
}

// ---------- Generating ----------

const asList = (v) => (v == null || v === '' ? [] : Array.isArray(v) ? v : [v]);

/**
 * Write a robots.txt file.
 * @param {{ rules?: { userAgent: string | string[], allow?: string | string[], disallow?: string | string[], crawlDelay?: number, comment?: string }[],
 *   blockAI?: boolean | string | string[], allowAI?: string[], sitemaps?: string | string[], comment?: string }} [options]
 *   blockAI: true blocks every AI bot; or pass purposes, e.g. ['training', 'data-provider'].
 *   allowAI: AI bot names to leave out of the block, e.g. ['ChatGPT-User'].
 */
function generate(options = {}) {
  const { rules = [], blockAI = false, allowAI = [], sitemaps: maps = [], comment } = options;
  const out = [];
  if (comment) for (const l of String(comment).split('\n')) out.push(`# ${l}`.trimEnd());

  const groups = rules.length ? rules : [{ userAgent: '*', allow: '/' }];
  const named = new Set();
  for (const r of groups) {
    const agents = asList(r.userAgent);
    if (!agents.length) throw new Error('Every rule needs a userAgent, for example { userAgent: "*", disallow: "/admin/" }.');
    if (out.length) out.push('');
    if (r.comment) for (const l of String(r.comment).split('\n')) out.push(`# ${l}`.trimEnd());
    for (const a of agents) {
      out.push(`User-agent: ${a}`);
      named.add(String(a).toLowerCase());
    }
    const allow = asList(r.allow);
    const disallow = asList(r.disallow);
    for (const p of allow) out.push(`Allow: ${p}`);
    for (const p of disallow) out.push(`Disallow: ${p}`);
    if (!allow.length && !disallow.length) out.push('Disallow:');
    if (r.crawlDelay != null) out.push(`Crawl-delay: ${r.crawlDelay}`);
  }

  const purposes = purposesOf(blockAI);
  if (purposes.length) {
    const keep = new Set(asList(allowAI).map((a) => String(a).toLowerCase()));
    const bots = aiBots.filter((b) => purposes.includes(b.purpose) && !keep.has(b.token.toLowerCase()) && !named.has(b.token.toLowerCase()));
    if (bots.length) {
      const label = purposes.length === AI_PURPOSES.length ? 'all purposes' : purposes.join(', ');
      out.push('', `# AI bots (${label}): ${plural(bots.length, 'bot')} from AI Bots DB, https://aibotsdb.com`);
      for (const b of bots) out.push(`User-agent: ${b.token}`);
      out.push('Disallow: /');
    }
  }

  const list = asList(maps);
  if (list.length) {
    out.push('');
    for (const m of list) out.push(`Sitemap: ${m}`);
  }
  return `${out.join('\n')}\n`;
}

Object.assign(module.exports, { MAX_SIZE, parse, validate, explain, isAllowed, crawlDelay, sitemaps, AI_PURPOSES, aiReport, generate });
