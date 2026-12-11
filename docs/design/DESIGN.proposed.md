---
id: visual-design-proposed
type: module-design
title: Visual design (proposed unified system)
status: draft
parent: architecture
references: [visual-design, ui-audit-2026-12]
name: PiyushMehta.com
description: The Evidence Ledger. An ink-and-paper engineering record with one scarce signal colour, a strict type ramp, and token-driven evidence islands.
colors:
  canvas: "#171a2f"
  sunken: "#0f1221"
  surface-1: "#222640"
  surface-2: "#2a2f4f"
  ink: "#f6f7ff"
  ink-body: "#c8cbe8"
  ink-secondary: "#b4bad8"
  ink-muted: "#9aa1c4"
  hairline: "#343a5f"
  hairline-strong: "#717aa3"
  accent: "#ffcc68"
  on-accent: "#171a2f"
  success: "#a8e6b8"
  danger: "#ff6b6b"
  info: "#9cc7ff"
  paper-canvas: "#f6f3ea"
  paper-surface-1: "#fffaf0"
  paper-surface-2: "#efe8da"
  paper-ink: "#121827"
  paper-ink-body: "#364057"
  paper-ink-secondary: "#4b5871"
  paper-ink-muted: "#5b6376"
  paper-hairline: "#ddd3c2"
  paper-hairline-strong: "#857a69"
  rust: "#8d3d1f"
  on-rust: "#fffaf0"
  paper-success: "#176b3a"
  paper-danger: "#b42318"
  paper-info: "#1f5c99"
typography:
  display:
    fontFamily: "Muli, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "clamp(2.5rem, 1.5rem + 4vw, 5rem)"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Muli, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "clamp(2rem, 1.4rem + 2.4vw, 3.25rem)"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "-0.02em"
  article-title:
    fontFamily: "Muli, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "clamp(2.25rem, 1.6rem + 2.6vw, 3.5rem)"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Muli, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "clamp(1.25rem, 1.1rem + 0.6vw, 1.6rem)"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  prose:
    fontFamily: "Muli, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "1.2rem"
    fontWeight: 400
    lineHeight: 1.82
  body:
    fontFamily: "Muli, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.625
  body-sm:
    fontFamily: "Muli, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "'Source Code Pro', ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0.08em"
  code:
    fontFamily: "'Source Code Pro', ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  none: "0"
  sm: "0.375rem"
  md: "0.5rem"
  lg: "0.75rem"
  xl: "1rem"
  pill: "999px"
spacing:
  2xs: "0.25rem"
  xs: "0.5rem"
  sm: "0.75rem"
  md: "1rem"
  lg: "1.5rem"
  xl: "2rem"
  2xl: "3rem"
  section: "clamp(3.5rem, 8vw, 6.5rem)"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0.75rem 1.05rem"
    height: "44px"
  button-primary-paper:
    backgroundColor: "{colors.rust}"
    textColor: "{colors.on-rust}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0.75rem 1.05rem"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0.75rem 1.05rem"
    height: "44px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "0.5rem 0.75rem"
    height: "44px"
  input:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "0.625rem 0.75rem"
    height: "44px"
  chip:
    backgroundColor: "transparent"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0.25rem 0.6rem"
  tab:
    backgroundColor: "transparent"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "0.5rem 0.85rem"
    height: "44px"
  tab-selected:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "0.5rem 0.85rem"
    height: "44px"
  nav-link:
    backgroundColor: "transparent"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "0.5rem 0.65rem"
  nav-link-active:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.accent}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "0.5rem 0.65rem"
  record-card:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "1.5rem"
  evidence-island:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "1.5rem"
  status-badge:
    backgroundColor: "{colors.surface-2}"
    textColor: "{colors.ink-secondary}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0.2rem 0.55rem"
  dialog:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "1.5rem"
    width: "min(40rem, 100vw - 2rem)"
  floating-action:
    backgroundColor: "{colors.surface-1}"
    textColor: "{colors.ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.pill}"
    padding: "0.5rem 1rem"
    height: "44px"
---

# Design System: PiyushMehta.com (proposed unified system)

> **Status: proposal.** This file does not replace `/DESIGN.md` yet. It keeps the incumbent **Evidence Ledger** identity (ink and paper, one amber or rust signal, Mulish, mono for measurements) and **closes the drift** measured in [`ui-audit-2026-12-08.md`](./ui-audit-2026-12-08.md). Values marked *(changed)* differ from production today; everything else is the incumbent value.

## Overview

**Creative North Star: "The Evidence Ledger."** Every page is a legible record of engineering decisions. Cool ink (or warm paper) holds the work, a single amber/rust signal marks decisions and actions, and typography carries the authority. The site is an engineering record, not a portfolio template, a marketing funnel or a dashboard.

**Character:** direct, technical, editorial, calm. Dense where evidence is dense (archive rows, case records), spacious at section boundaries.

**The three laws of this system**
1. **One signal.** Amber in dark, rust in light. It is used only for: primary action, active navigation, focus ring, link emphasis, the evidence marker, and selected state. Never as decoration, a section fill or a gradient. *(Same discipline as Linear's lavender in `awesome-design-md`.)*
2. **Tokens or nothing.** Every colour, size, radius, duration and z-index in a component comes from this file. A raw hex value, a Tailwind default palette class (`gray-400`, `red-700`), or a one-off `font-size: 0.68rem` is a bug.
3. **Islands obey the shell.** Interactive MDX demos are evidence, not mini-apps with their own brand. They inherit the same surfaces, controls, type ramp and ARIA contract as the site.

**Mode by surface** (impeccable modes): articles and the archive are *Read*. Work, About and Contact are *Persuade-by-evidence*. Lab and Ask are *Operate*. The Ask chat may be denser; articles must not be.

## Colors

The CSS custom property is the single source of truth. Components use **semantic variables only**, and each theme supplies its own value (the Two-Ink Rule).

### Semantic role → theme value

| CSS variable | Role | Dark (`professional-dark`) | Light (`professional-light`) |
|---|---|---|---|
| `--color-bg` | Page canvas | Canvas `#171a2f` | Paper Canvas `#f6f3ea` |
| `--color-surface-sunken` *(new name for `--color-darker` in dark)* | Wells, code, footers | Sunken `#0f1221` | Paper Surface 2 `#efe8da` |
| `--color-surface-raised` | Cards, panels, islands, dialogs | Surface 1 `#222640` | Paper Surface 1 `#fffaf0` |
| `--color-surface-2` *(new)* | Nested surface inside an island (bit cells, inactive tabs) | Surface 2 `#2a2f4f` | Paper Surface 2 `#efe8da` |
| `--color-text-primary` | Headings, primary text | Ink `#f6f7ff` (16.1:1) | Paper Ink `#121827` (16.0:1) |
| `--color-text` | Long-form body | Ink Body `#c8cbe8` | Paper Ink Body `#364057` |
| `--color-text-secondary` | Supporting copy | Ink Secondary `#b4bad8` | Paper Ink Secondary `#4b5871` |
| `--color-text-muted` *(changed)* | Metadata, captions | Ink Muted `#9aa1c4` (≥5.1:1 on all surfaces; was `#8f96ba`) | Paper Ink Muted `#5b6376` (≥4.9:1 on all surfaces; was `#656d80`) |
| `--color-card-border` | Decorative hairlines, dividers | Hairline `#343a5f` | Paper Hairline `#ddd3c2` |
| `--color-input-border` *(new)* | Form field boundaries, control outlines (WCAG 1.4.11) | Hairline Strong `#717aa3` (4.1:1) | Paper Hairline Strong `#857a69` (3.8:1) |
| `--color-accent` | The one signal | Amber Signal `#ffcc68` | Rust Signal `#8d3d1f` |
| `--color-accent-foreground` | Text or icons **on** the accent | On Accent `#171a2f` (11.5:1) | On Rust `#fffaf0` (7.2:1) |
| `--color-success` | Positive or done state | `#a8e6b8` | `#176b3a` |
| `--color-danger` *(changed in dark)* | Errors, failure, risk occurred | `#ff6b6b` (≥4.7:1 on all surfaces; was `#ff5252`, which fails on surface-2) | `#b42318` |
| `--color-info` *(new)* | Neutral-informative status, "identified" | `#9cc7ff` | `#1f5c99` |

**Status surfaces** are derived, not new primitives: `color-mix(in srgb, var(--color-<status>) 14%, var(--color-surface-raised))` for the background, with a 1px border at 45%. Status text always sits on the status surface or on a neutral surface, never on another status colour.

### Named rules
- **The Ledger Rule.** The accent marks decisions and actions. If more than about 10% of a viewport is accent-coloured, something is decorating.
- **The Two-Ink Rule.** Never paste dark values into light. A component that hard-codes `bg-white`, `text-white`, `#fff` or any Tailwind palette class fails review.
- **The On-Accent Rule.** Text on `--color-accent` is always `--color-accent-foreground`. `text-white` on the accent is 1.49:1 in dark.
- **No orange "warning".** An orange caution colour is only 1.36:1 away from amber and would read as the brand signal. Use danger or info plus a text label instead.
- **Colour is never the only carrier.** Every status has a text label; every selection also sets `aria-pressed` or `aria-selected`.

## Typography

- **Sans:** Mulish (registered as `Muli`), self-hosted variable woff2 (`/fonts/mulish-latin-var.woff2`).
- **Mono:** **Source Code Pro**, which **must be self-hosted** the same way (variable latin woff2, OFL). Today it is declared but never loaded, so every label renders in the visitor's OS monospace. Fallbacks: `ui-monospace, SFMono-Regular, Menlo, monospace`.

### Ramp (the only allowed sizes)

| Token | Use | Size | Weight / leading / tracking |
|---|---|---|---|
| `display` | One route thesis per page (home, blog, about, work, contact, services, uses, lab) | `clamp(2.5rem, 1.5rem + 4vw, 5rem)` | 800 / 1.0 / −0.03em |
| `headline` | Section headings (`h2` on routes) | `clamp(2rem, 1.4rem + 2.4vw, 3.25rem)` | 800 / 1.08 / −0.02em |
| `article-title` | Post `h1`, capped so long titles stay at most 3 lines on desktop | `clamp(2.25rem, 1.6rem + 2.6vw, 3.5rem)` | 800 / 1.08 / −0.02em |
| `title` | Card, record and note titles; article `h2`/`h3` | `clamp(1.25rem, 1.1rem + 0.6vw, 1.6rem)` | 700 / 1.25 / −0.01em |
| `prose` | Article body, 68–74ch measure | `1.2rem` | 400 / 1.82 |
| `body` | UI copy, descriptions | `1rem` | 400 / 1.625 |
| `body-sm` | Nav, buttons, secondary UI | `0.875rem` | 400–700 / 1.5 |
| `label` | Eyebrows, dates, metrics, read time (uppercase) | `0.75rem` (**floor**) | 600 / 1.3 / 0.08em |
| `code` | Inline and block code | `0.875rem` (`0.88em` inline) | 400 / 1.6 |

### Named rules
- **The 12px Floor.** Nothing renders below `0.75rem`. That includes mobile mastheads, chart legends, diagram labels and table footnotes. (It replaces today's 0.5–0.74rem labels.)
- **One weight for headlines.** 800 for display, headline and article-title; 700 for title. No 900. No 700 thesis on some routes and 800 on others.
- **Balance every heading:** `h1, h2, h3 { text-wrap: balance; }` and prose `p { text-wrap: pretty; }`. Do not use hard `<br>` in headings; use a span that breaks only at ≥640px.
- **Code Means Code.** Mono is for code, dates, measurements, counts and identifiers. It is never used for sentences or descriptions.
- **Uppercase only in `label`.** Uppercase text must be tracked at 0.08em and is limited to 4 words.

## Layout

- **Containers:** reading `74ch` (prose), editorial `1120px` (`min(1120px, 100% − 2rem)`), wide `1552px` (homepage hero only).
- **Spacing:** use the frontmatter scale (`2xs`…`2xl`, `section`) on a 4px grid. Sections are separated by `section`; inside cards use `lg` (1.5rem); controls use `sm`/`md`.

### Breakpoints (the only four)

| Token | Query | What changes |
|---|---|---|
| `sm` | `max-width: 479.98px` | Buttons go full width; hero display shrinks; gutters shrink to 1rem |
| `md` | `max-width: 767.98px` | Nav collapses to the dialog menu; all multi-column grids stack in source order; article folio moves above the title |
| `lg` | `max-width: 1023.98px` | Three-column grids become two; editorial header asides move below the thesis |
| `xl` | `min-width: 1280px` | The Ask side panel may dock beside the article |

Replace today's 22 ad-hoc breakpoints (420, 520, 540, 560, 680, 720, 760, 767, 800, 840, 860, 900, 920, 960, 980, 1080, 1180 …) with these four. A route that needs a different change still uses one of the four thresholds.

### Touch and targets
- Every interactive control is **≥44×44px**: buttons, tabs, chips used as filters, nav rows, range-input hit boxes and floating actions.
- Inline prose links are exempt but keep a `0.15em` underline offset.
- Adjacent targets keep at least 8px between them.

### Collapsing strategy
- Nav: 8 or fewer primary destinations. Brand = home, so there is no separate "Home" link. External products go in the footer.
- Note and case grids: 3 → 2 → 1 columns at `lg`/`md`. Only the **lead** item may use the `headline` size; siblings use `title`.
- Evidence islands: stack controls above the visual at `md`; never require horizontal page scroll. An inner `overflow-x: auto` region must be focusable and labelled.

### Z-index scale
`base 0 · raised 1 · sticky-nav 40 · floating-action 45 · overlay 50 · dialog 60 · toast 70 · skip-link 100`. No other values (removes `9999`, `44`, `60` and similar ad-hoc numbers).

## Elevation & Depth

Depth is **tonal first**: canvas → surface-1 → surface-2, separated by 1px hairlines. Shadows are rare and functional.

| Token | Value | Use |
|---|---|---|
| `shadow-soft` | `0 2px 6px rgba(0,0,0,.10)` | Grouped controls that float over content (sticky nav, floating action) |
| `shadow-overlay` | `0 24px 64px rgba(0,0,0,.35)` | Dialogs and popovers only |

Remove `shadow-card` (`5px 5px 15px`) and the hover `0 16px 40px` halo. Hover feedback is a border-colour shift plus an arrow translation, not lift.

### Motion
- **Durations (only three):** `--motion-fast 150ms` (colour, opacity, focus), `--motion-base 240ms` (enter, reveal, tab change), `--motion-slow 420ms` (route and page transitions). Exits are faster than enters.
- **Easing:** `--motion-ease-out cubic-bezier(0.16, 1, 0.3, 1)`; exits use `cubic-bezier(0.4, 0, 1, 1)`.
- **Animate `transform` and `opacity` only.** No `transition-all`, and no transitions on `padding`, `width`, `height`, `top` or `left`.
- **No overshoot or bounce** on ordinary controls. The legacy exceptions (PostReactions pop, TechComparison `scale-105`) are scheduled for removal.
- **Reduced motion:** content is visible before JavaScript runs; under `prefers-reduced-motion: reduce`, reveals, parallax and view-transition animations are off, and state changes stay visible through colour and border.

## Shapes

- **Radius scale (the only six):** `none 0` (rules, tables), `sm 6px` (buttons, inputs, tabs, nav pills), `md 8px` (small cards, code blocks), `lg 12px` (record cards, evidence islands), `xl 16px` (dialogs, form shells), `pill 999px` (chips, status badges, floating action). Always write rem tokens, not px duplicates.
- **Borders:** 1px. A decorative border uses `--color-card-border`; a control boundary uses `--color-input-border`.
- **No thick side rails.** Banned: `border-left`/`border-right` wider than 1px as an accent. For emphasis, use a full 1px border plus a small accent marker (a 0.5rem square or a `label` token).
- **Focus (one recipe, everywhere):** `outline: 2px solid var(--color-accent); outline-offset: 2px;` on `:focus-visible`. Inside an accent-filled control, use `outline-color: var(--color-text-primary)`.

## Components

Every component below must work identically in both themes and from the keyboard.

### Buttons
- **Primary** (`button-primary` / `button-primary-paper`): accent background, accent-foreground text, 800 weight, 44px minimum height, `sm` radius. Hover: `color-mix(in srgb, var(--color-accent) 88%, var(--color-text-primary))` plus a −1px translate. **One primary action per view.**
- **Secondary:** surface-1 background, input-border outline, ink text. Hover: accent border and accent text.
- **Ghost:** transparent, ink-secondary; used for tertiary actions and "View all →" links.
- **Destructive** (e.g. "Reset filter"): secondary styling with danger text and danger border. Never a raw `bg-red-700` fill.
- Define each exactly once, in `@layer components`. The unlayered duplicate in `global.css` must go.

### Inputs and forms
- `input` token: canvas fill, **`--color-input-border`**, `sm` radius, 44px minimum height, 16px text (prevents iOS zoom).
- Labels are always visible, above the field, using `label` for the caption and `body-sm` for helper text.
- Focus: the standard ring. Error: danger border, danger message below the field via `aria-describedby`, and `aria-invalid="true"`. Never hard-code `#e05252`.
- Honeypots stay positioned off-screen with `aria-hidden` and `tabindex="-1"` (already correct).

### Chips and tags
Pill, transparent fill, 1px hairline border, `label` type, ink-secondary text. A **filter chip** is a button with `aria-pressed`; selected = accent border plus accent text (not a filled accent block).

### Tabs and segmented controls (demo phase or hour switchers)
`role="tablist"` → `role="tab"` with `aria-selected` and `aria-controls`; arrow keys move focus. Selected = `tab-selected` (accent fill, accent-foreground text). Unselected = `tab`. Never `text-white` on the selected tab.

### Navigation
Sticky, `sticky-nav` z-index, `--color-navbar-bg` with a functional backdrop blur. Brand (PM mark + name) links home, and its accessible name contains its visible text ("PM Piyush Mehta, home"). Eight or fewer primary links, then Ask, then theme. The active link is `nav-link-active` plus `aria-current="page"`. Mobile: native `<dialog>` with one close control, 51px rows, focus restored to the toggle.

### Record cards and article rows
`record-card`: surface-1, hairline border, `lg` radius, `lg` padding. Metadata row in `label` (date, read time, topic), title in `title`, description in `body` at ink-secondary. A CTA link's visible text must start its accessible name: `Read note<span class="sr-only">: {title}</span>`.

### Evidence islands (MDX demos: the contract)
This is where most current drift lives. Every interactive explainer in `src/components/blog/` must:
1. Render inside an `evidence-island` shell (surface-1, hairline, `lg` radius, 1.5rem padding) with a title in `title` and an optional `label` kicker.
2. Accept a `headingLevel` prop (default `3`) so Lab pages can render it under their `h1` without skipping levels.
3. Use only semantic tokens. No Tailwind default palette, no `bg-white`, no hex. Charts and diagrams draw with `--color-accent`, status tokens and ink tokens, so they read correctly in both themes. Text inside SVG is at least 12px.
4. Build controls from the shared Button, Tab and Chip recipes, with ARIA state (`aria-pressed` / `aria-selected`).
5. Use **SVG icons** (one set, `aria-hidden="true"`) and never emoji. Meaning lives in text.
6. Open any detail view as a native `<dialog>` (`showModal()`), labelled by its heading, closable with Escape, returning focus to its trigger.
7. Label schematic or illustrative figures as schematic. Plot only numbers the source reports.
8. Pass axe with zero serious or critical violations in both themes at 390px and 1440px.

### Dialogs
`dialog` token: surface-1, `xl` radius, `shadow-overlay`, width `min(40rem, 100vw − 2rem)`, `::backdrop` at `rgb(0 0 0 / .5)`. The close button is an icon button with `aria-label="Close …"`.

### Floating action (Ask)
`floating-action`, fixed at `bottom/right: 1rem`, `floating-action` z-index. The article reserves `padding-bottom: 5rem` on mobile so the button never covers the last lines, and the button hides while the reader scrolls down.

### Status badges
`status-badge` plus a status surface (see Colors). Text is always the status name ("Mitigated", "Occurred"), optionally with an SVG glyph. Never colour alone, never an emoji.

## Do's and Don'ts

### Do
- **Do** read tokens from `src/styles/global.css` semantic variables; expose new ones to Tailwind via `@theme`.
- **Do** make the evidence (constraint, decision, outcome, number) the focal point of every section.
- **Do** use `--color-accent-foreground` for anything placed on the accent.
- **Do** keep every interactive target at least 44px and every text node at least 12px.
- **Do** balance headings and keep prose at 68–74ch.
- **Do** test every new UI in both themes at 390px and 1440px, with keyboard only, and with axe.
- **Do** let each route's own evidence lead its first viewport (archive count, case index, brief form) instead of re-using one hero template.

### Don't
- **Don't** use Tailwind default palette classes (`gray-*`, `slate-*`, `red-*`, `green-*` …), `bg-white`, `text-white` or raw hex in components.
- **Don't** use emoji or Unicode glyphs as interface icons. Content prose may quote them; UI may not.
- **Don't** put white text on amber, or more than one filled accent element in a single control group.
- **Don't** add thick side rails, gradient text, decorative glows, or new background gradients.
- **Don't** create a new font size, radius, breakpoint, duration or z-index. Extend this file first.
- **Don't** animate layout properties or use `transition: all`.
- **Don't** invent testimonials, metrics, clients or outcomes to fill space (PRODUCT.md).
- **Don't** reintroduce alternate themes (retro, minimalist, monochrome …). The system has exactly two inks.

## Iteration Guide

For agents and humans editing UI. This follows the "Iteration Guide" pattern from `awesome-design-md`.

1. **Name the component token first** (`record-card`, `evidence-island`, `tab-selected`), then write code.
2. **Pick the surface step** (canvas → surface-1 → surface-2) before picking any colour.
3. **Audit the accent.** Count accent-filled elements in the viewport; there should be one primary action plus active and focus states only.
4. **Audit the ramp.** Every `font-size` must be one of the nine ramp tokens; nothing is below 12px.
5. **Audit the ink pairing.** Switch the theme. If anything glows white in dark mode or turns grey-lavender on paper, a raw colour slipped in.
6. **Audit the semantics.** Every toggle or tab has `aria-pressed`/`aria-selected`; every modal is a `<dialog>`; every icon is `aria-hidden` with meaning in text.
7. **Run the gates:** `impeccable detect --json <files>`, `bun run test:unit`, `bunx playwright test tests/accessibility.spec.ts --project=chromium`.

## Agent Quick Reference

- **Canvas:** Ink `#171a2f` / Paper `#f6f3ea`. **Card:** `#222640` / `#fffaf0`.
- **Primary CTA:** Amber `#ffcc68` with ink text `#171a2f` / Rust `#8d3d1f` with paper text `#fffaf0`.
- **Headings:** `#f6f7ff` / `#121827`. **Body:** `#c8cbe8` / `#364057`. **Meta:** `#9aa1c4` / `#5b6376`.
- **Hairline:** `#343a5f` / `#ddd3c2`. **Control border:** `#717aa3` / `#857a69`.
- **Status:** success `#a8e6b8`/`#176b3a`, danger `#ff6b6b`/`#b42318`, info `#9cc7ff`/`#1f5c99`.
- **Type:** Mulish 800 headlines (−0.02 to −0.03em), Mulish 400 body, Source Code Pro 600 uppercase 0.75rem labels.
- **Shape:** 6px controls, 12px cards and islands, 16px dialogs, pill chips. 2px accent focus ring at a 2px offset.

*Example prompt:* "Create an evidence-island on surface-1 (`#222640`) with a 1px `#343a5f` border and 12px radius. Title in Mulish 700 1.25rem `#f6f7ff`. A tablist of four 44px tabs: unselected `#b4bad8` text on transparent; selected amber `#ffcc68` fill with `#171a2f` text and `aria-selected=true`. The body uses status badges (pill, label type) with text labels. In the light theme, swap to the paper column of the table."

## Known Gaps

- **Values marked *(changed)*** (muted ink in both themes, dark danger, new input-border, info and surface-2) are proposals computed for WCAG AA. They are not yet in production CSS.
- **Source Code Pro is not self-hosted yet.** Until it is, mono metrics vary by OS.
- **Ask Piyush** (`src/styles/ask.css`) has its own density and composer styles. It needs a short Operate-mode addendum once the cards mode (ADR-0005) settles.
- **WebKit/Safari** rendering of `text-wrap: balance`, `closedby="any"` and scroll-driven parallax is unverified locally.
- The **social-card renderer** uses Inter (`src/utils/social-card-renderer.ts`). That is an intentional raster exception, outside the web UI system.

## How this proposal was derived

- **Incumbent truth:** `/DESIGN.md`, `/PRODUCT.md`, `.impeccable/surfaces/src-pages-blog-slug-astro.md`, `src/styles/global.css`, computed styles from 80 rendered page loads.
- **`nextlevelbuilder/ui-ux-pro-max-skill`:**
  - **Adopted:** its priority order (accessibility and touch first); its pre-delivery checklist (no emoji icons, 4.5:1 contrast, 44px targets, 150–300ms state transitions, reduced motion, semantic colour tokens, test at 375/768/1024/1440); and its anti-patterns ("text < 12px", "raw hex in components", "one duration for every transition", "overloaded nav", "animating width/height").
  - **Rejected:** its auto-generated design system for "developer portfolio technical blog editorial dark" (Dark Mode OLED, green `#22C55E` accent, JetBrains Mono + IBM Plex Sans, FAQ/docs landing pattern). It would replace a coherent, product-specific identity with a category default, and impeccable's rule is that refinement preserves the incumbent world.
- **`VoltAgent/awesome-design-md`** (Linear, Vercel, The Verge, Wired, Stripe, Ghost):
  - **Adopted:** the format. Machine-readable YAML tokens with component variants as sibling keys, eight canonical sections, a breakpoints / touch targets / collapsing-strategy block, an Iteration Guide, a quick colour reference with an example prompt, and a Known Gaps section.
  - **Adopted from Linear:** the "single chromatic accent used only for brand mark, primary CTA, focus ring, link emphasis" discipline and the surface ladder.
  - **Adopted from The Verge:** mono uppercase labels are a voice element only when tracked consistently.

## Migrating from the current `/DESIGN.md`

1. Review this file and edit any *(changed)* values you disagree with.
2. Replace `/DESIGN.md` with this content: change `id` back to `visual-design` and drop the "proposal" banner.
3. Update `.impeccable/design.json` (the sidecar) via `$impeccable document` so the detector reads the new ramp, radii and colours.
4. Implement the tokens in `src/styles/global.css` `@theme` (one PR), then migrate the components following the order in the audit.
