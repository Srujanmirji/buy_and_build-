---
name: Industrial Integrity
colors:
  surface: '#f8f9fa'
  surface-dim: '#d8dadb'
  surface-bright: '#f8f9fa'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f4f5'
  surface-container: '#eceeef'
  surface-container-high: '#e7e8e9'
  surface-container-highest: '#e1e3e4'
  on-surface: '#191c1d'
  on-surface-variant: '#3f4946'
  inverse-surface: '#2e3132'
  inverse-on-surface: '#eff1f2'
  outline: '#6f7976'
  outline-variant: '#bec9c4'
  surface-tint: '#186a5b'
  primary: '#00443a'
  on-primary: '#ffffff'
  primary-container: '#005e50'
  on-primary-container: '#8ad5c3'
  inverse-primary: '#8ad5c3'
  secondary: '#7e5700'
  on-secondary: '#ffffff'
  secondary-container: '#feba39'
  on-secondary-container: '#6f4c00'
  tertiary: '#303d4e'
  on-tertiary: '#ffffff'
  tertiary-container: '#475466'
  on-tertiary-container: '#bbc8de'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#a6f1de'
  primary-fixed-dim: '#8ad5c3'
  on-primary-fixed: '#00201a'
  on-primary-fixed-variant: '#005144'
  secondary-fixed: '#ffdeac'
  secondary-fixed-dim: '#feba39'
  on-secondary-fixed: '#281900'
  on-secondary-fixed-variant: '#604100'
  tertiary-fixed: '#d6e3fa'
  tertiary-fixed-dim: '#bac7dd'
  on-tertiary-fixed: '#0f1c2c'
  on-tertiary-fixed-variant: '#3b4859'
  background: '#f8f9fa'
  on-background: '#191c1d'
  surface-variant: '#e1e3e4'
typography:
  display-lg:
    fontFamily: Manrope
    fontSize: 48px
    fontWeight: '700'
    lineHeight: 56px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Manrope
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 40px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Manrope
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
  headline-sm:
    fontFamily: Manrope
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  title-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.05em
  headline-lg-mobile:
    fontFamily: Manrope
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 36px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  unit: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  gutter: 24px
  margin-mobile: 16px
  margin-desktop: 48px
---

## Brand & Style
The design system is engineered for industrial precision and professional reliability. It targets B2B stakeholders in manufacturing, logistics, and heavy industry who require high-density information presented with absolute clarity.

The visual style is **Corporate / Modern** with a focus on functional utility. It balances a sturdy, trustworthy foundation (Navy/Ink) with energetic industrial accents (Gold/Primary). The interface prioritizes high legibility and a logical hierarchy, avoiding decorative flourishes in favor of structured data presentation and efficient workflows. The emotional response should be one of competence, durability, and operational excellence.

## Colors
The palette is grounded in the industrial landscape. 
- **Primary (Teal):** Used for primary actions, success states, and brand identification.
- **Gold:** Reserved for high-value highlights, specific "Premium" or "Pro" features, and secondary calls to action.
- **Navy & Ink:** Establish the structural framework and primary text levels.
- **Paper & Surface:** Provide a clean, off-white background that reduces eye strain during long working sessions compared to pure white.
- **Semantic Colors:** Success and Error tokens are high-contrast for immediate recognition of system status.

## Typography
The system utilizes a dual-font approach to differentiate between structural guidance and content consumption.
- **Headings (Manrope):** A modern, geometric grotesque that provides a clean, technical character to the interface hierarchy. Use for all page titles, section headers, and large data callouts.
- **Body & Labels (Inter):** Chosen for its exceptional legibility in data-heavy environments. Used for all body text, input fields, button labels, and small metadata.

**Data Integrity Rule:** When displaying numerical statistics or metrics where data is currently unavailable or pending, use a neutral em-dash "—" placeholder. Never use "0" or placeholder figures to fill visual gaps.

## Layout & Spacing
This design system employs a **12-column fluid grid** for desktop and a **4-column grid** for mobile. The rhythm is based on a 4px baseline shift to ensure mathematical alignment across all components.

- **Desktop:** 24px gutters with 48px outer margins.
- **Tablet:** 16px gutters with 32px outer margins.
- **Mobile:** 16px gutters with 16px outer margins.

**Plan Benefits Layout:** When displaying plan features or benefits, utilize a strict 2x2 grid. Each cell must contain one of the four standard pillars: Full contact access, Material discounts, Priority support, or Early access. This ensures consistency across different product tiers.

## Elevation & Depth
Elevation is communicated through **tonal layers** and **low-contrast outlines** rather than heavy shadows. This maintains a flat, industrial aesthetic that feels integrated with the hardware it often monitors.

- **Level 0 (Floor):** Use `paper` for the main application background.
- **Level 1 (Card):** Use `surface` (White) with a 1px `border` stroke. No shadow.
- **Level 2 (Dropdowns/Modals):** Use `surface` with a subtle, tight shadow (0px 4px 12px, 5% opacity Ink) to provide necessary separation from the base layers.
- **Interactive States:** On hover, cards may transition to a slightly thicker border or use a `surface_muted` background to indicate interactivity.

## Shapes
The shape language is systematic and precise.
- **Components:** A standard 8px (0.5rem) corner radius is applied to all buttons, input fields, and cards to soften the industrial aesthetic without appearing overly casual.
- **Icons:** All icons must follow the Lucide set specification. Icons are rendered as inline SVGs with a stroke width of 1.5px and a default bounding box of 20px. Material Symbols or filled icon sets are strictly prohibited to maintain a clean, wireframe-like precision.

## Components
- **Buttons:** 
  - Primary: `primary` background, 8px radius, white text. Hover uses `primary-hover`.
  - Secondary: `gold` background, 8px radius, `navy` text. Hover uses `gold-hover`.
- **Input Fields:** 1px `border` stroke, `surface` background, 8px radius. Text uses `ink`, placeholder uses `text-muted`.
- **Cards:** White background, 1px `border` stroke, 8px radius. Content padding should follow the `lg` (24px) spacing token.
- **Chips/Badges:** Use `surface-muted` for neutral tags and `primary` (low opacity) for active status. 4px radius.
- **Lists:** Clean rows with 1px `border-bottom` separators. Use `text-secondary` for supporting metadata.
- **Iconography:** Use consistent 20px Lucide-style icons. Icons should inherit the color of the text they accompany, except in status-specific cases (e.g., Error/Success).