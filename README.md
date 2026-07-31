# YFF GROUP — Company Profile V1.2 (Web Edition)

Lightweight web flipbook of the 8.2 MB / 20-page YFF Company Profile PDF. Built for sharing with overseas B2B partners via email link.

## Why this exists

- Original PDF: 8.2 MB — most email providers (Gmail 25 MB, Outlook 20 MB) reject, and many clients' mail servers flag large attachments as suspicious.
- This web edition: ~1.8 MB total assets, instant-loading, deep-linkable, with a draggable contact panel.

## Local preview

```bash
cd yff-profile-web
python3 -m http.server 8766   # different port from catalog if running
# open http://127.0.0.1:8766
```

## Deploy (GitHub Pages)

1. Create an empty **public** repo on GitHub: `yff-company-profile`
2. Push the contents of this folder (zero-credential sharing):
   ```bash
   cd /Volumes/工作/Claude Code/First-/公司/企业介绍/yff-profile-web
   git remote add origin https://github.com/Leonxuyao-coder/yff-company-profile.git
   git push -u origin main
   ```
3. Repo → Settings → Pages → `main` / `/ (root)` → Save
4. Wait ~60s, then visit: `https://leonxuyao-coder.github.io/yff-company-profile/`

## Deep links

- `https://leonxuyao-coder.github.io/yff-company-profile/` — Cover
- `https://leonxuyao-coder.github.io/yff-company-profile/#6` — Manufacturing (page 6 = Certifications)
- `https://leonxuyao-coder.github.io/yff-company-profile/#14` — Clients (page 14)
- `https://leonxuyao-coder.github.io/yff-company-profile/#20` — Thanks / contact

## Editing contact info

- Email: `index.html` → search `leon.xu@hz-yff.com`
- WhatsApp: `index.html` → search `8613969865923`

## File structure

```
yff-profile-web/
├── index.html
├── README.md
├── .gitignore
└── assets/
    ├── style.css          (YFF VI v3.0)
    ├── app.js             (chapter nav + draggable FAB)
    ├── catalog.json       (7 chapters, 20 pages)
    └── pages/             (20 full + 20 thumb = 1.8 MB)
        ├── p00.jpg ... p19.jpg
        └── p00-thumb.jpg ... p19-thumb.jpg
```

## Brand

YFF VI v3.0 (DESIGN-TOKENS.md): primary `#F5C6A5`, secondary `#5A4A3A`, bg `#FAF9F7`.

---

Last updated: 2026-07-31 · Built with `catalog-to-github-pages` skill v1.6.1.