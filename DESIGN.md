---
name: "FutureCV"
description: "Midnight & Gold Professional design system for FutureCV AI recruitment platform"
colors:
  navy: "#0b132b"
  navy-secondary: "#1c2541"
  gold: "#c8963e"
  gold-hover: "#b08233"
  background: "#f8f9fa"
  surface: "#ffffff"
  surface-low: "#f3f4f5"
  surface-high: "#e7e8e9"
  border-subtle: "#e9ecef"
  border-strong: "#dee2e6"
  ink: "#191c1d"
  ink-variant: "#45464d"
  ink-muted: "#6c757d"
  success: "#2e7d6b"
  warning: "#b07d2b"
  danger: "#ba1a1a"
  danger-hover: "#93000a"
typography:
  display:
    fontFamily: "Hanken Grotesk Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 700
    lineHeight: "3.5rem"
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Hanken Grotesk Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 600
    lineHeight: "2.5rem"
    letterSpacing: "-0.01em"
  headline-md:
    fontFamily: "Hanken Grotesk Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: "2rem"
  body-lg:
    fontFamily: "Hanken Grotesk Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: "1.75rem"
  body:
    fontFamily: "Hanken Grotesk Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: "1.5rem"
  label:
    fontFamily: "Hanken Grotesk Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: "1.25rem"
    letterSpacing: "0.01em"
  label-sm:
    fontFamily: "Hanken Grotesk Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: "1rem"
    letterSpacing: "0.05em"
rounded:
  tag: "4px"
  default: "8px"
  lg: "12px"
  xl: "16px"
spacing:
  gutter: "24px"
  margin-mobile: "16px"
  margin-desktop: "40px"
components:
  button-primary:
    backgroundColor: "{colors.navy}"
    textColor: "{colors.surface}"
    typography: "{typography.label}"
    rounded: "{rounded.default}"
    padding: "0 24px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.navy-secondary}"
    textColor: "{colors.surface}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.navy}"
    typography: "{typography.label}"
    rounded: "{rounded.default}"
    padding: "0 24px"
    height: "44px"
  button-accent:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.navy}"
    typography: "{typography.label}"
    rounded: "{rounded.default}"
    padding: "0 24px"
    height: "44px"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.surface}"
    typography: "{typography.label}"
    rounded: "{rounded.default}"
    padding: "0 24px"
    height: "44px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.default}"
    padding: "20px 24px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.default}"
    padding: "0 14px"
    height: "42px"
  badge-navy:
    backgroundColor: "#1c25411a"
    textColor: "{colors.navy}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.tag}"
    padding: "4px 8px"
  badge-gold:
    backgroundColor: "#c8963e26"
    textColor: "#8a5d14"
    typography: "{typography.label-sm}"
    rounded: "{rounded.tag}"
    padding: "4px 8px"
  badge-success:
    backgroundColor: "#2e7d6b1a"
    textColor: "{colors.success}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.tag}"
    padding: "4px 8px"
  badge-danger:
    backgroundColor: "#ba1a1a1a"
    textColor: "{colors.danger}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.tag}"
    padding: "4px 8px"
  sidebar-item-active:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.navy}"
    typography: "{typography.label}"
    rounded: "{rounded.default}"
    padding: "10px 12px"
    height: "44px"
---

# Design System: FutureCV

## Overview

**Creative North Star: "The Executive Dossier"**

FutureCV combines the authority of an executive briefing with the operational clarity of modern recruitment software. Its visual world — **Midnight & Gold Professional** — separates high-gravity brand anchors from calm, daylight workspaces: deep Midnight Navy grounds the public Hero and HR/Admin navigation sidebars, while a cool-neutral light canvas keeps long CV PDFs, candidate pipelines, and structured matching tables effortless to scan.

Rather than chasing flashy AI gradients or decorative glass panels, the system borrows operational discipline from enterprise workspace standards and restrained elevation from editorial fintech surfaces. Antique Gold serves as the single deliberate brand accent: sharp, scarce, and functional. Every color, radius, shadow, and type step exists in `frontend/app/app.css` as the single source of truth so screens generated in Open Design, Stitch, or code stay visually unified.

**Key Characteristics:**
- Dual-world contrast: full-bleed Midnight Navy anchors paired with cool, daylight neutral work surfaces (`#f8f9fa` / `#ffffff`).
- Single restrained accent: Antique Gold (`#c8963e`) reserved for active states, focus rings, key borders, and priority signals.
- Single sans-serif family (`Hanken Grotesk Variable`) tuned for crisp Vietnamese diacritics and dense HR data tables.
- Flat-by-default containers framed by `1px` subtle borders and whisper-light navy-tinted ambient shadows.
- One unified corner-radius scale (`4px` / `8px` / `12px` / `16px`) across marketing, candidate, HR, and admin surfaces.

## Colors

A disciplined cool-neutral light palette anchored by deep Midnight Navy and punctuated by a single muted Antique Gold accent.

### Primary
- **Midnight Navy** (`navy`): Core brand anchor used for the public Hero backdrop, HR/Admin sidebars, primary buttons, modal titles, and high-emphasis headings.
- **Deep Navy Secondary** (`navy-secondary`): Supporting dark navy for hover states on primary actions, secondary dark containers, and tinted badge backgrounds.

### Secondary
- **Antique Gold** (`gold`): The sole brand accent for active indicators, focus rings, border hover states, selection highlights, and high-priority signals.
- **Burnished Gold** (`gold-hover`): Darker hover step for interactive gold fills and pressed states.

### Neutral
- **Cool Canvas** (`background`): Level 0 page background beneath dashboards, job lists, and public content sections.
- **Pure Surface** (`surface`): Level 1 card, modal, dropdown, table, and header background.
- **Surface Low** (`surface-low`): Subtle tinted surface for table headers, logo avatar frames, salary/location chips, and code blocks.
- **Surface High** (`surface-high`): Stronger neutral chip background and hover surface.
- **Border Subtle** (`border-subtle`): Hairline divider for cards, table rows, headers, and modal bands.
- **Border Strong** (`border-strong`): Form control strokes, pagination controls, and interactive outlines.
- **Charcoal Ink** (`ink`): Primary body copy and table cell values.
- **Slate Variant** (`ink-variant`): Secondary copy, descriptions, and default icon buttons.
- **Muted Steel** (`ink-muted`): Metadata, table column headers, timestamps, and placeholders.

### Semantic
- **Muted Emerald** (`success`): Positive outcomes, verified matches, and high-tier job indicators.
- **Warm Ochre** (`warning`): Caution states and AI `needs_review` notices (never conflated with zero score).
- **Signal Crimson** (`danger`): Destructive actions, validation errors, and urgent flags.
- **Deep Crimson** (`danger-hover`): Hover state for destructive buttons.

### Named Rules
**The One Voice Rule.** Antique Gold is reserved for active states, primary emphasis, and high-priority signals (<=10% viewport coverage); never use gold gradients or decorative gold fills across cards.

**The Contrast-First Gold Rule.** Antique Gold (`#c8963e`) fails WCAG AA with pure white text (~2.77:1); use Deep Navy (`#0b132b`) text on gold surfaces or darkened bronze (`#8a5d14` or darker) for gold text on light surfaces, and preserve `#c8963e` for borders, focus rings, icons, and dark-surface highlights.

**The Token-Only Palette Rule.** Every surface, badge, and status indicator must reference semantic CSS tokens from `app.css`; never scatter ad-hoc Tailwind `amber-*`, `emerald-*`, `rose-*`, or hard-coded hex values across feature pages.

## Typography

**Display Font:** `Hanken Grotesk Variable` (with `ui-sans-serif, system-ui, sans-serif`)
**Body Font:** `Hanken Grotesk Variable` (with `ui-sans-serif, system-ui, sans-serif`)

**Character:** Using one geometric-humanist variable sans-serif keeps Vietnamese diacritics razor-sharp across bold hero headlines, compact candidate metadata, and multi-column HR tables while avoiding font-loading bloat.

### Hierarchy
- **Display** (`700`, `3rem` / `48px`, line-height `3.5rem` / `56px`, tracking `-0.02em`): Public landing Hero headline only.
- **Headline** (`600`, `2rem` / `32px`, line-height `2.5rem` / `40px`, tracking `-0.01em`): Top-level page titles and error states.
- **Headline MD** (`600`, `1.5rem` / `24px`, line-height `2rem` / `32px`): Section headings and modal titles.
- **Body LG** (`400`, `1.125rem` / `18px`, line-height `1.75rem` / `28px`): Hero subtitles and lead paragraphs.
- **Body** (`400`, `1rem` / `16px`, line-height `1.5rem` / `24px`): Default reading text and form input values (constrain prose to 65–75ch).
- **Label** (`500`–`600`, `0.875rem` / `14px`, line-height `1.25rem` / `20px`, tracking `0.01em`): Buttons, navigation links, form labels, card titles, and toast text.
- **Label SM** (`600`, `0.75rem` / `12px`, line-height `1rem` / `16px`, tracking `0.05em`): Uppercase table headers, badges, helper/error text, and secondary metadata.

### Named Rules
**The Tabular Data Rule.** Salary ranges, AI match percentages, and table metrics must use tabular numerals (`font-variant-numeric: tabular-nums`) and never drop below `12px`.

## Layout

FutureCV uses a **dual-world spatial model** tailored to two distinct tasks:

- **Public & Candidate Surfaces (`Persuade` / `Operate`):** A sticky `72px` top header on white surface leads into a full-bleed Midnight Navy Hero with a centered search bar and category panel, then opens onto `container-page` (`1280px` max-width) light sections. Horizontal page padding uses `16px` on mobile (`margin-mobile`) and `40px` on desktop (`margin-desktop`), with `24px` grid gutters (`gutter`).
- **HR & Admin Workspaces (`Operate`):** A CSS Grid (`lg:grid-cols-[17rem_minmax(0,1fr)]`) locks a sticky `272px` (`17rem`) Midnight Navy sidebar beside a fluid light canvas (`#f8f9fa`). On viewports below `1024px`, the sidebar collapses into a slide-over drawer behind a sticky `64px` light top bar.
- **Data Tables & Overflow:** Tables wrap inside `overflow-x-auto` containers so narrow viewports scroll horizontally within the card rather than breaking document width.
- **Print Mode:** `#cv-preview-paper` isolates A4 portrait printing (`8mm` vertical margin, `680px` max-width), stripping chrome (`header`, `footer`, `nav`, `aside`, `.no-print`) and forcing exact color preservation.

## Elevation & Depth

FutureCV is **flat by default** and uses **navy-tinted ambient shadows** (`rgba(11, 19, 43, ...)`) rather than pure black drop shadows, tying elevation directly to the Midnight Navy brand tone.

### Shadow Vocabulary
- **Surface Shadow** (`box-shadow: 0 4px 20px rgba(11, 19, 43, 0.04)`): Subtle ambient lift beneath resting cards and data tables on the `#f8f9fa` canvas.
- **Overlay Shadow** (`box-shadow: 0 12px 32px rgba(11, 19, 43, 0.12)`): Decisive separation for modals, dropdown menus, toast notifications, and featured Hero banners.

### Named Rules
**The Flat-By-Default Rule.** Cards rely on `1px` subtle borders and whisper-light navy shadows at rest; elevated overlay shadows appear only on modals, dropdowns, toasts, and interactive hover lift.

## Shapes

A single conservative corner-radius scale preserves a sharp, executive silhouette across every surface:

- **Tags & Checkboxes (`4px` / `tag`):** Inline badges, status chips, and compact metadata tags.
- **Standard Controls (`8px` / `default`):** Buttons, text inputs, cards, tables, sidebar navigation links, and toast notifications.
- **Modals & Sub-panels (`12px` / `lg`):** Dialog containers and elevated popovers (avoid mixing `rounded-2xl` / `16px` arbitrarily on small cards).
- **Major Sections (`16px` / `xl`):** Large Hero banners and category showcase blocks.
- **Full Pill (`9999px`):** Reserved exclusively for avatars, toggle switches, circular pagination buttons, and explicit `shape="pill"` badges.

All resting borders are `1px` solid (`border-subtle` for structural dividers, `border-strong` for form controls). Focus rings use a `2px` Antique Gold outline with `2px` offset on keyboard-focused interactive controls.

## Components

### Buttons
Refined, tactile actions with subtle press feedback (`active:scale-[0.98]`) and `200ms` transitions.
- **Shape:** Gently rounded corners (`8px`).
- **Primary:** Midnight Navy fill with white label, `44px` height, `24px` horizontal padding; shifts to `navy-secondary` on hover.
- **Secondary:** Transparent fill with `1px` Midnight Navy border and text; inverts to filled Navy with white text on hover.
- **Accent:** Antique Gold fill paired with **Midnight Navy text** (for WCAG AA compliance), shifting to Burnished Gold on hover.
- **Ghost:** Transparent with Navy text and subtle `navy/5` hover tint.
- **Danger:** Signal Crimson fill with white text, shifting to Deep Crimson on hover.
- **Sizes:** `sm` (`36px` height, `16px` x-padding), `md` (`44px` height, `24px` x-padding), `lg` (`48px` height, `32px` x-padding), `icon` (`40px x 40px` square; target `44px` on touch-first mobile bars).

### Badges & Chips
Compact semantic indicators with `4px` tag radius (or `9999px` pill variant) and `4px 8px` padding at `12px` semibold.
- **Variants:** `navy` (subtle navy tint + navy text), `gold` (subtle gold tint + darkened bronze text `#8a5d14` for AA contrast), `neutral` (`surface-high` + `ink-variant`), `success` (emerald tint + `success`), `danger` (crimson tint + `danger`), `solidNavy`, and `solidGold` (navy text).

### Cards & Containers
Clean white Level 1 containers framed by `1px` `border-subtle`, `8px` radius, and `--shadow-surface`.
- **Sections:** Optional `CardHeader` (`16px 24px`, bottom border), `CardContent` (`20px 24px`), and `CardFooter` (`16px 24px`, top border).

### Inputs & Fields
Crisp white fields framed by `1px` `border-strong` (`8px` radius) that transition to an Antique Gold border with a soft `2px` gold ring on focus.
- **Field Layout:** Label positioned strictly above (`8px` gap), inline required asterisk in `danger`, error message below with `role="alert"` and `aria-invalid="true"`.
- **Sizes:** `sm` (`38px`), `md` (`42px`), `lg` (`48px`).

### Tables
High-scanability enterprise tables wrapped in `overflow-x-auto` rounded containers with `border-subtle` and `--shadow-surface`.
- **Header:** `surface-low` background, uppercase `12px` semibold `ink-muted` with `0.05em` tracking.
- **Rows:** Separated by `1px` `border-subtle` dividers, `12px 16px` cell padding, subtle `surface-low` hover wash (use token, not hard-coded hex).

### Navigation
- **Public Header:** Sticky `72px` white bar with bottom border, logo left, dropdown triggers (`Việc làm`, `Hồ sơ CV`) that MUST support keyboard focus/click/Escape as well as hover, and action buttons right.
- **Workspace Sidebar (HR & Admin):** Sticky `272px` Midnight Navy rail with `44px` minimum height items; active route uses solid Antique Gold with high-contrast text, inactive items use `white/75` with `white/10` hover tint.

### Modals, Switches & Toasts
- **Modal:** Centered dialog over `navy/40` backdrop with `12px` blur, `max-w-lg`, scrollable body, Escape-to-close, and MUST manage focus trap and return focus on close.
- **Switch:** Animated `role="switch"` toggle (`sm`: `20px x 36px`, `md`: `24px x 44px`), Antique Gold when checked, `navy/20` when unchecked; provide at least a `24px`–`44px` hit target wrapper.
- **Toast:** Fixed bottom-right stack (`aria-live="polite"`), white card with semantic `border` + icon (`success`, `error`, `info`), and dismiss button sized to at least `24px x 24px` (`32px–44px` preferred).

### Signature Component: JobCard
Compact recruitment listing card (`12px` radius, `border-subtle`, white surface, `48px x 48px` logo box on `surface-low`, title + company + salary/location chips).
- **Hover State:** Border shifts to `gold/60`, shadow lifts subtly, title shifts to darkened gold/navy.
- **Accessibility Contract:** Wrap card navigation inside a real semantic `<Link to="/jobs/:id">` (or primary link with stretched-link pattern) instead of a bare clickable `<article onClick={...}>`, and allow vertical growth (`min-h-[116px]`) so long Vietnamese titles or font scaling never clip.

## Do's and Don'ts

### Do:
- **Do** use semantic tokens from `frontend/app/app.css` (`navy`, `gold`, `surface`, `surface-low`, `border-subtle`, `ink`, `ink-muted`, `success`, `warning`, `danger`) for every new UI component.
- **Do** keep Antique Gold (`#c8963e`) scarce (<=10% of any viewport) and pair gold fills with Midnight Navy (`#0b132b`) text — or darken gold text to `#8a5d14` on white — to pass WCAG AA (4.5:1).
- **Do** use `font-variant-numeric: tabular-nums` on salaries, AI match scores, counts, and table numbers, keeping minimum text size at `12px` (`text-label-sm`).
- **Do** preserve `prefers-reduced-motion` alternatives that simplify transforms/durations without killing state visibility or transition feedback.
- **Do** use semantic `<Link>` / `<button>` elements, keyboard-accessible menus, focus-trapped modals, and `>= 44x44px` mobile touch targets (never `< 24x24px`).
- **Do** display `matchScore = null` (`status = needs_review`) with `warning` neutral copy ("Cần kiểm tra"), never as `0` points or red failure.

### Don't:
- **Don't** introduce purple, neon cyan, or rainbow AI gradients — FutureCV is Midnight & Gold, not a generic AI SaaS template.
- **Don't** place white text directly on `#c8963e` buttons, badges, or active sidebar items (fails WCAG AA contrast at ~2.77:1).
- **Don't** scatter raw Tailwind palette utilities (`bg-amber-*`, `text-emerald-*`, `bg-rose-*`, `bg-slate-*`) or hard-coded hex values (`#f1f3f5`, `#b08233`, `#93000a`) inside feature components.
- **Don't** use micro-text below `12px` (`text-[10px]`, `text-[11px]`) or undefined utility classes (`text-body-sm`, `py-0.2`).
- **Don't** put heavy blur/glassmorphism panels over data tables or CV documents, and don't fix card heights tightly (`h-[116px]`) where Vietnamese text can overflow or clip.
- **Don't** remove input focus indicators with global `outline: none !important` without providing an unmistakable keyboard focus ring on every focusable field.
