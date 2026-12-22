# Design System: PiyushMehta.com

**Direction:** Evidence Ledger — a left-aligned engineering record and technical journal, never a SaaS landing page or dashboard. Machine-readable tokens live in `.impeccable/design.json` and `src/styles/themes.css`.

## Palette (Two-Ink Rule)

| Role | Dark (`professional-dark`) | Light (`professional-light`) |
|---|---|---|
| Canvas (`--color-bg`) | `#171a2f` | `#f6f3ea` |
| Raised surface (`--color-surface-raised`) | `#222640` | `#fffaf0` |
| Sunken surface (`--color-surface-sunken`) | `#0f1221` | `#efe8da` |
| Hairline border (`--color-card-border`) | `#343a5f` | `#ddd3c2` |
| Primary text (`--color-text-primary`) | `#f6f7ff` | `#121827` |
| Secondary text (`--color-text-secondary`) | `#b4bad8` | `#4b5871` |
| Muted metadata (`--color-text-muted`) | `#8f96ba` | `#656d80` |
| Accent (`--color-accent`) | `#ffcc68` | `#8d3d1f` |
| Accent ink (`--color-accent-foreground`) | `#171a2f` | `#fffaf0` |

Use `--color-success`, `--color-danger`, `--color-info`, and their `-tint` tokens for status. Never hardcode raw Tailwind palette colors (`bg-blue-500/10`, `text-blue-600`, etc.).

## Typography

- **Sans (`--font-sans`):** `Muli` for display (`clamp(3rem, 5vw, 5rem)`), headings, and body (`1rem`, `line-height: 1.625`, `68–74ch` prose measure).
- **Mono (`--font-mono`):** `Source Code Pro` strictly for code, timestamps, counts, status labels, and measured technical metadata.
- **Minimum size:** `13px` (`--text-xs`) for labels and `14px` (`0.875rem`) for links and sentences.

## Surfaces, Borders & Layout

- **Flat surfaces:** Use `1px solid var(--color-card-border)` hairlines and tonal separation (`--color-bg` vs `--color-surface-raised`) instead of drop shadows or gradients.
- **Radii & targets:** `6px` controls (`min-height: 44px`), `8px` panels/cards, `12px` major containers; visible `2px` `--color-accent` `:focus-visible` outline.
- **Layout:** Left-aligned editorial hierarchy (`1120px` shell, `1552px` homepage ledger exception, `784px` reading focus).
- **Motion:** Brief opacity/transform transitions honoring `prefers-reduced-motion`; never animate layout properties or use bounce/spring overshoot.

## Explicit Bans

- Zero decorative background or card gradients (`linear-gradient`, `radial-gradient` ambient washes).
- Zero glowing `box-shadow` halos or heavy card drop shadows.
- Zero gradient heading text (`background-clip: text`).
- Zero unnecessary `backdrop-filter` / `backdrop-blur` glassmorphism.
- Zero centered SaaS heroes over 3-column icon-in-tinted-circle feature grids.
- Zero decorative UI emojis (use clean monochrome SVGs only where they aid scanning).
- Zero thick colored `border-left` / `border-right` stripe rails on cards or callouts.
- Zero buzzword marketing copy; state what a control or panel does directly.
