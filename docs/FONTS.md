# Fonts decision

Decision: this public repository ships NO font files (no woff, woff2, ttf) and no CSS that embeds a font as data. The library declares font stacks only, through the `--kx-font-*` tokens, with system fallbacks (Arabic: the platform's Arabic UI face).

Why: the Arabic and display typefaces used by the products are licensed or have separate redistribution terms, and binary assets in a public repo cannot be recalled. The card kit's Arabic font CSS (the Tajawal `@font-face` file) was therefore not ported in 0.2.0.

How products get the fonts: each product serves its own font files from its own build (self-hosted, its own licence record), and declares the `@font-face` rules next to its entry CSS using the family names the tokens expect. The `/static` bundle used by Dental and Radiology: the vertical framework keeps its font folder; the shared CSS only references the family name and falls back to system fonts when the file is absent.

Guards: the naming and tarball allow-list checks already reject non-text assets (pack allow-list: `dist/`, docs, API snapshot, two scripts, README, CHANGELOG). A CI check will also fail on any `*.woff*`, `*.ttf`, `*.otf` or `url(data:font` in the repository.

Open for the founder: confirm the licence terms of the display and Arabic typefaces before any decision to move them into the private premium-components repo.
