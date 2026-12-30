# Chiya Guff — Brand & Design System

**Tagline:** One cup. Two strangers. Endless possibilities.

## 1. Visual Direction
Inspired by Nepalese tea culture (warmth, earthenware, morning light, unhurried conversation) paired with sharp editorial clarity for founders, builders, and thinkers.

- **No generic AI tropes**: No neon gradients, no glassmorphism, no repetitive oversized rounded cards, no decorative micro-animations.
- **Hierarchy through contrast & typography**: Crisp `#1C1917` deep charcoal ink on `#F7F3EE` warm cream, structured with `#E8DFD5` sand borders and purposeful `#3D2B1F` espresso primary accents with `#B86B35` spiced amber highlights (60-30-10 rule).

## 2. Color Tokens
| Token | Hex | Usage |
|---|---|---|
| `primary` | `#3D2B1F` | Primary CTA fills, active pills, key highlights (white text) |
| `accent` | `#B86B35` | Spiced amber secondary highlights |
| `dark` | `#1C1917` | Primary text, high-contrast headers, dark buttons |
| `background` | `#F7F3EE` | App & dashboard canvas (60% warm cream) |
| `surface` | `#FFFFFF` | Elevated cards, sheets, input backgrounds (30% surface) |
| `textSecondary` | `#6F675E` | Metadata, timestamps, helper text |
| `border` | `#E8DFD5` | 1px structural sand dividers & input borders |
| `success` | `#217A55` | Confirmed meetups, verified badges, resolved problems |
| `error` | `#C93B3B` | Validation errors, destructive actions, report flags |

## 3. Typography
- **Display / Editorial Headings**: `Fraunces` (or platform serif fallback `Georgia` on mobile / `Fraunces` via Google Fonts on web) — warm, human, editorial authority.
- **Interface / Body**: `Inter` (mobile & web) — crisp legibility at 14–16px with tabular numerals for dates, durations, and counts.
- **Scale**:
  - `display`: 28px / 34px, `-0.02em`
  - `h1`: 24px / 30px, `-0.015em`
  - `h2`: 20px / 26px
  - `h3`: 17px / 22px, weight 600
  - `body`: 15px / 22px, weight 400
  - `caption`: 13px / 18px, `#777777`

## 4. Layout & Accessibility
- Minimum touch target: `44x44pt` on iOS/Android.
- WCAG AA contrast: `#101010` on `#C3FF7D` (contrast > 13:1) and `#101010` on `#FAFAF7` (contrast > 18:1).
- Responsive breakpoints on Dashboard (`sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`) with collapsible drawer navigation on mobile/tablet.
