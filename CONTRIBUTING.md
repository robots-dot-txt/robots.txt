# Contributing to robots-dot-txt

Thanks for helping!

## Good first contributions

- **A real `robots.txt` that gets a wrong result.** Open an issue with the URL, the crawler and the path, and what you expected. These make the tool better for everyone.
- **A missing or wrongly classified AI bot.** The AI bot list comes from [AI Bots DB](https://github.com/ai-bots-db/ai-bots-db); add or fix bots there and they flow into this package automatically every week.
- **Integrations** for your framework (Next.js, Astro, Express…), built on `generate()`.
- **Docs and examples.**

## Development

No dependencies to install; Node.js 18+ is enough.

```sh
npm test           # all tests: core, web (with a local test server), CLI and CommonJS
npm run build      # regenerates the CommonJS copies in cjs/ from src/
npm run sync       # refreshes the AI bot list from AI Bots DB
npm run ci         # what CI runs: build check + tests
```

- Source lives in `src/` as ES modules. **Don't edit `cjs/` or `src/ai-bots.js`**; run `npm run build` or `npm run sync`.
- `src/core.js` must stay free of I/O so it runs everywhere. Network code goes in `src/web.js` (global `fetch` only).
- Every change needs a test. For matching changes, cite [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309) or the crawler's documentation.

## Validator philosophy

- **Errors** are lines crawlers will ignore or misread, so the file doesn't do what its author meant.
- **Warnings** are lines that work but are risky, outdated or only understood by some crawlers.
- Messages say what's wrong **and** how to fix it, in plain words, with the line number.
