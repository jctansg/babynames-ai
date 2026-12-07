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
English, 简体中文, हिन्दी, Español, Français, Bahasa Indonesia, Português, Русский, العربية, 日本語, 한국어, Tiếng Việt — pick one in the topbar.

The name bank, its mood keywords and the bilingual naming cautions stay in English: the matcher reads English mood words, and those notes are hedged data rather than UI chrome. The AI prompt is English for model reliability but asks the model to write its notes in the page's language.

## How it works
- All matching and shortlisting happens in the browser; there is no backend of its own
- Bring your own key: point the settings at any OpenAI-compatible `/chat/completions` endpoint. The key stays in this browser (`localStorage` key `aikit.babynames`, kept for save compatibility) and requests go straight from your browser to that endpoint
- Your mood is only sent when you press Find names or ask for a rewrite with AI. Saved names, draws and settings never leave the device

## Files
```
babynames-ai/
├── index.html + 11 locale HTML files  # one page per UI language
├── app.js                              # matching, rendering and AI client (ES module)
├── i18n.js                             # dictionaries + t()/applyStaticI18n()
├── style.css                           # all styles
├── sw.js, manifest.webmanifest, icon.svg, og-image.png
└── README.md
```

## Run locally
Any static server from the repo root or this folder:

```bash
python3 -m http.server 8000
# → http://localhost:8000/babynames-ai/index.html
```

## License
MIT
