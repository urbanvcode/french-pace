# FrenchPrep logo sets

The app serves only the French set, from `public/brand/`. The Spanish, German and English sets live here, with the script that builds all four, so a later language can be switched on without redrawing anything.

| Folder | What it is |
|---|---|
| `spanish/`, `german/`, `english/` | The same 19 SVG files as French, in that language's colours. Not served. |
| `build-logos.py` | Builds every set (`python build-logos.py` writes `final/<language>/*.svg` and a preview page). The lettering is outlined from Inter SemiBold, so no font is needed to display the files. Copied from `E:\Generation\fp-work\logo-design\` on 6 Nov 2026. |

## The files in a set

| File | Use |
|---|---|
| `app-icon-light/dark.svg` | The app icon with no text: a full-bleed tile, for home screens. PNG exports (180, 192, 512 px) are made by `scripts/brand-icons.mjs`. |
| `app-mark-light/dark.svg` | The same mark with rounded corners, for use inside the app. |
| `app-mark-glass-light/dark.svg` | A liquid-glass mark. **Not used**: the user asked for no glass version for now. The French copies were left out of `public/brand/`; the other languages' copies are here only because the sets are copied whole. |
| `favicon.svg` | The browser tab icon. It follows the browser's own light or dark setting, which is right for a tab. `favicon-light/dark.svg` are the fixed versions. |
| `logo-light/dark.svg` | The main logo. |
| `initial-light/dark.svg` | The first letter and the flag stop, square, for the circle of the compact menu. |
| `logo-reveal-light/dark.svg` | The logo animating in once (3.32 s). It has extra room above the word for the bouncing dot, so its frame is taller than `logo-*.svg`; `src/components/ui/Brand.module.css` lines the two up by their viewBoxes. |
| `logo-reveal-loop-light/dark.svg` | The same reveal on a 6 s loop. Not used in the app yet. |
| `typing-loader-light/dark.svg` | The loader for plain waits. At rest (reduced motion) the app shows `app-mark-*` instead, which is the same tile with the dots still. |

## Switching language later

1. Replace the files in `public/brand/` with the chosen language's set (leave out `app-mark-glass-*`), and run `node scripts/brand-icons.mjs` for the PNGs.
2. Check `manifest.webmanifest` (name, colours), which is not generated.
3. Nothing in `src/` names a language: `Brand.tsx` and `Brand.module.css` read `public/brand/` only.
