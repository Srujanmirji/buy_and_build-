---
name: Industrial Integrity
colors:
  surface: '#f8fafb'
  surface-dim: '#d8dadb'
  surface-bright: '#f8fafb'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f2f4f5'
  surface-container: '#eceeef'
  surface-container-high: '#e6e8e9'
  surface-container-highest: '#e1e3e4'
  on-surface: '#191c1d'
  on-surface-variant: '#3e4946'
  inverse-surface: '#2e3132'
  inverse-on-surface: '#eff1f2'
  outline: '#6e7a76'
  outline-variant: '#bdc9c5'
  surface-tint: '#006b5b'
  primary: '#005e50'
  on-primary: '#ffffff'
  primary-container: '#087968'
  on-primary-container: '#a3fee9'
  inverse-primary: '#7cd7c2'
  secondary: '#7e5700'
  on-secondary: '#ffffff'
  secondary-container: '#feba39'
  on-secondary-container: '#6f4c00'
  tertiary: '#475466'
  on-tertiary: '#ffffff'
  tertiary-container: '#5f6c7f'
  on-tertiary-container: '#e4edff'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#98f3de'
  primary-fixed-dim: '#7cd7c2'
  on-primary-fixed: '#00201a'
  on-primary-fixed-variant: '#005144'
  secondary-fixed: '#ffdeac'
  secondary-fixed-dim: '#feba39'
  on-secondary-fixed: '#281900'
  on-secondary-fixed-variant: '#5f4100'
  tertiary-fixed: '#d6e3fa'
  tertiary-fixed-dim: '#bac7dd'
  on-tertiary-fixed: '#0f1c2c'
  on-tertiary-fixed-variant: '#3b4859'
  background: '#f8fafb'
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
    fontWeight: '700'
    lineHeight: 40px
    letterSpacing: -0.01em
  headline-lg-mobile:
    fontFamily: Manrope
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 32px
  headline-md:
    fontFamily: Manrope
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
  title-lg:
    fontFamily: Manrope
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  label-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.01em
  label-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  unit: 4px
  container-max: 1280px
  gutter: 24px
  margin-desktop: 64px
  margin-mobile: 16px
  stack-sm: 8px
  stack-md: 16px
  stack-lg: 32px
---

## Brand & Style
The design system is built on the pillars of reliability, precision, and architectural clarity. It caters to the Indian construction and real estate market by balancing a "premium white" aesthetic with high-utility functionality. 

The style is **Corporate / Modern** with a focus on high-fidelity minimalism. It avoids excessive ornamentation, relying instead on structured layouts, purposeful whitespace, and a sophisticated color palette to evoke a sense of professional trustworthiness and institutional scale.

## Colors
The palette is rooted in **Deep Teal**, a color that signifies growth and stability, paired with **Dark Navy** for authoritative typography. 

- **Primary Tier:** Use Deep Teal for all primary actions and brand identifiers. The Soft Teal active state provides a subtle touch interaction feedback without breaking the premium aesthetic.
- **Accent Tier:** Muted Gold is reserved exclusively for high-value indicators: premium listings, subscriber badges, and star ratings. Use the Soft Gold background for highlight banners or promotional sections.
- **Semantic Tier:** Success and Error colors are desaturated to remain harmonious with the professional tone.
- **Neutral Tier:** The background strategy uses a "triple-white" approach—off-white for the canvas, pure white for interactive surfaces (cards), and a cool grey-tinted white for secondary utility areas.

## Typography
This design system utilizes a dual-font strategy. **Manrope** provides a modern, geometric character for headings, ensuring a distinct and "architectural" feel. **Inter** is used for all body text and UI labels to ensure maximum legibility at small sizes, crucial for technical specifications and data-heavy marketplace listings.

Always use Dark Navy (#101D2D) for headings to maintain high contrast against the light backgrounds. Body text should typically use a slightly softened version of the navy (approx. 80% opacity) to reduce eye strain during long reading sessions.

## Layout & Spacing
The layout follows a **Fixed Grid** model for desktop to maintain a premium "magazine" feel, transitioning to a fluid model for mobile devices. 

- **Desktop:** 12-column grid, 1280px max-width, 24px gutters.
- **Tablet:** 8-column grid, fluid width, 24px margins.
- **Mobile:** 4-column grid, fluid width, 16px margins.

Spacing follows a strict 4px baseline. Components like cards and sections should prioritize vertical "stack" spacing of 32px or 48px to create an airy, uncrowded atmosphere that reflects the premium brand positioning.

## Elevation & Depth
Depth is conveyed through a combination of **Tonal Layers** and **Subtle Shadows**. 

- **Surface Tiers:** The canvas (#FCFCFA) is the lowest level. Cards (#FFFFFF) sit atop this. For complex layouts, use the Secondary background (#F5F7F8) to group related content blocks.
- **Shadows:** Use a single, highly-diffused shadow style for elevated elements (cards, menus). 
  - *Style:* `0px 4px 20px rgba(16, 29, 45, 0.05)`. 
  - *Character:* The shadow is tinted with the Dark Navy primary color rather than pure black, ensuring it feels integrated with the palette.
- **Outlines:** All cards and interactive fields should feature a thin 1px border using #E1E7E5 to maintain structural definition even on the whitest backgrounds.

## Shapes
The shape language is "Soft-Square," reflecting the precision of construction materials while maintaining modern friendliness.

- **Cards:** 16px corner radius for large containers; 12px for smaller nested cards.
- **Buttons:** 10px-12px radius to balance between a professional blocky look and modern accessibility.
- **Inputs:** Match the button radius (12px) for visual consistency in forms.
- **Chips/Badges:** Full pill-shape (999px) to distinguish them from structural elements like buttons or cards.

## Components
- **Buttons:** Primary buttons use Deep Teal with white text. Height is 48px for prominence, with a minimum of 44px for secondary actions. Use a subtle inner glow or thin border for ghost buttons.
- **Input Fields:** 1px #E1E7E5 border, 12px padding. Focused state uses a 2px Deep Teal border with no outer glow to keep the look "crisp."
- **Cards:** White background, 16px radius, thin neutral border, and the diffused navy-tinted shadow. Content inside cards should have at least 24px of internal padding.
- **Chips:** Pill-shaped. Use Soft Teal (#EAF7F4) for category filters and Soft Gold (#FFF6DE) for "Featured" or "Premium" statuses.
- **Lists:** Use thin horizontal dividers (#E1E7E5). List items should have a 16px vertical padding to ensure high touch targets.
- **Icons:** Use 2px stroke-weight linear icons. Avoid filled icons unless used as active indicators in the bottom navigation bar.
- **Price Displays:** Use Manrope Bold. For "Buy & Build" special pricing or discounts, use Deep Teal; for premium/subscription pricing, use Muted Gold.