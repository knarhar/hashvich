# Design gaps and assumptions

Required by `CLAUDE.md`: where `docs/DESIGN.md` doesn't specify something, the
simplest option was taken and recorded here. Every entry says what the design
doc says, what was built, and why.

Last updated: 2026-10-27 (category, project and 404 pages).

---

## 1. Typeface substituted: OTSono → Noto Sans + Noto Sans Armenian

**DESIGN.md says:** OTSono is the sole typeface, covering every size from 10px
labels to 90px display. "Do not use system fonts as fallback for display sizes
— OTSono at 60px+ with -0.03em tracking is signature."

**CLAUDE.md says:** "Fonts must fully support Armenian, Cyrillic and Latin
glyphs (check this before choosing…). Self-host them."

**Conflict:** OT Sono is a commercial 2023 release from Omnitype. No licensed
files are available to this project, and its Armenian coverage is unverified.
DESIGN.md's own fallback suggestion (Inter) has no Armenian coverage either.

**Decision (confirmed with the project owner):** use Noto Sans for Latin and
Cyrillic, Noto Sans Armenian for Armenian.

**Coverage verified 2026-10-26** against the Google Fonts CDN before the files
were committed:

| Family | Version | Subsets used | Range confirmed |
|---|---|---|---|
| Noto Sans | v42 | latin, latin-ext, cyrillic, cyrillic-ext | Cyrillic `U+0400-045F` |
| Noto Sans Armenian | v47 | armenian | Armenian `U+0530-058F` |

Both are variable fonts covering weight 400–500 in a single file, so each
subset is declared once with `font-weight: 400 500` rather than shipped twice.
The weights match DESIGN.md's 400/500-only rule. Total: 5 files, 324 KB, and
`unicode-range` means a Russian page never downloads the Armenian file.

**Token naming:** `--font-sans` is the real token. `--font-otsono` is kept as
an alias pointing at it, so any component or future snippet written against
DESIGN.md's token name still resolves. If OTSono is licensed later, only
`--font-sans` in `src/styles/tokens.css` and the `@font-face` block in
`global.css` need to change.

**Open:** every other DESIGN.md token (colors, radii, spacing, weights,
tracking) is used verbatim. Only the family changed.

---

## 2. Layout values given as ranges

**DESIGN.md says:** section gap 80–120px, card padding 32–48px, element gap
16–24px.

**Built:** both ends kept as separate tokens (`--section-gap-min` /
`--section-gap-max`, and so on) rather than picking a number and losing the
range. Components use the min at mobile and the max from 768px up. No
component hardcodes a pixel value.

---

## 3. Type scale is desktop-sized; mobile steps down

**DESIGN.md says:** display 90px, heading-lg 60px, heading 28px. It does not
give responsive behaviour, and `CLAUDE.md` requires mobile-first with testing
at 360/768/1280px.

**Built:** the home page `h1` uses `--text-heading` (28px) below 768px and
`--text-heading-lg` (60px) above. The 90px display size is defined as a token
but not yet used; it needs a viewport where it doesn't overflow 360px.

---

## 4. White card needs a border that DESIGN.md doesn't mention

**DESIGN.md says:** surfaces are white → parchment → lime → dark island,
separated by tone, never by shadow.

**Problem:** a white card on the white page canvas has no tonal difference, so
it isn't visible as a surface.

**Built:** `Card surface="white"` gets a 1px `--color-ash` border, which is
the token DESIGN.md already assigns to "borders, dividers, subtle structural
lines". No shadow was added. The parchment and dark variants need no border.

---

## 5. Focus states are unspecified

**DESIGN.md says:** nothing about keyboard focus.

**Built:** `:focus-visible` draws a 2px `--color-off-black-ink` outline with a
2px offset. Ink rather than lime, because lime on the lime button would be
invisible. A skip link uses the lime pill treatment, matching the primary
button spec.

---

## 6. No dark mode

**DESIGN.md says:** "Theme: light", and the palette has no dark-mode values.

**Built:** light only. No `prefers-color-scheme` handling. The "dark island"
surface is a design element within the light theme, not a dark theme.

---

## 7. Favicon and link-preview image

**DESIGN.md says:** the logo is an OTSono wordmark; no favicon or social image
spec.

**Built:** `public/favicon.svg` is a lime rounded square with three ink rules,
built from palette tokens only. The link preview (`og:image`) is one
1200x630 PNG per language, `public/og-ru.png`, `og-hy.png`, `og-en.png`: the
lime accent surface with the wordmark, the home heading, the five calculator
names as parchment pills, the tagline and the address, all text taken from
the translation files and set in the self-hosted Noto fonts. They were
rendered once with headless Chromium on 2026-10-28; re-render them if the
heading, calculator names or tagline change.

---

## 8. Root redirect: two mechanisms, one deliberate winner

Not a design question, but it belongs with the recorded decisions.

The site prefixes every locale (`/ru/`, `/hy/`, `/en/`), so `/` has no content.

- `public/_redirects` issues a **302** at the Cloudflare edge. 302 rather than
  301 because the default locale is a product decision that may change, and a
  cached permanent redirect is hard to take back.
- `src/pages/index.astro` is the fallback for anything that bypasses the edge
  rule and for `astro preview`. It is `noindex`, carries a canonical pointing
  at `/ru/`, and refreshes at **0 seconds**.

**Verified 2026-10-26:** Astro's built-in `redirectToDefaultLocale` was tried
first and rejected. It overrode `index.astro` and emitted a **2-second** meta
refresh, which is slow for readers and read as a soft redirect by search
engines. The option is now explicitly `false`, which also removed a
route-conflict warning from the build.

**Still to confirm on a real deployment:** whether Cloudflare Pages serves the
built `/index.html` in preference to the `_redirects` rule. Both paths lead to
`/ru/`, so the behaviour is correct either way; only the status code differs
(302 at the edge versus 200 plus a client-side refresh).

---

## 9. `x-default` points at `/ru/`, not `/`

hreflang `x-default` points at the default locale's real page rather than the
bare root. Pointing it at `/` would send search engines through a redirect to
reach a page they were already told about. Asserted in `tests/seo.test.ts`.

---

## 10. Node version pinned

Astro 7.4.2 requires Node ≥22.23.4; the machine had 22.23.3 and the build
refused to run. Node 22.23.4 was installed via nvm and pinned in `.nvmrc`.
TypeScript is held at 6.x because `astro check` does not yet support
TypeScript 7.

---

## 11. Shadows, motion and a background pattern (owner override of DESIGN.md)

DESIGN.md is explicit: "No shadows… Elevation is communicated by surface color
shifts, not drop shadows," and it describes no motion or background texture.
The project owner asked directly for shadows, card hover animations, scroll
reveals, a smooth accelerating scroll and a background pattern. That direct
instruction overrides the style guide for these points; it is recorded here as
the guide requires.

What was added, all as tokens (`src/styles/tokens.css`):
- **Shadows** `--shadow-sm/md/lg/lime`. Warm, tinted with the ink colour rather
  than neutral black, so they sit with the parchment palette. Cards carry a
  soft resting shadow and lift on hover; the lime button gains a lime-tinted
  glow on hover; the header gains a shadow once scrolled.
- **Motion** `--ease-out`, `--duration-*`. Card and button hovers, the header
  shadow, and a reveal-on-scroll (fade + 18px rise, staggered within a grid).
  All of it is gated behind `prefers-reduced-motion: no-preference` and behind
  an `html.js` class, so no-JS and reduced-motion visitors get the static page
  with content fully visible.
- **Background** a faint ink dot-grid plus a soft lime bloom at the top of the
  page, both low-contrast so text contrast is unaffected (`--pattern-*`).
- **Smooth scroll** momentum-eased wheel scrolling on fine-pointer devices only
  (`src/scripts/enhance.ts`); touch keeps native momentum, reduced-motion keeps
  native scroll.

## 12. Header is a dropdown, and sticky

The earlier header listed each calculator as an inline link, which looked bare
with one calculator live and would crowd as more ship. At the owner's request
it is now a single "Calculators" dropdown (all five listed; unbuilt ones shown
disabled with a "coming soon" badge). The header is also sticky with a
translucent blurred background. DESIGN.md specifies neither; simplest
accessible option taken (button + `aria-expanded`, Escape and click-outside to
close).

## 13. Armenian groups four-digit numbers without a separator

`Intl.NumberFormat("hy-AM")` renders 4 800 and 1 000 as "4800"/"1000" but
15 000 as "15 000". This is the CLDR rule for Armenian (no grouping below five
digits), not a bug, so it is left as the locale dictates rather than forced to
match ru/en. Flagged for the native-language review (`hy` is TODO-REVIEW).

## 14. One 404 page for three languages

**DESIGN.md says:** nothing about error pages.

**Constraint:** GitHub Pages serves a single `/404.html` for every missing
URL, so there cannot be one 404 per locale.

**Built:** `src/pages/404.astro` carries the ru, hy and en versions. An inline
script reads the language from the requested path (`/hy/...`) and shows only
that version; on a path with no language, or without JavaScript, all three
are shown one under another. The header and footer around them are in the
default locale (ru). The page is `noindex` and, like any noindex page, gets
no canonical or hreflang (`Seo.astro`).

## 15. Footer link columns

DESIGN.md describes the footer as "multi-column layout with link lists",
headers 12px uppercase 0.1em in Ash. Built exactly that: one column per
category (its calculators underneath) plus a "Project" column. Because the
footer is on every page and links every page, no page is an orphan;
`scripts/check-links.mjs` checks this on every build.

## 16. 44px tap targets on small links

DESIGN.md gives 12-14px sizes for breadcrumbs, the language switcher, the menu
button and footer links, but no hit-area size. The project's floor is 44px, so
those links are `inline-flex` with `min-height: 44px` (the switcher also
`min-width: 44px`). The text size is unchanged; only the clickable box grows.

## 17. Printed report ("Download PDF")

DESIGN.md has no print or document styles. `src/components/calc/PrintReport.astro`
adds a print-only form for calculators that set `printable`: A4, ink on white,
no lime fill (printers drop backgrounds and lime is reserved for screen
surfaces and actions). Sizes, weights and colours are existing tokens:
caption-size uppercase 0.1em section labels (the eyebrow style), Ash rules,
Graphite for secondary text, the heading size for the result figure. The
button is the standard primary pill, placed under the calculator. The PDF
itself is made by the browser's print dialog ("Save as PDF"), so no PDF
library or server is involved. Each sheet carries "1 / 2" in its bottom-right
margin (caption size, Graphite), so a loose page shows there are others.

## 18. Usability pass (2026-12-25)

DESIGN.md does not cover these; the simplest option was taken. No text,
heading, link target or metadata changed. The owner's choices in 11 and 12
(shadows, motion, background, sticky dropdown header) are kept.

- **Result in view.** On phones a lime bar at the bottom edge repeats the
  headline figure while the form is on screen; it is empty in the HTML and
  filled by script. From 768px the result panel is sticky beside the form.
- **Header on phones.** Only the menu and language row stays stuck (77px
  instead of 137px); the wordmark row scrolls away.
- **Links** in content are underlined again, as DESIGN.md asks. Tailwind's
  reset had removed it. Lists show their numbers and bullets for the same
  reason.
- **Fields.** Selects use the header menu's chevron; a disabled field loses
  its white fill; an amount left empty gets back the number still in use.
- **Worked examples** use a plain medium-weight title, not an uppercase pill
  that wrapped onto two lines, and one right-hand column for amounts.
- **Screen readers.** The calculator menu is a plain list of links, not an
  ARIA menu, and only the headline figure is announced on a change.

## 19. Dropdowns and form behaviour (2026-12-25)

DESIGN.md has no dropdown. The owner asked for one in the site's own style.

- **Dropdown.** `src/scripts/select.ts` puts a button and list over the native
  select, which stays in the HTML as the source of truth and as the no-script
  fallback. The list is the header menu's panel at field width: white, Ash
  hairline, large shadow, Parchment highlight, 44px rows, a tick on the current
  choice. It fades in for the pointer only; key presses act at once.
- **No misleading figure.** When a tax regime is closed to the business, or an
  engine size looks like litres, the lime panel turns white and gives the
  reason and a lime button with the way out.
- **Amounts** accept decimals where cents make sense; dram fields stay whole,
  because the tax bands are in whole drams.
- **Language switch** keeps what was entered, in the tab's sessionStorage, for
  one page load.
- **Intro** is one sentence above the calculator; the rest follows below it.
- **Motion.** Scroll reveal 300ms with a 40ms stagger, menu 200ms in and 160ms
  out, buttons press to 97%.
