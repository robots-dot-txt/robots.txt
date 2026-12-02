<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/robots-dot-txt/robots.txt/main/assets/logo-dark.svg">
  <img src="https://raw.githubusercontent.com/robots-dot-txt/robots.txt/main/assets/logo.svg" alt="robots-dot-txt logo" width="96" height="96">
</picture>

# robots-dot-txt

### Check, test and generate robots.txt files

Find mistakes in any `robots.txt` with line numbers, test whether a crawler may visit a page,<br>
see which AI bots a site blocks, and block AI bots in one line. One tiny package, no dependencies.

[![CI](https://github.com/robots-dot-txt/robots.txt/actions/workflows/ci.yml/badge.svg)](https://github.com/robots-dot-txt/robots.txt/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@robotstxt/robots.txt.svg)](https://www.npmjs.com/package/@robotstxt/robots.txt)
[![RFC 9309](https://img.shields.io/badge/RFC-9309-e11d48.svg)](https://www.rfc-editor.org/rfc/rfc9309)
[![Code: MIT](https://img.shields.io/badge/code-MIT-green.svg)](LICENSE)

**check** · **validate** · **test** · **parse** · **generate** · **AI bots** · **CLI** · **no dependencies**

[Download](#%EF%B8%8F-download-a-ready-made-robotstxt) · [Command line](#%EF%B8%8F-command-line) · [JavaScript](#-javascript--typescript) · [Block AI bots](#-block-ai-bots) · [How matching works](#-how-matching-works) · [Validation rules](#-validation-rules) · [Contribute](#-contributing) · [Sponsor](#-sponsors)

⭐ **Star this repo** if it helps &nbsp;·&nbsp; 🐞 **[Found a problem?](https://github.com/robots-dot-txt/robots.txt/issues/new?template=bug.yml)** &nbsp;·&nbsp; 💖 **[Sponsor the project](#-sponsors)**

</div>

---

## What is robots-dot-txt?

robots-dot-txt is a free, open toolkit for `robots.txt` files. It **validates** them with clear messages and line numbers, **tests** whether a crawler may visit a URL using the official [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309) rules, **reports** which AI bots a site blocks, and **generates** new files, including rules for 170+ AI bots from [AI Bots DB](https://aibotsdb.com). It runs as a command-line tool or as a library in Node.js, Deno, Bun, browsers and edge runtimes.

<p align="center">
  <img src="https://raw.githubusercontent.com/robots-dot-txt/robots.txt/main/assets/screenshot-cli.png" alt="Terminal: checking nytimes.com, testing GPTBot on a page, validating a file with errors, and generating a robots.txt that blocks AI training bots" width="820">
</p>

## 💡 What is robots.txt?

`robots.txt` is a plain-text file at the root of a website (`/robots.txt`) that tells crawlers which pages they may visit. Search engines and most AI bots read it before crawling.

```txt
User-agent: *
Disallow: /admin/
Allow: /admin/help/

User-agent: GPTBot
Disallow: /

Sitemap: https://example.com/sitemap.xml
```

Each `User-agent` group applies to the crawlers it names; `*` is everyone else. It is a request, not a lock: well-behaved crawlers follow it, others may not.

## ⬇️ Download a ready-made robots.txt

No install needed. Pick a file, add your own rules and a `Sitemap:` line, and save it as `/robots.txt` on your site. The AI bot lists are refreshed every week from [AI Bots DB](https://aibotsdb.com).

| File | What it does | Download |
|---|---|---|
| **Block all AI bots** | Blocks every known AI bot (170+). Search engines like Google and Bing still crawl normally | [View](robots/block-ai.txt) · [⬇ Download](https://raw.githubusercontent.com/robots-dot-txt/robots.txt/main/robots/block-ai.txt) |
| **Block AI training** | Stops AI companies training on your content. AI search and assistants like ChatGPT search can still find and cite you | [View](robots/block-ai-training.txt) · [⬇ Download](https://raw.githubusercontent.com/robots-dot-txt/robots.txt/main/robots/block-ai-training.txt) |
| **Block AI training and data collectors** | Also blocks crawlers that sell data to AI companies, like Common Crawl. AI search still works | [View](robots/block-ai-training-and-data.txt) · [⬇ Download](https://raw.githubusercontent.com/robots-dot-txt/robots.txt/main/robots/block-ai-training-and-data.txt) |
| **Block everything** | Blocks every crawler. For staging, test and private sites only | [View](robots/block-all.txt) · [⬇ Download](https://raw.githubusercontent.com/robots-dot-txt/robots.txt/main/robots/block-all.txt) |

Or download from the command line:

```sh
curl -o robots.txt https://raw.githubusercontent.com/robots-dot-txt/robots.txt/main/robots/block-ai-training.txt
```

Need something custom? [Generate your own](#-block-ai-bots) with exactly the bots and rules you want.

## ⌨️ Command line

Run it without installing, using `npx @robotstxt/robots.txt`, or install it once and use the short name `robots-dot-txt`:

```sh
npm install -g @robotstxt/robots.txt
```

```sh
# Check a website: is its robots.txt valid, and which AI bots does it block?
robots-dot-txt check example.com

# May this crawler visit these pages? Shows the rule and line that decided it.
robots-dot-txt test example.com GPTBot / /blog/ /private/

# Find mistakes in a file or URL (exit code 1 when there are errors, handy in CI)
robots-dot-txt validate public/robots.txt

# Every AI bot, blocked or allowed, with its company and purpose
robots-dot-txt ai example.com

# Write a robots.txt that blocks AI training bots but keeps search engines
robots-dot-txt generate --block-ai training --sitemap https://example.com/sitemap.xml -o public/robots.txt

# Turn any robots.txt into JSON
robots-dot-txt parse https://example.com/robots.txt
```

| Option | Used with | Meaning |
|---|---|---|
| `--block-ai [purposes]` | generate | Block every AI bot, or only some purposes: `training`, `search`, `user-fetch`, `agent`, `data-provider`, `unknown` |
| `--allow-ai <names>` | generate | Keep these AI bots allowed, e.g. `ChatGPT-User,OAI-SearchBot` |
| `--disallow <path>`, `--allow <path>` | generate | Rules for every crawler (repeatable) |
| `--sitemap <url>` | generate | Add a `Sitemap:` line (repeatable) |
| `-o, --out <file>` | generate | Write to a file instead of the terminal |
| `--json` | ai | Print the AI bot report as JSON |

`validate`, `test`, `ai` and `parse` accept a file, a full URL, or just a domain like `example.com`.

## 📦 JavaScript / TypeScript

```sh
npm install @robotstxt/robots.txt
```

```js
import { validate, isAllowed, explain, parse, generate, aiReport, check } from '@robotstxt/robots.txt';

// Find mistakes
const { valid, errors, warnings } = validate(text);    // errors: [{ line, message }]

// May this crawler visit this URL? Accepts a name ("GPTBot") or a full user-agent string.
isAllowed(text, 'GPTBot', 'https://example.com/blog/post');   // false
explain(text, 'Googlebot', '/admin/help/');
// { allowed: true, userAgent: '*', rule: { type: 'allow', path: '/admin/help/', line: 3 }, reason: '"Allow: /admin/help/" on line 3 …' }

// Read the rules
const { groups, sitemaps } = parse(text);

// Which AI bots does it block?
const ai = aiReport(text);        // { total, blocked, partial, allowed, byPurpose, bots: [{ token, operator, purpose, status }] }

// Check any website (fetches /robots.txt, follows RFC 9309 for 404s and server errors)
const report = await check('example.com');   // { valid, errors, warnings, data, ai, access: 'rules' | 'all' | 'none' }
```

**CommonJS works too:** `const { isAllowed } = require('@robotstxt/robots.txt');`

### Next.js example

```js
// app/robots.txt/route.js: serve a robots.txt that blocks AI training bots
import { generate } from '@robotstxt/robots.txt';

export function GET() {
  const text = generate({
    rules: [{ userAgent: '*', disallow: '/admin/' }],
    blockAI: ['training'],
    sitemaps: 'https://example.com/sitemap.xml',
  });
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
```

### Crawler example

```js
import { fetchRobots, isAllowed, crawlDelay } from '@robotstxt/robots.txt';

const robots = await fetchRobots('example.com');
if (robots.access === 'none') throw new Error('robots.txt unreachable: crawl nothing for now');
if (isAllowed(robots.text, 'MyBot', '/page')) {
  // fetch the page, waiting crawlDelay(robots.text, 'MyBot') seconds between requests if set
}
```

## 🤖 Block AI bots

`generate()` and `--block-ai` use the list from **[AI Bots DB](https://aibotsdb.com)**, the open database of AI crawlers, refreshed here every week. Each bot has a purpose, so you can block exactly what you mean:

| Purpose | What these bots do | Examples |
|---|---|---|
| `training` | Collect pages to train AI models | GPTBot, ClaudeBot, Google-Extended, Applebot-Extended |
| `search` | Index pages for AI search answers | OAI-SearchBot, PerplexityBot, Claude-SearchBot |
| `user-fetch` | Fetch a page because a user asked an assistant | ChatGPT-User, Claude-User, Perplexity-User |
| `agent` | Browse and act for a user | AI agents and browser assistants |
| `data-provider` | Sell or share crawled data with AI companies | CCBot (Common Crawl), Diffbot |
| `unknown` | Purpose not documented | |

```js
generate({ blockAI: true });                                     // every AI bot
generate({ blockAI: ['training', 'data-provider'] });            // stop AI training, keep AI search
generate({ blockAI: true, allowAI: ['ChatGPT-User'] });          // block all, except one
```

Your own rules always win: if you name a bot in `rules`, it is left out of the AI block.

## 🎯 How matching works

`isAllowed()` and `explain()` follow [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309), the same rules Google uses:

- **The most specific group applies.** A crawler uses the group that names it, and only falls back to `User-agent: *` when none does. Groups that name the same crawler are combined.
- **The longest matching rule wins.** `Allow: /admin/help/` beats `Disallow: /admin/` for `/admin/help/`. On a tie, `Allow` wins.
- **Wildcards:** `*` matches any characters, and `$` marks the end of the URL. `Disallow: /*.pdf$` blocks every PDF.
- **Paths are compared percent-encoded,** so `/café` and `/caf%C3%A9` match the same rules. Query strings count.
- **Blank lines and comments don't split groups,** and `/robots.txt` itself is always allowed.
- **When the file can't be fetched:** a 4xx answer means "crawl everything"; a 5xx or no answer means "crawl nothing".

## ✅ Validation rules

| Errors (crawlers ignore or misread the line) | Warnings (works, but risky) |
|---|---|
| An HTML page served as `/robots.txt` | Misspelled directives (`Dissallow`, `Useragent`) |
| `Allow` or `Disallow` before any `User-agent` | A missing `:` after the directive |
| A full URL used as a path (`Disallow: https://…`) | Paths that don't start with `/` |
| A relative `Sitemap` URL | `Disallow: /` for every crawler (blocks the whole site) |
| A `Crawl-delay` that isn't a number | The same crawler in several groups |
| A line that isn't a directive at all | `noindex`, `Host` and other unsupported or unknown directives |
| | Versions or full strings in `User-agent`, wildcards in names, files over 500 KiB |

Every message says what's wrong **and** how to fix it, with the line number.

## ⚠️ Good to know

- **robots.txt is a request, not security.** Bad bots ignore it. To verify that a bot really is GPTBot or Googlebot, check its IP address against the official ranges in [AI Bots DB](https://aibotsdb.com/check).
- **Requests identify themselves** with the user-agent `robots-dot-txt (+https://github.com/robots-dot-txt/robots.txt)`.
- **On Windows Git Bash,** paths like `/blog/` can be rewritten into Windows paths; quote them or run `export MSYS_NO_PATHCONV=1`.

## 🤝 Contributing

Real `robots.txt` files that get a wrong result, framework integrations and docs are all very welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). To add or fix an AI bot, contribute to [AI Bots DB](https://github.com/ai-bots-db/ai-bots-db); it flows into this package every week.

### Contributors

<a href="https://github.com/robots-dot-txt/robots.txt/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=robots-dot-txt/robots.txt" alt="Contributors" />
</a>

## 💖 Sponsors

robots-dot-txt is free and always will be. It's part of the [AI Bots DB](https://aibotsdb.com) family, and sponsorships support all of its projects.

| | Who | You get |
|---|---|---|
| ☕ **Individuals** | Any amount, monthly or one-time | Our thanks, a sponsor badge on your GitHub profile, and your name in this README |
| 🚀 **Companies** | Teams whose products rely on robots.txt | Your logo in this README and on [aibotsdb.com](https://aibotsdb.com), with a link to your website |
| 🏛️ **Founding sponsors** | The first companies to back the project | A large logo at the top of this README and the website, and a say in the roadmap |

**[Become a sponsor →](https://aibotsdb.com/sponsors)**

## 🧩 The family

| Project | Job |
|---|---|
| **[AI Bots DB](https://github.com/ai-bots-db/ai-bots-db)** | Decide **which** AI bots may visit: who runs each one, its official IP ranges, and how to block it |
| **robots-dot-txt** | Write and test the `robots.txt` that **tells** crawlers what they may visit |
| **[llms-dot-txt](https://github.com/llms-dot-txt/llms-txt)** | Tell the AI bots you allow **what to read** |
| **[user-agents.txt](https://github.com/user-agents-txt/user.agents.txt)** | Recognize **every** kind of bot in your traffic |

## License

[MIT](LICENSE). The AI bot list comes from [AI Bots DB](https://github.com/ai-bots-db/ai-bots-db). Not affiliated with any of the companies whose crawlers are listed.
