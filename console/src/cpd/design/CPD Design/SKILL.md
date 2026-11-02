---
name: "TraeWork Design System"
---

# TraeWork Design System

## Library Layout

```
TraeWork/
├── colors_and_type.css    # Authoritative token source (Light default + Dark override) + compatibility aliases
├── css.json          # Machine-readable token projection
├── components.css       # Stable atoms + component definitions from preview marker blocks
├── library-consumption.json  # Downstream consumption contract
├── uikit-plan.json      # Component whitelist + UIKit screen blueprint
├── assets/icons/       # Canonical bundled SVG icons
├── components/        # Component contracts with token, DOM, asset, and provenance metadata
├── preview/          # Component preview pages
└── ui_kits/          # Page-level Light/Dark showcases
```

## Source Boundary

This skill operates on the files shipped in this TraeWork package. Do not assume access to original Figma, product, or upstream design-source evidence unless the user explicitly provides it. Current component contracts use `sourceKind: "preview-contract"` and medium confidence, so treat preview pages, `components.css`, and component JSON as the executable contract, not as proof of original design intent.

## Required Consumption Order

1. Read `README.md` first for package scope, known limitations, and authoring rules.
2. Read `library-consumption.json` to choose the correct layer for the task.
3. Read `uikit-plan.json` for the current component whitelist and UIKit blueprint.
4. Read `colors_and_type.css` and `css.json` for tokens.
5. Read `components/index.json` and `components/{slug}.json` for component relationships.
6. Read `components.css` and the closest `preview/component-*.html` for reusable markup.
7. Use `ui_kits/*/index.html` only as page-level showcase evidence, not as a production page template.

## Design Principles

- Dual theme (Light + Dark): Light is the default (no `data-theme` attribute on `<html>`); Dark is enabled by setting `data-theme="dark"`. Switch themes by overriding semantic color tokens only — never hardcode colors or branch component CSS per theme.
- Token-first: every color, radius, spacing, and typography choice must resolve to the existing TraeWork tokens or component classes.
- Quiet by default: neutral surfaces, restrained borders, and typography carry the page hierarchy. The primary button (`.ds-btn--primary`) is the only element that routinely carries brand purple; every other color appears only when an action or status truly needs it.
- Type-first, decoration-last: solve hierarchy with copy, layout, font size, weight, and spacing before adding icons or illustrations.
- Keep the product baseline at `body-base` (`14px / 20px`). Smaller text is reserved for existing micro or dense primitives only.
- Use one locale per screen. If the prompt does not explicitly request Chinese, default to English copy.

## Brand Essentials

- Theme scope: Light + Dark. The default surface tokens resolve to Light; the `[data-theme="dark"]` block in `colors_and_type.css` re-points the same semantic tokens to the dark palette.
- Brand accent (also the primary-button color): `--bg-brand`.
- Page surface: `--bg-base-default`.
- Card / panel surface: `--bg-base-secondary`.
- Body baseline: `--body-base-font-size`, `--body-base-line-height`.
- Default container radius: `--radius-8`; default card/dialog radius: `--radius-12`.
- Metric display numbers use `--font-family-metric`; compact numeric values use `--code-editor-font-family`.

## Corner (Radius) Discipline

Corners carry the "professional vs. 拼凑" signal. Enforce exactly three radius tiers with a minimum 4px step between tiers; never mix ad hoc radii on one screen.

| Tier | Use | Token | px |
|---|---|---|---|
| Large / soft | Cards, dialogs, modals, panels | `--radius-12` | 12 |
| Standard | Buttons, inputs, chips, containers, popovers | `--radius-8` | 8 |
| Compact | Tags and small controls | `--radius-4`..`--radius-6` | 4-6 |
| Circular | Avatars, status dots, pills | `--radius-full` | 999 |

- `--radius-16 / 20 / 24 / 32` are reserved for exceptional oversized surfaces (e.g. hero panels) and must be documented per component; do not use them on routine atoms.
- Soft/hard pairing: large blocks stay rounded and quiet; small controls stay crisp. Never make a card sharper than its child button.
- The library ships no cut/chamfered corners. If a screen introduces chamfers, keep the cut position, angle, and size identical across every instance of a component type.

### Pre-ship Corner Checklist

Shrink the rendered preview and verify at a glance:
1. Are there only three radius steps on screen?
2. Do same-level borders share identical width and alpha?
3. Are any chamfer cuts position/angle/size consistent?
4. Do large blocks read softer than small controls (soft/hard contrast present)?

## Token And Color Discipline

- Do not hardcode new palettes, raw status hues, or ad hoc alpha overlays. Use the semantic tokens in `colors_and_type.css`.
- Brand purple is the primary-action color: `.ds-btn--primary` uses `--bg-brand` directly (the former `.ds-btn--brand` variant has been merged into primary). Beyond the primary button and **navigation selected states**, brand color remains scarce — do not use it for generic hover rows, inactive borders, or decorative fills.
- Interactive neutral states should move through the overlay ladder: default surface, `--bg-overlay-l1`, `--bg-overlay-l2`, then `--bg-overlay-l3` for pressed or selected states.
- Status colors are semantic. Use `--status-*-default` and matching `--status-*-surface-*` only for actual info, success, warning, alert, or error meaning.
- When a token already encodes alpha, do not add extra `opacity` on top of it.

## Compatibility Contract

Standard variables remain available and must not be removed without a breaking-change note:

- `--radius-2 / 4 / 6 / 8 / 10 / 12 / 16 / 20 / 24 / 32`
- `--radius-xs / sm / md / lg / xl`
- `--color-*`
- `--bg-layout-1`, `--bg-layout-2`, `--border-1`
- `--brand-green-*`
- `--brand-1..4`

The alias values intentionally resolve to the new Light-mode visual system.

## Layout And Surface Discipline

- Surface model — grey canvas, white content: the page canvas (`body` background, sidebar, topbar) uses `--bg-base-secondary`; every content surface (`.ds-card`, panels, table containers, sticky table headers, inputs, selects, pagination items) uses `--bg-base-default` (white) and floats on the canvas, differentiated by the standard 1px `--border-neutral-l1` border. Content must be white-on-grey — never grey cards stacked on a white page.
- Dark surface model — canvas deepest, surfaces rise: under `[data-theme="dark"]` the page canvas (`html, body`) uses `--bg-base-secondary` (#0E0E11, the darkest), content surfaces (`.ds-card`, etc.) use `--bg-base-default` (#18181B, one step up), and floating overlays (menus, popovers, dialogs) use `--bg-menu` / `--bg-white` (#202024+). Borders use white-alpha (`--border-neutral-l1..l3` = rgba(255,255,255,.10/.14/.24)). The "white card on grey canvas" separation is preserved, only inverted in luminance — never stack same-luminance surfaces with no border between them.
- Theme switching is a pure token override: the `[data-theme="dark"]` block in `colors_and_type.css` re-points every semantic color token (bg / text / icon / border / brand / status / code / viz) to its dark value; `components.css` and the radius / spacer / font tokens are never touched. Pages opt in by setting the attribute on `<html>` (e.g. via a toggle that persists to `localStorage`); omit the attribute for Light.
- Design every page for both themes, not just Light: never hardcode a color or assume a fixed background luminance (do not write `background:#fff` / `color:#333`; resolve to `--bg-base-*` / `--text-*` tokens so the surface inverts correctly in Dark). Icons and inline graphics must use `currentColor` to follow text color automatically. Validate each new page or component in **both** Light and Dark before shipping (visual walk-through or screenshot); check contrast, focus rings, shadows, and any embedded images / third-party widgets that may not invert.
- Floating menus use `--bg-menu`; decorative greys inside white cards (progress tracks, disabled fills) may still use `--bg-overlay-*`. Do not nest filled surfaces: one white surface per card, internal separation via dividers and spacing.
- Page padding defaults to `--spacer-32` on desktop and `--spacer-16` on mobile.
- Inter-container gaps must breathe: use at least `--spacer-16` between related cards, `--spacer-24` between different card groups, `--spacer-32` between page sections, and `--spacer-48` between major regions.
- Do not use `--spacer-4`, `--spacer-6`, or `--spacer-8` as the gap between containers. Those are for icon-label pairs, inline controls, and tight row internals.
- Avoid nested bordered or filled containers. Do not put `.ds-card` inside `.ds-card`; use a single surface with internal dividers and spacing.

## App Shell / Sidebar Discipline

- The sidebar is a first-class layout region, not just a nav strip. It obeys the same three-tier radius and 1px-border discipline as the rest of the system.
- Width tokens (theme-stable): `--layout-sidebar` (240px), `--layout-sidebar-collapsed` (72px rail), `--layout-sidebar-min/max` (200–300px drag range). Drive shell height with flex; pin the footer by giving the sidebar mount `display: flex` and making the scroll area the only scrolling child (otherwise long lists push the footer out of view).
- Interactive rows (nav items, session/project rows, footer user row) share ONE primitive: height `--nav-item-h` (32px), `border-radius: var(--radius-8)`, horizontal padding `0 var(--sb-item-pad-x)` (10px), icon↔text gap `var(--sb-item-gap)` (8px), font `--body-base-font-size`, color `--text-default`. Do not vary row height or radius across row types.
- Group-head rows carry three things: a title (left), an optional count (nested INSIDE the title label, `color: inherit`, format `(n)`), and an optional action group (pushed right via `margin-left:auto`). No icon before the title.
- State matrix: hover → `--bg-overlay-l1`; selected → `--bg-overlay-l2` + `font-weight: 500`. Brand purple appears ONLY on the primary CTA (e.g. "新建对话"); never on hover/selected rows.
- Icons follow Iconography: `lucide-react` first, `currentColor`, 16px for row-primary icons and 14px for trailing status/action icons.
- Accessibility: icon-only buttons need `aria-label`; decorative icons `aria-hidden="true"`; focus ring 2px `--border-brand`, never removed; respect `prefers-reduced-motion`.
- Canvas follows the grey-canvas / white-content rule too: the sidebar and the main canvas both use `--bg-base-secondary` (grey); content surfaces use `--bg-base-default` (white). Do not use a white canvas (`#FFFFFF`) for the sidebar or page — the system is grey-canvas / white-content only, with no white-canvas variant.

## Card Discipline (Tiers And Elevation)

Cards are the primary content container. Pick a tier by information density, not by taste.

- **Tiers** (chosen by how much the card must hold):
 - **A — aggregate / large**: one card explains a category (tool set, skill group). 44px icon tile (same height as title + subtitle) + 16px/600 title + 12px single-line subtitle + ≤4 list items (optional right-aligned tertiary counts) + **description block (max 3 lines, NO min-height, placed between the list and the footer)** + single footer action. **Fixed height 280px.**
 - **B — entity / medium**: one concrete object (provider, skill, app, plugin), with an optional extra 12px/tertiary sub-line under the description (e.g. auth method). 44px tile + 14px/600 name + 12px single-line description + footer count + ≤2 actions. Height 178px. Default tier for settings-style pages. Must occupy its OWN grid.
 - **C — compact / nav**: name + one line of description + a trailing slot on the right. The slot has three variants sharing ONE position: **ok check `--ok`** and **icon action `--act`** fill the full **38×38**; the **text badge `--tag`** is a **20px-tall, auto-width** soft-background label at 12px (NOT a 38×38 square) — only one variant is used at a time. 44px tile + 14px/600 name. Height 72px. 16px grid gap. The only compact tier.
 - **D — marketplace / store card**: install / add scenarios (skill, plugin, template marketplaces). Header row = 44px tile (same height as title + subtitle) + 16px/600 title + 12px single-line subtitle (source · usage count, tertiary, **optionally with ≤1 tag badge**, **no tooltip on hover by default**) + a top-right **"…" icon** (hover / focus opens an action menu, ≤2 items); below the header a full-width description block (12px + secondary, **max 3 lines, no `min-height`**, clamped with ellipsis beyond 3 lines; hovering the description reveals the full text via the global tooltip). Height is **fixed at 145px** (description max 3 lines, clamped beyond). Must occupy its OWN grid.
- **Surface**: background `--bg-base-default`, `border: 1px solid var(--border-neutral-l1)`, `border-radius: var(--radius-12)`. One surface per card; express internal structure with dividers (`inset 0 1px 0 var(--border-neutral-l1)`) and spacing, never a nested `.ds-card`.
- **Radius pairing**: card radius (12) must exceed inner control radius (8) — never make a card sharper than its button.
- **Elevation — flat at rest, micro-lift on hover (registered system deviation)**: cards are flat at rest (`box-shadow: none`); do NOT add resting shadows. On `:hover` / `:focus-visible`, add `--shadow-card-hover` (Y≤2px, blur≤12px, α≤.10, ≤120ms) AND deepen the border to `--border-neutral-l3`. No tier may change `background-color` on hover. All tiers share ONE hover shadow — do not grade it by tier. Selected and loading states stay flat (`box-shadow: none`); only transient hover may lift.
- **Selected**: `--bg-overlay-l2` + `font-weight: 500`, neutral — never brand purple.
- **Disabled**: `opacity: 0.4` + `pointer-events: none`, hover removed.
- **States preserve size**: hover / selected / disabled must not shift geometry.
- **Header metrics discipline (icon equals title + subtitle height, shared by every tier)**: every card header follows one formula — **title line-height 20px + gap 4px + subtitle line-height 20px = a 44px header text block**. Titles and subtitles are ALWAYS **single-line with ellipsis** (`white-space: nowrap` + `overflow: hidden` + `text-overflow: ellipsis`); wrapping to two lines and inflating the block is forbidden. The icon tile is a **44×44 square · r8**, the SAME height as the header text block, with a **20px** inner glyph — one identical number across all four tiers, never graded per tier. Subtitle tags / state badges (dot + label) live inside the subtitle's **flex row** (`.subtitle{display:flex;align-items:center;gap:6px;line-height:20px;height:20px}`, with the copy wrapped in an ellipsisable `.sub-text`) so they can never push the line box past the pinned 20px.
- **Unified spacing & type standard (all tiers)**: ① Padding is uniformly `--spacer-16` (16px); A/B/D use 16px on all sides, C are fixed-height 72px nav rows with 16px horizontal padding and vertical centering. ② Title: A/D `16px/600`, B/C `14px/600` (always 600 weight — no more intermediate 13px values). ③ Description: `12px` + `--text-secondary`; secondary / count `--text-tertiary`. ④ Description size is 12px across every tier, no per-tier variation.
- **Description discipline (A / D tiers)**: the description is a STANDALONE block (A: between the body list and the footer; D: full-width below the header). Only the **upper bound is fixed at 3 lines** (`display:-webkit-box` + `-webkit-line-clamp:3` + `overflow:hidden`); **never set `min-height` or reserve line height** — short copy must not inflate the card (all four tier heights are locked). Longer copy is clamped at 3 lines with an ellipsis. On hovering the description, reveal the full text in a tooltip (CSS `::after` + `attr(data-tip)`, themed with `--bg-menu` / `--border-neutral-l3` / `--shadow-card-hover` so it inverts correctly in Dark). Scope this to the **A / D tiers** — B / C tiers keep single-line descriptions.
- **Subtitle tooltip discipline (all tiers)**: card subtitles do NOT show a tooltip by default — not even when clipped by `text-overflow: ellipsis`. Subtitles only carry auxiliary info (source, count, state), so a popover there is noise; only the description block (A-tier description / D-tier 3-line description) reveals full text on hover, and only when it is ACTUALLY clamped. Implementation: the global tooltip hit-test carries a subtitle blocklist (`.subtitle` / `.ds-card__subtitle`) and skips matches; `data-tip` remains an explicit opt-in that OVERRIDES the blocklist. Paired truncation test: an element counts as truncated ONLY when it has `overflow: hidden / clip` AND its content actually overflows; elements with `overflow: visible` never count, because an absolutely positioned popover (the "…" menu) inflates an ancestor's `scrollHeight` — treating visible overflow as truncation makes hovering a card header pop a blob of "title + subtitle" glued together.
- **Icons**: `lucide-react` only, `currentColor`; tile **44×44 across all tiers** (A/B/C/D share one value), inner glyph **20px across all tiers** — equal to the 44px header text block, see "Header metrics discipline".
- **Grid**: **all four tiers use a FIXED column count** (no `auto-fill`, **no minimum card width** — card width comes from the column count, never `minmax(min,...)`): A `repeat(2, minmax(0,1fr))`, B `repeat(3, minmax(0,1fr))`, C `repeat(3, minmax(0,1fr))`, D `repeat(3, minmax(0,1fr))`, all gap 16. Breakpoints: A ≤760px→1 col; B ≤960px→2 cols, ≤640px→1 col; C/D ≤1000px→2 cols, ≤680px→1 col. `align-items: stretch` keeps a row equal-height. Same grid = same tier; C may share a grid.
- **Mixing rule (single judge)**: cards share a grid only if their height is identical. B is the sole medium tier (178px) and occupies its own grid; C is the 72px compact nav row and occupies its own grid; D is fixed at 145px and occupies its own grid (3 cards per row).

## Composite Pattern Discipline (Filter Bars)

`.ds-card`, `.ds-input`, and `.ds-btn` are atoms; the system ships no composite layouts, so follow these mandatory patterns when composing them.

### No Redundant Section Titles
- Do not add explanatory titles above filter bars, table cards, or stat-card rows inside a page module (e.g. "查询条件" above a filter card, "项目列表" above a table card). The content itself identifies the region.
- A page carries exactly one page-level heading; every internal region stays untitled unless the user explicitly requests a title for it.

### Filter / Search Bars
- Filter bars are compact single-row compositions: each field is `label + control` inline on one baseline, hosted in a `.ds-card` with `--spacer-12..16` padding.
- Do not stack labels above controls inside filter bars; stacked-label layout is reserved for full forms and dialogs.
- Field label uses `body-sm` in `--text-tertiary` with `white-space: nowrap`; each control flexes to a `150px+` min width; actions (reset / query / primary) right-align via `margin-left: auto`.
- If fields exceed one row, wrap with `--spacer-12` row gap and keep the actions block on the last row.

### Form Fields & Data Entry
- Label placement consistency: field labels sit on the LEFT of the control, inline on one baseline (matching the filter-bar rule). If a screen must move labels ABOVE controls (e.g. very long copy or English locale), the entire system switches together — never mix left and top labels within one page or across the product.
- Field help text: keep short hints (under one sentence) BELOW the control as helper text; use an info icon or `.ds-tooltip` for longer descriptions. Do not stuff explanations into the label. When the user opts out of placeholders, prefer below-control helper text over placeholder text.
- Truncated text must reveal full content on hover: any text showing an ellipsis (single-line `text-overflow:ellipsis` or multi-line `-webkit-line-clamp`) must expose its full content on hover. **Only show the overlay when the text is actually clipped** — never pop one for text that fits. Implement with a global auto-detect tooltip (e.g. `.ds-tip-float`) that prefers a `data-tip` string and falls back to the element's full text; style it with design tokens (`--bg-tooltip` + `--border` / `-neutral-l3`, auto-inverted in dark), no bespoke styling.
- Select vs. radio: use `.ds-select` when options exceed 5; use `.ds-radio` for 2–5 mutually exclusive options that benefit from side-by-side comparison. Sort options by business logic and keep labels complete.
- Checkbox: use `.ds-check` for multi-select sets that pair with a submit action. A single checkbox expressing a two-state on/off toggle is semantically a switch — use `.ds-switch` instead.
- Switch: `.ds-switch` applies its state change immediately on toggle — do not pair it with a save/submit button. Its inline label must name the opposite pair clearly (e.g. 启用/禁用, 允许/不允许).
- Clear affordance: value-bearing text and selection inputs must show a one-click clear control when non-empty and enabled. Use the `close-small.svg` asset as a `currentColor` adornment on the control's right; clearing returns the field to its empty state. Hide the clear control when the field is empty or disabled.
- Validation states: input/select controls share one validation visual language — `.ds-input.is-error` (already shipped) marks an error; when a warning tier is needed, add a documented `.ds-input.is-warning` that mirrors the error style using the warning status tokens. Never convey validation through brand color or placeholder text.

## Typography And Data

- Use typography tokens as complete sets: family, size, line-height, weight, and letter-spacing should come from the same text style.
- Body copy, controls, list rows, table cells, form labels, helper text, tags, and chips default to `body-base` unless an existing component defines a denser style.
- Compact numeric values, counts, IDs, table numbers, chart axes, code, and keyboard hints use `--code-editor-font-family` with tabular figures.
- Large KPI, scorecard, analytics, revenue, usage, and conversion display numbers use `--font-family-metric`, not mono.
- Hero and marketing display text is typeset content, not data; do not apply mono or numeric utility styles to it.

## Components

Use these classes as the stable component API:

| Group | Classes |
|---|---|
| Action | `.ds-btn`, `.ds-btn-group` |
| Form | `.ds-input`, `.ds-textarea`, `.ds-select`, `.ds-check`, `.ds-radio`, `.ds-switch`, `.ds-slider` |
| Display | `.ds-card`, `.ds-tag`, `.ds-avatar`, `.ds-table`, `.ds-progress`, `.ds-code`, `.ds-kbd` |
| Navigation | `.ds-tabs`, `.ds-breadcrumb`, `.ds-pagination`, `.ds-menu` |
| Overlay | `.ds-dialog`, `.ds-popover` |
| Feedback | `.ds-notif`, `.ds-alert`, `.ds-skeleton` |

The component inventory is TraeWork-specific. Do not add or infer components solely to match another design-system package; extend only when the TraeWork source evidence requires it.

## Iconography

Icon dimensions refer to rendered width and height, regardless of the SVG `viewBox`.

- Prefer `lucide-react` as the first icon source in React UIs: search its catalog before reaching for anything else. If no suitable glyph exists, author one that follows the Iconography rules below (single-color, `currentColor` mask, correct size tier), preferring SVG; newly authored icons may be committed to `assets/icons/` for reuse. Do not use emoji icons, icon fonts, or CDN icon packs.
- Functional monochrome icons should use local SVG assets from `assets/icons/` with reserved dimensions and decorative `aria-hidden="true"` when paired with visible text. Inside token-colored controls such as `.ds-btn`, prefer `currentColor` CSS masks with verified local URLs so icons inherit the button variant color in direct `file://` previews. Resolve `--icon-url` paths against the CSS rule that consumes them: `components.css` for shared component rules, or the page file for page-local rules. Use `<img>` for multi-color brand artwork.
- Preserve SVG geometry, viewBox, fill/stroke model, and visual proportions. Do not rewrite paths, normalize strokes, or hand-draw replacement glyphs.
- Default icons must render at `16px` by `16px`.
- Compact icons may render at `14px` by `14px` in dense controls, menus, input adornments, tags, and other tight UI rows.
- Large supporting icons may render at `24px` by `24px` on copy-led pages or cards where the icon is used as a stronger visual anchor.
- Do not introduce other icon sizes unless the component explicitly requires an exception and the exception is documented with the component.
- Every icon placeholder must reserve its final width and height before the asset loads to avoid layout shift.
- Do not mix icon sources or visual styles in a single view.
- If an icon is missing from both lucide-react and your authored set, prefer text, a semantically close existing glyph, or remove the icon — do not substitute an inconsistent external glyph.

### Icon Inventory (used in the demo pages)

The inline SVGs in the demo page (`cards-tiers.html` — the A/B/C/D tier example) are all lucide-equivalent paths. Registered below so React projects can align by `import { X } from 'lucide-react'`. Every icon is monochrome, `currentColor` mask, lucide 24×24 stroke style; tile size unified at 44x44 across all tiers, end-slot small icons 18px.

| Semantic (zh) | lucide name | Used in demo page | tile size | color |
|---|---|---|---|---|
| Theme · Moon | `Moon` | Topbar theme toggle (dark state) | 16px | currentColor |
| Theme · Sun | `Sun` | Topbar theme toggle (light state) | 16px | currentColor |
| Layers / stack | `Layers` | A-tier "组件库" | 44×44 | brand purple / currentColor |
| Book / docs | `BookOpen` | A-tier "技能包" | 44×44 | success green `--status-success-default` |
| Database | `Database` | B tier "PostgreSQL" | 44×44 | currentColor |
| Cloud upload | `CloudUpload` | B tier "对象存储 OSS" | 44×44 | primary `--status-primary-default` |
| Lock | `Lock` | B tier "GitHub OAuth" | 44×44 | currentColor |
| Check circle | `CircleCheck` (check-circle) | B tier "企业微信" | 44×44 | success green `--status-success-default` |
| Grid | `Grid` | C tier "工作台" | 44×44 | currentColor |
| Panel / top divider | `PanelTop` | C tier "项目空间" (selected) | 44×44 | currentColor |
| Document | `FileText` | C tier "需求文档" | 44×44 | currentColor |
| Clock | `Clock` | C tier "定时任务" | 44×44 | currentColor |
| Settings / gear | `Settings` | C tier "系统设置" | 44×44 | currentColor |
| Check | `Check` | C tier "需求文档" end-slot (locked badge) | 18px | currentColor |
| Plus | `Plus` | C tier "定时任务" end-slot (single action) | 18px | currentColor |
| Presentation | `Presentation` | D tier "归藏PPT技能" | 44×44 | currentColor |
| Bar chart | `BarChart3` | D tier "数据看板技能" | 44×44 | currentColor |

> Rule: in React projects import all of the above from `lucide-react` — do not hand-author inline SVG. If lucide lacks a glyph for some scenario, author an SVG per the Iconography rules above and commit it to `assets/icons/`; never pull in a second icon library.

## Component Usage Rules

- Compose new UI from `.ds-*` primitives before adding page-local styles.
- Use `.ds-btn--primary` (brand purple) for primary actions and keep their number restrained; if two actions have equal weight, demote both to Secondary / Tertiary neutral variants.
- **Button text must stay horizontal — never vertical (king_2026 addition, 2026-10-26)**: the label of any button (including icon+text and top-bar action buttons) must render as a single horizontal line, never wrapping into a vertical "one-character-per-line" stack. Enforce with `.ds-btn{ white-space: nowrap; }` plus `flex: none` (so it is not squeezed by a parent flex layout into wrapping); if the label is too long, shorten the copy or switch to an icon-only button rather than letting it stack.
- **Form label and control are horizontal by default (king_2026 addition, 2026-10-26)**: for any form / settings item, the "label + control" pair (control = input, select, switch, textarea, etc.) sits on one row by default — label on the left (right-aligned against the control), control takes the remaining width (`flex:1`), and label and control are vertically centered on that row (not top-aligned). Vertical stacking (label above, control below) is **only allowed when the user explicitly asks for it**; never default to vertical label/control placement in any scenario. Reference: `.field{display:flex;align-items:center;gap:12px} .field > .label{flex:none;width:92px;text-align:right} .field > input,.field > textarea{flex:1}`. (Canonical demo: the edit drawer in `ai-assistant-skills/index.html`. Note: that drawer's vertical label/control layout is a user-requested exception — the horizontal default remains defined by the reference code in this rule.)

- **Card descriptions are capped at 3 lines (king_2026 revision 2026-10-28; previously "locked to 3 lines")**: every card's description text (`.skill-desc`, etc.) is **clamped to at most 3 lines and no longer reserves 3 lines of height** — when longer, the overflow is clipped with a trailing ellipsis `…` (the card never grows unbounded); when shorter it **does NOT pad out to 3 lines** — all four tier heights are locked, so the card never inflates with copy. Implement with the `-webkit-box` multi-line clamp combo only: `display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden;` — **do NOT add `min-height`** (the old `min-height:60px` for 13px/1.55 line-height is removed). (Demo: `.skill-desc` in `ai-assistant-skills/index.html`, which shows both a short description card under 3 lines and a long one exceeding 3 lines.)
- Form focus uses contrast and neutral overlays, not brand glow or decorative rings.
- Cards use surface tint and borders for elevation. At rest they are flat (no drop shadow); on `:hover` / `:focus-visible` add the registered `--shadow-card-hover` micro-lift (see Card Discipline). Do not add resting, persistent, or per-tier-graded shadows.
- **Navigation selected states use brand color (updated by king_2026, 2026-10-26)**: selected tab (`.ds-tab.is-active`) = text `--text-brand` + 2px underline `--bg-brand`; tab hover also `--text-brand`; breadcrumb current item (`.ds-breadcrumb__current`) = `--text-brand`; active pagination page (`.ds-pagination__item.is-active`) = brand fill `--bg-brand` + white text `--text-onbrand`. All other generic selection (table row selection, menu items, card selection) still uses neutral overlays (the overlay ladder) — never brand fill.
- Notifications and alerts keep body text neutral; status is conveyed through the icon and status surface/border tokens.
- Tables should use row dividers and inline status tags. Do not tint whole rows for status.
- **Table footer (count + pagination)**: the table lives inside a bordered, rounded container (`.ds-table-wrap`: 1px `--border-neutral-l1`, `--radius-12`, `overflow:hidden`). One footer row sits directly under the table, separated by a 1px top border. Footer layout is `justify-content: space-between`: **left = total count** ("共 N 条", `--text-secondary` + `--body-sm`), aligned to the 16px left padding; **right = a single control cluster** — pagination (`.ds-pagination`, `‹ 1 [2] 3 … N ›`), page-size selector ("10 条/页"), and a jump-to-page input ("跳至 [n] 页") — right-aligned to the 16px right padding. All colors/spacing are token-driven so the footer inverts correctly in Dark. (See `design-system-overview.html` for the canonical demo.)

## Visual Composition

- Prefer refined component composition over decorative illustration. Big visual cards should be assembled from `.ds-card`, `.ds-tag`, `.ds-avatar`, `.ds-progress`, `.ds-code`, `.ds-table`, text styles, and 1px rule lines.
- Avoid decorative SVG backgrounds, gradient blobs, icon clusters used as decoration, mascots, glow effects, fake charts, and arbitrary abstract shapes.
- If illustration is necessary, keep it flat, token-based, and restrained: use `currentColor` plus at most one brand accent.
- Charts must use chart and semantic tokens for series, axes, labels, legends, tooltips, and backgrounds. Do not introduce random chart palettes.

## Motion And Interaction

- Keep motion short and functional: 120ms for hover or focus, 200ms for component state changes, and 300ms maximum for layout reveal.
- Prefer opacity and small translation. Translation should stay within 4px; avoid scale above 1.05.
- State changes must not shift layout geometry. Hover, active, selected, and disabled states should preserve component size.
- Respect `prefers-reduced-motion` by removing nonessential transitions and translation.

## Accessibility

- Maintain readable contrast: 4.5:1 for body text and at least 3:1 for icons and large text.
- Focus must remain visible. Do not remove focus rings without an equivalent.
- Interactive elements must be keyboard reachable in visual order.
- Icon-only buttons must provide an `aria-label`.
- Decorative icons and illustrations should use `aria-hidden="true"`; meaningful SVGs need accessible text.

## Authoring Rules

1. Do not change file names or directory names.
2. Do not hardcode a new palette. Use semantic tokens from `colors_and_type.css`.
3. Keep old token aliases intact for downstream compatibility.
4. Keep component CSS inside the matching `preview/component-*.html` marker block, then mirror those changes in `components.css`.
5. Keep preview-only layout, demo, and showcase helper styles outside component marker blocks so they do not enter `components.css`.
6. Do not add root-level preview-shell CSS files. Preview-only helpers belong inline in `preview/component-*.html`; stable `.ds-*` atoms belong in `components.css`.
7. Update these maintenance notes when changing stable `.ds-*` component APIs; call out any breaking change explicitly.
8. Prefer `lucide-react` for icons and follow the Iconography rules above; when a glyph is missing, author an SVG icon per the spec rather than pulling in another icon library.
9. Keep both Light and Dark correct: every new color must resolve to a semantic token that has both a Light value (`:root`) and a Dark value (`[data-theme="dark"]`); do not add a Light-only or Dark-only token without the paired override.
10. Keep `components/{slug}.json`, `components/index.json`, `library-consumption.json`, `uikit-plan.json`, and `ui_kits/*/quality-report.json` synchronized when component APIs or UIKit usage changes.
11. Before shipping, compare against the closest preview or UI kit and verify surface depth, icon size, typography scale, brand color usage, accessibility labels, and the corner checklist above.
12. Enforce the three-tier radius discipline: cards/dialogs/modals use `--radius-12`, buttons/inputs/chips/containers use `--radius-8`, tags and small controls use `--radius-4`..`--radius-6`, avatars/status dots use `--radius-full`. Do not apply `--radius-16/20/24/32` to routine components; those are reserved for documented exceptional large surfaces.
13. Keep all borders at `--border-width-default` (1px) and differentiate strength through the `--border-neutral-l1..l3` alpha ladder, not through varying border width. Do not introduce 1.5-2px outer frames unless a documented exception requires it.
14. Run the Pre-ship Corner Checklist before every release: shrink the preview and confirm only three radius steps, uniform same-level borders, consistent chamfers (if any), and soft-large / crisp-small contrast.
15. Enforce Composite Pattern Discipline for filter/search bars (compact single-row inline label+control, right-aligned actions); stacked labels remain reserved for full forms and dialogs.
16. Enforce the Table composite pattern discipline: sticky headers on scroll containers, `.ds-btn--icon` action columns with tooltip/aria-label, single pagination below the table, row counts folded into pagination, and inline status via `.ds-tag`/`.ds-avatar`/`.ds-progress` (no full-row tint).
17. Enforce form-label placement consistency: field labels default inline-left (matching filter bars); if a screen moves labels above controls, the whole system must switch together — never mix left and top labels within one page or across the product.
18. Place short field hints below the control as helper text; use an info icon or `.ds-tooltip` for longer descriptions — do not overload the label. When placeholders are opted out, prefer below-control helper text.
19. Use `.ds-select` when options exceed 5; sort options by business logic and keep labels complete. Do not use a dropdown for a short comparable set that benefits from side-by-side choice.
20. Use `.ds-radio` for 2–5 mutually exclusive options that benefit from side-by-side comparison; for more options use `.ds-select`.
21. Use `.ds-check` for multi-select sets paired with a submit action; a lone two-state checkbox expressing an on/off toggle is semantically a switch — use `.ds-switch`.
22. `.ds-switch` applies its state change immediately on toggle — do not pair it with a save/submit button. Its inline label must name the opposite pair clearly (enabled/disabled, allow/deny).
23. Enforce Card Discipline: choose A/B/C/D tier by information density; cards stay flat at rest and use `--shadow-card-hover` only on hover/focus; selected state is neutral (`--bg-overlay-l2` + weight 500), never brand purple; never nest `.ds-card` inside `.ds-card`.
24. Enforce App Shell / Sidebar Discipline: all interactive rows share one primitive (height `--nav-item-h` 32px, `radius-8`, `0 var(--sb-item-pad-x)` 10px, `var(--sb-item-gap)` 8px); group heads read [title][count][actions]; brand purple appears only on the primary CTA, never on hover/selected rows.
