# Buy & Build — Design System & UI Primitives

This file covers the **website**. The mobile app's design system, its iPhone and
Android differences and its decision log are in
[apps/mobile/DESIGN.md](../../apps/mobile/DESIGN.md).

## Design Tokens & Palette

Defined in `apps/web/tailwind.config.js`, which is the source of truth. Four supplied
brand colours anchor a crisp light theme: off-white ground, navy text and structure,
blue interaction states, and orange calls to action.

### Brand colours

| Name      | Hex       | Role                                                   |
| --------- | --------- | ------------------------------------------------------ |
| Off-white | `#F9F9F9` | Page ground and light surfaces                         |
| Blue      | `#004E72` | Selected states, links, filters, and secondary actions |
| Navy      | `#092634` | Primary text, navigation structure, and dark bands     |
| Orange    | `#FF6E42` | Premium moments and primary calls to action            |

**Orange is never body text on a light surface.** It is reserved for fills, small
decorative marks, and large bold accents. Body copy and interactive text use navy or
blue so contrast remains dependable.

### Semantic tokens

`surface` / `on-surface` / `primary` / `secondary` / `outline` map onto the six
above. Prefer these over raw palette classes in new code.

### A note on the raw palettes

Most of the app was written against raw Tailwind classes (`slate-*`, `amber-*`,
`emerald-*`) rather than semantic tokens. Those scales are therefore **remapped** in
`tailwind.config.js` onto tints and shades derived from the four-colour brand system,
so every existing route renders cohesively without per-page colour overrides.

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
