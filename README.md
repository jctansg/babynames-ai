# Baby Names AI

Describe a mood, an aesthetic or a line you keep coming back to, and get baby names with a meaning, a pronunciation and a reason for each — checked against English and a second language of your choice. Everything except the optional AI curator runs on your device.

**Live:** https://jctansg.github.io/babynames-ai/

## Features
- One entry box, two swatches: pick a second language (any language except the page's own) or keep it to the page language only, plus a gender preference
- A local bank of 69 names with native script, pronunciation, meaning, mood tags and a bridge note for cross-language families
- Deterministic mood matching: English mood words map to tags, names are ranked by tag overlap and second-language fit
- An optional streaming AI curator through your own OpenAI-compatible endpoint, with its reasons on each card
- On-device shortlist with KPIs, copy and Web Share support
- Dark/light theme, installable PWA, twelve UI languages including a right-to-left Arabic page
- Shared footer with native share sheet (Web Share API), contact form and GitHub link

## Languages
English, 简体中文, हिन्दी, Español, Français, Bahasa Indonesia, Português, Русский, العربية, 日本語, 한국어, Tiếng Việt — pick one in the topbar. English lives at `/`; the other 11 languages get their own routes (`/zh/`, `/hi/`, `/es/`, `/fr/`, `/id/`, `/pt/`, `/ru/`, `/ar/`, `/ja/`, `/ko/`, `/vi/`). `vn` is the internal code; it maps to the ISO `vi` prefix.

The name bank, its mood keywords and the bilingual naming cautions stay in English: the matcher reads English mood words, and those notes are hedged data rather than UI chrome. The AI prompt is English for model reliability but asks the model to write its notes in the page's language.

## How it works
- All matching and shortlisting happens in the browser; there is no backend of its own
- Bring your own key: point the settings at any OpenAI-compatible `/chat/completions` endpoint. The key stays in this browser (`localStorage` key `aikit.babynames`, kept for save compatibility) and requests go straight from your browser to that endpoint
- Your mood is only sent when you press Find names or ask for a rewrite with AI. Saved names, draws and settings never leave the device

## Stack
- Astro 7 with `output: 'static'`
- Vanilla JavaScript for client behaviour
- No React, no Tailwind, no backend services

## Requirements
- Node.js `>=22.23.4`
- npm

## Commands
Run these from the project root:

```sh
npm install
npm run dev       # local dev server at localhost:4321/babynames-ai/
npm run build     # production build into dist/
npm run preview   # preview dist/ locally
npm run astro ... # run Astro CLI commands
```

The deployable site is the `dist/` directory. It is deployed at `https://jctansg.github.io/babynames-ai/`, so `astro.config.mjs` sets `site` and `base`.

## Project structure
```text
src/
├── components/       Topbar, home form, notes modal, shortlist, settings, footer, contact
├── data/             Per-language page titles and descriptions
├── pageComponents/   Baby Names page body
├── layouts/          Base HTML document and head metadata
├── lib/              i18n dictionaries, locale helpers, SEO, sitemap
├── pages/            Routes (/ and /[locale]/), 404 and sitemap.xml endpoint
├── scripts/          Vanilla client entrypoint (app.js)
└── styles/           Global CSS
public/
├── icon.svg
├── og-image.png
├── manifest.webmanifest
└── sw.js             Service worker (PWA offline cache)
```

## Updating content
- Site identity and canonical URL: `SITE` in `src/content.js`
- Languages and URL prefixes: `src/lib/locales.js`
- Page titles and descriptions: `src/data/seo.js`
- UI translations: `STR` in `src/lib/i18n.js`
- Page copy and markup: `src/components/*.astro`
- Matching and app logic: `src/scripts/app.js`

## Deployment
1. Run `npm run build`.
2. Upload the contents of `dist/` to the static host.
3. Confirm `SITE.url` in `src/content.js` and `base` in `astro.config.mjs` match the final public URL.

## License
MIT
