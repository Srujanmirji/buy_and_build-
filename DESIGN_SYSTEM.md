# Buy & Build — Design System & UI Primitives

## Design Tokens & Palette

The design system baseline is derived from `stitch_buy_build_design_system/industrial_integrity_1/DESIGN.md`.

### Color Palette Tokens

- **Canvas / Background (`surface`)**: `#F8FAFB`
- **Card / Container (`surface-container-lowest`)**: `#FFFFFF`
- **Subtle Background (`surface-container-low`)**: `#F2F4F5`
- **Brand Primary (`primary-container` / `primary`)**: `#087968` / `#005E50` (Deep Teal)
- **Brand Secondary (`secondary-container` / `secondary`)**: `#FEBA39` / `#7E5700` (Muted Gold)
- **Text Primary (`on-surface`)**: `#191C1D` (Dark Navy / High Contrast)
- **Text Secondary (`on-surface-variant`)**: `#3E4946`
- **Borders & Dividers (`outline` / `outline-variant`)**: `#6E7A76` / `#BDC9C5`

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
