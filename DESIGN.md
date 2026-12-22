# Design System: PiyushMehta.com

**Direction:** Quiet Technical Journal — a left-aligned engineering record and personal writing site, never a SaaS landing page or dashboard. Tokens live in `src/styles/themes.css` and `src/styles/tokens.css`, switched via `data-theme="light"` (default) and `data-theme="dark"`.

## Palette

| Role | Light (`data-theme="light"`, default) | Dark (`data-theme="dark"`) |
|---|---|---|
| Canvas (`--color-bg`) | `#f6f3ea` | `#141413` |
| Raised surface (`--color-surface-raised`) | `#fffaf0` | `#1c1c1a` |
| Sunken surface (`--color-surface-sunken`) | `#ece5d5` | `#0e0e0d` |
| Hairline border (`--color-card-border`) | `#dcd2c0` | `#2c2b28` |
| Primary text (`--color-text-primary`) | `#14171f` | `#f3f1ec` |
| Secondary text (`--color-text-secondary`) | `#4a5365` | `#b5b1a8` |
| Muted metadata (`--color-text-muted`) | `#646c7d` | `#8c887f` |
| Accent (`--color-accent`) | `#8d3d1f` | `#e4a853` |
| Accent ink (`--color-accent-foreground`) | `#fffaf0` | `#141413` |

Use `--color-success`, `--color-danger`, `--color-info`, and their `-tint` tokens for status.

## Typography

- **Sans (`--font-sans`):** `Muli` at calm weights (`600–700` for headings, `400` for body, `1.08` display line-height, `1.65` prose line-height).
- **Mono (`--font-mono`):** `Source Code Pro` strictly for code, timestamps, and technical metadata.
- **Minimum size:** `13px` (`--text-xs`) for metadata and `14px` (`0.875rem`) for links and body copy.

## Surfaces, Borders & Motion

- **Flat surfaces:** `1px solid var(--color-card-border)` borders and subtle tonal contrast (`--color-bg` vs `--color-surface-raised`) instead of drop shadows or gradients.
- **Radii & targets:** `6px` controls (`min-height: 44px`), `8px–10px` cards/media, visible `2px` `--color-accent` `:focus-visible` outline.
- **Motion:** Simple CSS hover/focus transitions only; no scroll-reveal JS, parallax, or navbar slide-ins.
