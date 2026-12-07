---
name: SodaxPay
description: A transit information system in Frutiger Aero — photographic sky, glazed departures board, gel lozenge controls.
colors:
  zenith: "#0a4c8f"
  cobalt: "#1273c4"
  azure: "#3ba4e0"
  shallow: "#7fd4ee"
  lagoon: "#2ec8e6"
  horizon: "#ffe9b8"
  ink: "#06264f"
  ink-2: "#1a4478"
  ink-mut: "#4a6b98"
  ink-dim: "#7d97ba"
  aqua: "#0d93c4"
  aqua-deep: "#075c80"
  grass: "#4fb83a"
  grass-deep: "#216d2b"
  leaf: "#4fb83a"
  leaf-deep: "#216d2b"
  sun: "#ffc531"
  sun-deep: "#a86a08"
  alarm: "#d94a3d"
  alarm-deep: "#8b1f1f"
  on-sky: "#ffffff"
  on-sky-2: "rgba(255,255,255,0.90)"
  wordmark-tail: "#8fe3ff"
typography:
  display:
    fontFamily: "Selawik, -apple-system, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(2.6rem, 8.5vw, 5rem)"
    fontWeight: 700
    lineHeight: 0.98
    letterSpacing: "-0.035em"
  amount:
    fontFamily: "Selawik, -apple-system, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(3.5rem, 9vw, 6rem)"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.025em"
    fontFeature: "tabular-nums"
  headline:
    fontFamily: "Selawik, -apple-system, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(1.6rem, 4.5vw, 2.2rem)"
    fontWeight: 700
    lineHeight: 0.98
    letterSpacing: "-0.035em"
  lede:
    fontFamily: "Selawik, -apple-system, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(1.0625rem, 2.2vw, 1.25rem)"
    fontWeight: 350
    lineHeight: 1.5
  title:
    fontFamily: "Selawik, -apple-system, Segoe UI, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.375
  body:
    fontFamily: "Selawik, -apple-system, Segoe UI, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.625
  body-small:
    fontFamily: "Selawik, -apple-system, Segoe UI, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
  signage:
    fontFamily: "Selawik, -apple-system, Segoe UI, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    letterSpacing: "0.14em"
  rail-label:
    fontFamily: "Selawik, -apple-system, Segoe UI, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    letterSpacing: "0.13em"
  mono:
    fontFamily: "DM Mono, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  lamp: "50%"
  field-input: "9px"
  field-shell: "12px"
  pane: "14px"
  board: "16px"
  lozenge: "23px"
  pill: "9999px"
spacing:
  hairline: "2px"
  xs: "4px"
  sm: "8px"
  gutter: "12px"
  row-x: "16px"
  row-y: "13px"
  pane-x: "20px"
  panel: "24px"
  rail-h: "44px"
  control-h: "46px"
components:
  button-gel:
    backgroundColor: "{colors.aqua}"
    textColor: "#ffffff"
    typography: "{typography.title}"
    rounded: "{rounded.lozenge}"
    padding: "0 24px"
    height: "46px"
  button-gel-disabled:
    backgroundColor: "{colors.aqua}"
    textColor: "#ffffff"
  button-pearl:
    backgroundColor: "rgba(255,255,255,0.78)"
    textColor: "{colors.aqua-deep}"
    typography: "{typography.title}"
    rounded: "{rounded.lozenge}"
    padding: "0 22px"
    height: "46px"
  button-pearl-compact:
    height: "40px"
    padding: "0 16px"
  chip-family:
    backgroundColor: "rgba(255,255,255,0.45)"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "36px"
  chip-family-active:
    backgroundColor: "rgba(255,255,255,0.92)"
    textColor: "{colors.aqua-deep}"
  pane:
    backgroundColor: "rgba(247,252,255,0.58)"
    textColor: "{colors.ink}"
    rounded: "{rounded.pane}"
    padding: "16px 20px"
  pane-strong:
    backgroundColor: "rgba(252,254,255,0.80)"
  board:
    backgroundColor: "rgba(248,253,255,0.62)"
    textColor: "{colors.ink}"
    rounded: "{rounded.board}"
  board-rail:
    backgroundColor: "rgba(226,242,252,0.80)"
    textColor: "{colors.aqua-deep}"
    typography: "{typography.rail-label}"
    padding: "8px 16px"
    height: "44px"
  board-row:
    textColor: "{colors.ink}"
    padding: "13px 16px"
  board-foot:
    backgroundColor: "rgba(244,251,255,0.86)"
    textColor: "{colors.ink-2}"
    typography: "{typography.body-small}"
    padding: "10px 16px"
  field-shell:
    backgroundColor: "rgba(232,245,255,0.70)"
    rounded: "{rounded.field-shell}"
    padding: "12px 14px"
  field-input:
    backgroundColor: "rgba(255,255,255,0.90)"
    textColor: "{colors.ink}"
    rounded: "{rounded.field-input}"
    padding: "0 12px"
    height: "40px"
  lamp:
    rounded: "{rounded.lamp}"
    size: "13px"
---

# Design System: SodaxPay

## Overview

**Creative North Star: "Departures, Aero-Glazed"**

A cross-chain payment is an itinerary — an origin, a transfer at the Sonic hub, a destination, and a wait nobody can shorten. So the surface is not a product page; it is a transit information system. Everything of consequence is stated on a **board**: a glazed departures panel with a brushed rail, ruled rows, and a status lamp per row. The board is deliberately one component doing two jobs — on the landing surface it carries live registry destinations, at checkout it carries the payer's own route. The structure a stranger reads on the way in is the structure that pays them.

The material world is Frutiger Aero, held honestly rather than as pastiche: a self-hosted photographic sky fixed behind everything, wet glass panes with a lit top edge and a shaded underside, brushed-aluminium rails, gel lozenge buttons with specular caps, and jewel status lamps. Blur here is the material itself, not decoration. Depth is always physical — an offset shadow with a real light direction, never a symmetrical glow. The type register is wayfinding: Selawik (Microsoft's metric-compatible Segoe UI substitute, SIL OFL — the actual Aero-era face, not an approximation) set tight and heavy for display, and small, wide-tracked, uppercase for signage.

The surface explicitly refuses the category default: no centred hero over a synthetic gradient, no dark-mode-with-neon crypto register, no flat card grid. The first viewport is asymmetric — headline upper-left in white on the darkened sky, the board floating over the waterline at the right, gel CTA docked at the board's foot.

**Key Characteristics:**
- Photographic sky as the permanent ground; every surface floats over it.
- One structure — the board — reused across explanation and transaction.
- Glass with thickness: lit top edge, shaded underside, offset drop shadow.
- Ink is always tinted from the sky. Never neutral gray.
- Signal colour is reserved for lamps and state, never for decoration.
- Two authored motion moments only; content is legible before any script runs.

## Colors

A single sky-derived family: cobalt-to-shallow blues for ground and glass, ink tinted from the same hue for text, and a small signal set borrowed from real departure boards.

### Primary
- **Aqua Signal** (`{colors.aqua}`): The interactive hue. It is the gel button body, the field focus ring, the active chip border, and the "live" lamp tint. Nothing decorative is aqua.
- **Aqua Deep** (`{colors.aqua-deep}`): Aqua legible on pale glass — rail labels, signage on panes, pearl button text, route arrows, step numerals.

### Secondary
- **Cobalt** (`{colors.cobalt}`): The document background colour behind the sky plate, so the page never flashes white before the photograph loads. Also the mid-band of the sky itself.
- **Zenith** (`{colors.zenith}`) / **Azure** (`{colors.azure}`) / **Shallow** (`{colors.shallow}`) / **Lagoon** (`{colors.lagoon}`) / **Horizon** (`{colors.horizon}`): sampled from the hero photograph so DOM colour and image agree. Lagoon is the text-selection highlight; the others are reference values for anything that must sit inside the sky's own gamut.

### Tertiary — the lamp signals
- **Grass / Grass Deep** (`{colors.grass}` / `{colors.grass-deep}`): settled, arrived, connected, verified. The only green on the surface. `leaf` / `leaf-deep` are identical aliases; prefer `grass`.
- **Sun / Sun Deep** (`{colors.sun}` / `{colors.sun-deep}`): in transit, stale quote, soft validation warnings. Sun Deep is the text-safe form.
- **Alarm / Alarm Deep** (`{colors.alarm}` / `{colors.alarm-deep}`): failure only — a payment that did not settle. Alarm Deep is the text-safe form.

### Neutral (ink)
- **Ink** (`{colors.ink}`): body default and the colour of every primary value — amounts, chain names, hashes.
- **Ink 2** (`{colors.ink-2}`): supporting prose, board footers, secondary values.
- **Ink Muted** (`{colors.ink-mut}`): labels, placeholders, sub-lines, not-yet-reached stops.
- **Ink Dim** (`{colors.ink-dim}`): separators between inline links and the faintest metadata; also the idle lamp's deep tone.
- **On Sky** (`{colors.on-sky}` / `{colors.on-sky-2}`): pure white and 90% white, the only text colours permitted directly on the photograph.

### Named Rules

**The No-Gray Rule.** There is no neutral gray in this system. Every text tone is `ink` tinted from the sky's hue; every border is either white at partial alpha (a lit edge) or `rgba(6,38,79,·)` (a shaded one).

**The On-Sky Rule.** Ink tokens are tuned for pale glass and vanish against the darkened upper sky. Any text that sits directly on the sky plate — wordmark, page headings above the board, back links, checkout header labels — takes `on-sky` or `on-sky-2` (white plus a `0 1px 2px rgba(3,26,56,0.55)` shadow). Reach for the class, do not hand-fix each instance.

**The Lamp Monopoly Rule.** Grass, sun, and alarm exist to report state. They never tint a background, a border, or a heading for emphasis. If a colour is not saying "settled / in transit / failed", it is aqua or ink.

## Typography

**Display & UI Font:** Selawik (fallbacks `-apple-system`, `Segoe UI`, `system-ui`, `sans-serif`) — self-hosted woff2 from `/public/fonts`, SIL Open Font License, weights 300 / 350 / 400 / 600 / 700, `font-display: swap`.
**Numeric / Mono Font:** DM Mono (400, 500) — hashes, addresses, token amounts in rows, and the small uppercase metadata labels on the checkout.

**Character:** Selawik is Segoe UI's metric-compatible twin, which makes it the literal typeface of the Aero era rather than a revival of it. Set at 700 with `-0.035em` tracking and `0.98` line-height it reads as terminal signage; set at 350 it reads as the calm announcement voice underneath. DM Mono is used strictly as measurement — never as a technical costume.

### Hierarchy
- **Display** (700, `clamp(2.6rem, 8.5vw, 5rem)`, 0.98, `-0.035em`, `text-wrap: balance`): the hero statement, upper-left, white on sky. Two lines, hard-broken.
- **Amount** (700, `clamp(3.5rem, 9vw, 6rem)`, 0.95, `-0.025em`, tabular): the checkout's "amount due" — the largest ink-on-glass object in the system, and the only place type gets this big inside a pane.
- **Headline** (700, `clamp(1.6rem, 4.5vw, 2.2rem)`): section closers and page headings; same display treatment at pane scale.
- **Lede** (350, `clamp(1.0625rem, 2.2vw, 1.25rem)`, 1.5, max-width `34rem`): the single paragraph under the hero, white at 95% with a shadow.
- **Title** (600, 15–16px, 1.375): row primaries, step labels, stop names.
- **Body** (400, 15px, ~1.6): explanatory prose inside panes. 13px / 1.45 for fine print and board footers.
- **Signage** (600, 11px, `0.14em`, uppercase): the wayfinding register — column heads, "From" / "To", stop keys, footer links, timers. The rail's own label uses `0.13em`.

### Named Rules

**The Signage Register Rule.** Small type in this world is either signage (600 / 11px / uppercase / wide-tracked) or measurement (DM Mono). There is no third small style. A 12px sentence-case sans label is out of world.

**The Tabular Rule.** Any number that can change while the user watches — amounts, token counts, the settlement timer — carries `font-variant-numeric: tabular-nums` so it does not shimmer as it ticks.

## Layout

The page is a fixed sky with a scrolling stack of glass over it. The shell is a concourse: a glazed header band spanning the full width (wordmark left, pearl CTA right) inside a `max-w-6xl` container with `px-5`/`sm:px-6` gutters, a `flex-1` main, and a footer pane.

**Landing** is a 12-column grid at `lg` (`lg:grid-cols-12`, `gap-10`/`lg:gap-12`) split 6/6: explanation column left (headline, lede, button pair, a glazed self-custody note, then the three itinerary legs as panes), board column right. Below the fold, a single full-width `pane pane-strong pane-gloss` close with the CTA docked right. Under `lg` the columns stack; the board follows the copy.

**Transactional surfaces** (`/create`, `/p/[id]`) narrow hard to `max-w-xl`. The form is one board with numbered steps separated by `1px solid rgba(8,42,92,0.08)` hairlines — not a stack of cards. The checkout header (amount due, memo, settle-on metadata) is a `sm:grid-cols-[1fr_auto]` split inside the same board, with the checkout flow below a hairline.

**Rhythm.** Row padding is `13px 16px`; rails and footers share the `16px` horizontal gutter so every horizontal edge inside a board lines up. Panes use `16–20px` padding at small scale and `28–40px` (`p-7`/`sm:p-10`) when they carry a headline. Vertical rhythm between major blocks is `mt-20`/`sm:mt-28`.

**Responsive.** The sky's focal point shifts (`center 38%` → `center 30%`) and its scrim steepens below 640px. The hero veil switches from a left-bleeding radial to a full-width vertical gradient below 1024px, with horizontal insets pinned to 0 — a negative horizontal inset on a phone widens the document and creates real horizontal scroll. The hero section carries `overflow-x: clip` so the desktop veil's deliberate left bleed can never become a scrollbar while still letting the board's drop shadow escape.

### Named Rules

**The Container Rule.** Explanatory surfaces are `max-w-6xl`; anything the user has to complete or verify is `max-w-xl`. Width is how the system signals "read" versus "act".

**The One-Board Rule.** Related fields belong to one board separated by hairlines. Do not break a single task into multiple floating cards — a departures board is one object.

## Elevation & Depth

This system is emphatically not flat. Depth is physical and directional: light comes from above, so every raised surface carries a **lit top edge** (`inset 0 1px 0 rgba(255,255,255,0.98–1)`), a **shaded underside** (`inset 0 -1px 0 rgba(6,38,79,0.10–0.12)`), and an **offset drop shadow**. That pairing — not the blur, not the transparency — is what makes glass read as thickness rather than as a flat translucent rectangle.

The shadow scale is one family, tinted with the ink hue rather than black, and always built from a tight contact shadow plus a wide lifted one.

### Shadow Vocabulary
- **Lift 1** (`box-shadow: 0 1px 2px rgba(6,38,79,0.16), 0 2px 6px -2px rgba(6,38,79,0.20)`): small controls and objects resting near their ground.
- **Lift 2** (`box-shadow: 0 2px 4px rgba(6,38,79,0.14), 0 10px 24px -8px rgba(6,38,79,0.34)`): the standard pane — the default for glass floating on the sky.
- **Lift 3** (`box-shadow: 0 4px 8px rgba(6,38,79,0.16), 0 26px 60px -18px rgba(6,38,79,0.46)`): the board and `pane-strong`. The architectural tier; reserved for the primary object on a surface.

Backdrop blur reinforces the tier: `blur(20px) saturate(180%)` on panes, `blur(24px) saturate(190%)` on the board, `blur(14px) saturate(170%)` on pearl buttons. Saturation above 100% is required — it is what keeps the sky's colour alive through the glass instead of turning it milky.

Fields invert the whole recipe: `inset 0 2px 5px rgba(6,38,79,0.16)` with a lit *bottom* edge, so a well reads as carved into the pane rather than raised off it.

### Named Rules

**The Offset Rule.** Every shadow has vertical offset. A zero-offset halo (`0 0 Npx`) is forbidden on any surface — it has no light source and instantly reads as generic glow. The single exception is the lamp's coloured bleed (`0 0 8px`), which is light *emitted*, not light *blocked*.

**The Two-Edge Rule.** No glazed surface ships with only one of its edges. If you add a lit top edge, you owe it a shaded underside; a pane with only a highlight looks like a sticker.

## Shapes

Corners scale with the object's importance and physical size: 9px for an input, 12px for the well around it, 14px for a pane, 16px for the board, and a full 23px lozenge (half of the 46px control height) for buttons. Lamps and chips are fully round.

Borders are always light: `1px solid rgba(255,255,255,0.72–0.92)` on glass, reading as the bright rim of a glass edge rather than as a stroke. Internal division is a `1px` hairline in ink at 8–14% alpha — `rgba(6,38,79,0.08)` between rows, `0.14` under a rail or above a footer. The board clips its children (`overflow: hidden`) so rows meet the rounded frame cleanly.

Two recurring speculars define the silhouette:
- **Pane gloss** (`.pane-gloss::before`): a hard highlight riding the top 46%, inset 1px, radius `13px 13px 0 0`. It has *no bottom radius* and fades to fully transparent — on a wide, short pane a curved terminator reads as a scratch across the content rather than as a highlight on glass.
- **Gel cap** (`.btn-gel::before`): inset `2px 3px auto 3px`, height 44%, with an asymmetric radius `21px 21px 50% 50% / 21px 21px 12px 12px` — the bulge that makes a lozenge instead of a flat pill.

Every gradient in the system runs `180deg`, top-lit. The board rail and the gel button both carry a hard tonal break near 48–52% — the glass-meniscus line that dates the material precisely.

## Components

### Buttons

**Character:** a lozenge of coloured glass — saturated body, bright specular cap on the upper half, cast shadow beneath. Buttons are objects you could pick up.

- **Shape:** full lozenge (23px radius on a 46px height), `padding: 0 24px`, inline-flex with an 8px gap for trailing arrows and spinners.
- **Gel / Aqua (primary):** `.btn-gel` and `.btn-aqua` are the same construction. Body is a four-stop vertical gradient `#4fc4ec → #1b9fd0 (48%) → #0b7fae (52%) → #0a6d99`, white 600/15px label with `text-shadow: 0 1px 2px rgba(4,44,74,0.55)`, and a four-part shadow: lit rim, inner bottom shade, contact shadow, and a coloured cast `0 8px 20px -6px rgba(11,127,174,0.62)`.
- **Hover:** `translateY(-1px)` with `saturate(1.12) brightness(1.04)` — the object lifts and the gel catches more light. 160ms on `cubic-bezier(0.16, 1, 0.3, 1)`.
- **Active:** `translateY(1px)` and the shadow inverts to a pressed inset (`inset 0 2px 6px rgba(4,44,74,0.46)`). The button physically depresses.
- **Disabled:** `grayscale(0.55) brightness(1.06)`, `opacity: 0.65`, transform cancelled, cast shadow removed — the gel loses its colour and its lift together.
- **Pearl (secondary):** the same lozenge in clear glass — white-to-pale-blue gradient with the 48/52% break, `aqua-deep` label, a 1px white rim, and its own backdrop blur. Used for the header CTA (compact: 40px height, 16px padding, 14px label), "how routing works", wallet connectors, and share actions.

### Chips

- **Style:** 36px pill, 13px medium label. Unselected is `rgba(255,255,255,0.45)` glass with a `rgba(255,255,255,0.7)` rim and `ink-2` text.
- **Selected:** near-opaque white, an `aqua` 1px border, `aqua-deep` text, and an aqua cast shadow (`0 4px 14px -4px rgba(24,168,212,0.5)`) — the chip lights up rather than filling in.
- Used for chain families (EVM / Solana / Sui / Stellar / ICON) on both the builder and the checkout.

### Cards / Containers (Panes)

- **Corner Style:** 14px.
- **Background:** a four-stop white-to-pale-blue vertical gradient layered over `rgba(247,252,255,0.58)`; `pane-strong` raises those to `rgba(252,254,255,0.80)` with brighter stops.
- **Shadow Strategy:** Lift 2 (`pane`) or Lift 3 (`pane-strong`), always with the lit top edge / shaded underside pair.
- **Border:** `1px solid rgba(255,255,255,0.72)`.
- **Internal Padding:** `16–20px` for note and metadata panes, `28px`/`sm:40px` when the pane carries a headline.
- **Note:** panes are `position: relative` and their gloss is a `::before`, so pane content is wrapped in a `relative z-10` element to sit above the highlight.

### Inputs / Fields

- **Style:** two nested parts. `.field-shell` is the carved well — 12px radius, pale blue-to-white gradient, white rim, `inset 0 2px 5px rgba(6,38,79,0.16)` with a lit bottom edge. `.field-input` sits inside it: 40px tall, 9px radius, `rgba(255,255,255,0.90)`, `1px solid rgba(6,38,79,0.16)`, its own inner shadow, and **16px font size** (below 16px iOS zooms the viewport on focus).
- **Focus:** border becomes `aqua`, the inner shadow softens, and a `0 0 0 3px rgba(13,147,196,0.30)` ring appears. Global `:focus-visible` is a `3px solid #ffffff` outline at `2px` offset — white, because the ground is usually sky or glass.
- **Placeholder:** `ink-mut`.
- **Error:** the message is a `pane` with its border tinted to the signal (`rgba(168,106,8,0.55)` for validation, `rgba(168,60,52,0.55)` for failure) and text in `sun-deep` / `alarm-deep`. Errors get a pane of their own; they are never bare red text on glass.
- Amount inputs override to display weight: 700, `-0.02em`, `text-3xl`/`sm:text-4xl`, tabular.

### Navigation

The header is a glazed band spanning the surface the way a terminal's signage does — not a floating pill, and deliberately un-boxed so it belongs to the building rather than the page. Wordmark (28px rounded app icon at `6px` radius + "Sodax" in white with "pay" in `#8fe3ff`) on the left, compact pearl CTA on the right, `max-w-6xl` with `py-4`/`sm:py-5`. Both sit on the darkened sky, so both take the on-sky treatment. The footer is a `pane` carrying an inline SODAX credit — underlined in `aqua` at `4px` offset — and a signage link row separated by `ink-dim` middots.

### The Board (signature component)

The system's defining structure, and the reason the world exists.

- **Frame:** 16px radius, `overflow: hidden`, backdrop `blur(24px) saturate(190%)`, Lift 3, and a double inset rim (`inset 0 1px 0 rgba(255,255,255,1)` plus `inset 0 0 0 1px rgba(255,255,255,0.30)`).
- **Rail (`.board-rail`):** the brushed-aluminium header cap. `min-height: 44px`, `8px 16px` padding, a four-stop gradient with a hard break at 46/52% that reads as brushed metal, a `rgba(6,38,79,0.14)` bottom border, and a lit edge above *and* below. It carries a status lamp, an uppercase `rail-label` in `aqua-deep`, and optional right-aligned meta.
- **Rows (`.board-row`):** CSS grid, `13px 16px`, `12px` gap, hairline separators with the last row's removed. Even rows are tinted `rgba(255,255,255,0.22)`; hover lifts to `0.52` over 220ms. Column templates are set per use — `auto 1fr auto` for lamp/label/value, `1fr auto 1fr` for a From → To route header.
- **Foot (`.board-foot`):** captions live *on the frame*, not floating on the photograph, where small print loses contrast. Reversed gradient, `10px 16px`, 12px `ink-2`, top border and lit edge.
- **Lamps (`.lamp`):** 13px jewels built from a radial gradient offset to `34% 28%` (white core → tint → deep), with an inset highlight, a coloured `0 0 8px` bleed, and a `0 1px 2px` cast shadow. Five states: **live** (cyan `#5fd4ff`/`#0a6d94`), **transit** (amber `#ffd970`/`#a86a08`), **settled** (green `#86e26b`/`#216d2b`), **failed** (red `#ff8a7d`/`#8b1f1f`), **idle** (pale `#cfe0ef`/`#7d97ba`). Lamps are `aria-hidden`; the state is always also stated in text.

The board appears three times with the same construction: registry destinations on the landing surface, the numbered builder form, and the live settlement tracker at checkout.

### The Sky

`.sky-plate` is `position: fixed; inset: 0; z-index: -2`, an `image-set()` of self-hosted 1400/2400 webp plates, `cover`, focused at `center 38%`. Its `::after` is a five-stop vertical scrim (from `rgba(4,32,70,0.78)` at the top to fully transparent by 70%) that deepens the upper sky so display type clears 4.5:1 without flattening the photograph. `body` background is `cobalt` so nothing flashes white beneath it.

`.hero-veil` is a second, *localised* darkener: a blurred radial ellipse over only the column the hero copy occupies, feathering out well before the board. It exists because a global scrim strong enough to beat the photograph's near-white cloud band flattened the whole plate — the fix is local, not global.

## Do's and Don'ts

### Do:
- **Do** give every glazed surface both edges: `inset 0 1px 0 rgba(255,255,255,0.98)` on top and `inset 0 -1px 0 rgba(6,38,79,0.10)` beneath, plus one of Lift 1/2/3.
- **Do** put any text that lands on the sky plate in `on-sky` / `on-sky-2` rather than an ink token.
- **Do** state status in text alongside every lamp — the lamps are decorative to a screen reader.
- **Do** run gradients at `180deg` with the tonal break near 48–52% when a surface should read as gel or brushed metal.
- **Do** caption content on the board's own foot or rail, where it has a ground, rather than floating small print on the photograph.
- **Do** keep saturation above 100% in every `backdrop-filter` so the sky's colour survives the glass.
- **Do** set text inputs at 16px so iOS does not zoom on focus.
- **Do** animate from an already-visible state and guard every animation with `prefers-reduced-motion`.

### Don't:
- **Don't** use a zero-offset shadow (`0 0 Npx`) on any surface. The only emitted glow in the system is the lamp's coloured bleed.
- **Don't** introduce neutral gray. Text is `ink`; borders are white-alpha or `rgba(6,38,79,·)`.
- **Don't** use grass, sun, or alarm for anything but state. No green headings, no amber emphasis.
- **Don't** deepen the global sky scrim to fix a local contrast problem — add a localised veil the way `.hero-veil` does, and keep its horizontal insets non-negative on mobile.
- **Don't** give the pane gloss a bottom radius or a hard terminator; it must fade to fully transparent.
- **Don't** add a third small type style. Small text is signage (600/11px/uppercase/`0.14em`) or DM Mono measurement.
- **Don't** add a second animation library. anime.js v4 is the only one (framer-motion was removed); there are exactly two authored moments — the board's staggered resolve in `BoardRows` (opacity, `y: -6 → 0`, `blur(5px) → 0`, 620ms, `out(4)`, 55ms stagger) and the arrival beat in `IntentStatus` (the check mark scaling `0.6 → 1` over 620ms while the rail flashes green and fades over 1400ms). `Reveal` is the one shared, unremarkable entrance.
- **Don't** break a single task across multiple floating cards; use one board with hairline-separated steps.
- **Don't** centre a hero over a synthetic gradient, or reach for the dark-neon crypto register. Both are the defaults this world exists to refuse.
