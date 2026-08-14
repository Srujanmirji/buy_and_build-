# Buy & Build — Design System & UI Primitives

## Design Tokens & Palette

Defined in `frontend/tailwind.config.js`, which is the source of truth. Six brand
colours, applied as a light theme: warm cream ground, forest text, gold accents.

### Brand colours

| Name        | Hex       | Role                                                 |
| ----------- | --------- | ---------------------------------------------------- |
| Forest Deep | `#0B2318` | Primary text, darkest tone                           |
| Forest      | `#123A26` | Secondary surfaces, gradients, panel fills           |
| Gold        | `#D9A857` | Primary accent — kickers, labels, CTAs               |
| Gold Bright | `#EFC97C` | Highlight accent — emphasised headline words, logo   |
| Cream       | `#F3EFE4` | Page ground; primary text when on dark surfaces      |
| Cream Dim   | `#C9CFC6` | Muted body copy, so it never competes with headlines |

**Gold is never body text on a light surface.** Gold on Cream measures 1.89:1,
well below the 4.5:1 WCAG AA floor. On cream it is decorative only — fills,
rules, borders. As text it belongs on forest, where it clears AA comfortably.

### Semantic tokens

`surface` / `on-surface` / `primary` / `secondary` / `outline` map onto the six
above. Prefer these over raw palette classes in new code.

### A note on the raw palettes

Most of the app was written against raw Tailwind classes (`slate-*`, `amber-*`,
`emerald-*`) rather than semantic tokens — roughly 3,900 usages. Those scales are
therefore **remapped** in `tailwind.config.js` onto the brand palette, so existing
markup renders in the theme without being rewritten.

Two consequences worth knowing before editing colours:

- Tailwind config changes do **not** hot-reload. Restart the dev server after
  editing, or you will see a half-applied theme and chase ghosts.
- `Card` sets its own background, so passing `className="bg-…"` to it silently
  loses. Give it a surface prop rather than fighting the cascade.

### Typography Strategy

- **Headings & Display**: Manrope (`font-heading`, `display-lg`, `headline-lg`, `headline-md`, `title-lg`)
- **Body & Labels**: Inter (`font-body`, `body-lg`, `body-md`, `body-sm`, `label-md`, `label-sm`)

### Elevation & Shadows

- **Card Shadow**: `boxShadow.card` (`0px 4px 20px rgba(16, 29, 45, 0.05)`)
- **Interactive Card Shadow**: `boxShadow.card-hover` (`0px 8px 30px rgba(16, 29, 45, 0.1)`)

## Reusable UI Primitives (`@buybuild/ui`)

1. **`Button`** (`@buybuild/ui/Button`): Primary, secondary, outline, ghost, disabled, loading spinner.
2. **`Input`** (`@buybuild/ui/Input`): Text input with label, error states, and helper text.
3. **`Badge`** (`@buybuild/ui/Badge`): Pill and rounded badges for status indicators (SALE, Verified, Premium).
4. **`Card`** (`@buybuild/ui/Card`): Surface container with elevation shadow and interactive hover states.
5. **`Tabs`** (`@buybuild/ui/Tabs`): Accessible tab list navigation.
6. **`Modal`** (`@buybuild/ui/Modal`): Accessible modal dialog with backdrop blur and Escape key handler.
7. **`Skeleton`** (`@buybuild/ui/Skeleton`): Pulse loading skeleton for text, avatars, and cards.
8. **`EmptyState`** (`@buybuild/ui/EmptyState`): Empty state placeholder with title, description, and action button.
9. **`ContactPanel`** (`@buybuild/ui/ContactPanel`): Discriminated union contact panel (`locked`, `unlocked`, `public`) enforcing zero phone leakage when locked.

## Task Status

- **TASK 01**: Completed (Foundation & Router setup).
- **TASK 02**: Completed (Design tokens & Reusable UI Primitives).
