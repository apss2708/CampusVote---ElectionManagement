# Design System: CampusVote
**Project ID:** campusvote-election-platform

---

## 1. Visual Theme & Atmosphere

CampusVote embodies **institutional authority with democratic transparency** — a design language that communicates trust, precision, and civic responsibility without sacrificing approachability. The interface feels **structured, purposeful, and quietly confident**, like a well-run government service that respects both the voter's time and the gravity of their civic duty.

**Core Atmosphere:** "Civic minimalism with editorial authority"
- **Authority without authoritarianism** — structured grids, precise typography, restrained color
- **Transparency through clarity** — generous whitespace, unambiguous hierarchy, honest materials
- **Functional warmth** — subtle serif accents (Lora) for human moments, Inter for data clarity
- **Performance as trust** — fast, responsive, accessible by default

**Key Characteristics:**
- Single-source-of-truth design tokens — no inline styles, no arbitrary values
- Semantic color roles — every color has a named purpose, not just a hex code
- 8px base unit spacing system — consistent vertical rhythm everywhere
- Three elevation levels — surface (flat), card (whisper-soft), modal (floating)
- Rounded-corner hierarchy — 4px (controls), 8px (cards), 12px (panels), 9999px (pills)
- WCAG AA compliant by default — 4.5:1 text contrast, 3:1 UI contrast, 44px touch targets

---

## 2. Color Palette & Roles

### Neutral Foundation
| Role | Token | Hex | Usage |
|------|-------|-----|-------|
| Page Background | `--cv-bg` | `#F8FAFC` | Primary canvas — cool, calm, paper-like |
| Surface Primary | `--cv-surface` | `#FFFFFF` | Cards, modals, top-level containers |
| Surface Secondary | `--cv-surface-muted` | `#F1F5F9` | Alternating rows, secondary panels, hover states |
| Surface Tertiary | `--cv-surface-subtle` | `#E2E8F0` | Borders, dividers, disabled backgrounds |
| Border Subtle | `--cv-border-subtle` | `rgba(15, 23, 42, 0.08)` | Hairline separators, card edges |
| Border Standard | `--cv-border` | `rgba(15, 23, 42, 0.16)` | Input borders, focus rings, structural lines |

### Typography
| Role | Token | Hex | Usage |
|------|-------|-----|-------|
| Text Primary | `--cv-text` | `#0F172A` | Headlines, body copy, high-emphasis content |
| Text Secondary | `--cv-text-muted` | `#475569` | Supporting text, metadata, descriptions |
| Text Tertiary | `--cv-text-subtle` | `#94A3B8` | Placeholders, disabled text, timestamps |
| Text Inverse | `--cv-text-inverse` | `#F8FAFC` | Text on brand/dark surfaces |

### Brand (Civic Navy)
| Role | Token | Hex | Usage |
|------|-------|-----|-------|
| Brand Primary | `--cv-brand` | `#1E3A8A` | Primary CTAs, active navigation, key accents |
| Brand Hover | `--cv-brand-hover` | `#1E40AF` | Button hover, link hover |
| Brand Active | `--cv-brand-active` | `#172554` | Button active/pressed |
| Brand Subtle | `--cv-brand-subtle` | `#EFF6FF` | Badge backgrounds, selected states, focus rings |
| Brand Container | `--cv-brand-container` | `#DBEAFE` | Larger branded areas, info banners |

### Semantic State Colors
| Role | Token | Hex | Usage |
|------|-------|-----|-------|
| Success | `--cv-success` | `#059669` | Confirmations, completed states, positive metrics |
| Success Subtle | `--cv-success-subtle` | `#ECFDF5` | Success backgrounds, badges |
| Warning | `--cv-warning` | `#D97706` | Pending states, attention needed |
| Warning Subtle | `--cv-warning-subtle` | `#FFFBEB` | Warning backgrounds, badges |
| Danger | `--cv-danger` | `#DC2626` | Errors, destructive actions, critical alerts |
| Danger Subtle | `--cv-danger-subtle` | `#FEF2F2` | Error backgrounds, badges |
| Info | `--cv-info` | `#0EA5E9` | Informational states, secondary actions |
| Info Subtle | `--cv-info-subtle` | `#EFF6FF` | Info backgrounds, badges |

---

## 3. Typography Rules

### Font Families
| Role | Token | Stack |
|------|-------|-------|
| Sans (UI) | `--cv-font-sans` | `'Inter', system-ui, -apple-system, BlinkMacSystemFont, sans-serif` |
| Serif (Editorial) | `--cv-font-serif` | `'Lora', Georgia, serif` |
| Mono (Data) | `--cv-font-mono` | `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace` |

### Hierarchy & Scale
| Level | Token | Size | Weight | Line Height | Letter Spacing | Usage |
|-------|-------|------|--------|-------------|----------------|-------|
| Display | `--cv-text-display` | 3.5rem (56px) | 700 | 1.1 | -0.02em | Hero headlines, major page titles |
| H1 | `--cv-text-h1` | 2.5rem (40px) | 700 | 1.15 | -0.01em | Page titles, major section headers |
| H2 | `--cv-text-h2` | 2rem (32px) | 600 | 1.2 | -0.01em | Section headers, card titles |
| H3 | `--cv-text-h3` | 1.5rem (24px) | 600 | 1.25 | 0 | Subsection headers, widget titles |
| H4 | `--cv-text-h4` | 1.25rem (20px) | 600 | 1.3 | 0 | Minor headers, table headers |
| Body Large | `--cv-text-lg` | 1.125rem (18px) | 400 | 1.7 | 0 | Lead paragraphs, important body text |
| Body | `--cv-text-base` | 1rem (16px) | 400 | 1.65 | 0 | Default body copy |
| Body Small | `--cv-text-sm` | 0.875rem (14px) | 400 | 1.6 | 0 | Secondary text, metadata, form help |
| Caption | `--cv-text-xs` | 0.75rem (12px) | 500 | 1.5 | 0.02em | Labels, badges, timestamps, uppercase UI |
| Data | `--cv-text-data` | 0.875rem (14px) | 500 | 1.5 | 0 | Tabular numbers, IDs, verification codes |

### Specialized Styles
- **Kicker/Overline:** `--cv-text-xs`, 600 weight, uppercase, 0.08em tracking, brand color — for section eyebrows
- **Button Label:** `--cv-text-sm`, 600 weight, 0.01em tracking — all button text
- **Link Inline:** `--cv-text-base`, 500 weight, underline on hover — inline links in body text

---

## 4. Spacing & Layout System

### Base Unit: 8px
All spacing derives from 8px multiples.

| Token | Value | Usage |
|-------|-------|-------|
| `--cv-space-0` | 0 | Reset |
| `--cv-space-1` | 4px | Micro spacing (icon gaps, tight groups) |
| `--cv-space-2` | 8px | Base unit — component internal padding |
| `--cv-space-3` | 12px | Form field gaps, card content padding |
| `--cv-space-4` | 16px | Standard component padding, grid gutters |
| `--cv-space-5` | 20px | Section internal spacing |
| `--cv-space-6` | 24px | Card padding, form field groups |
| `--cv-space-8` | 32px | Section margins, major component gaps |
| `--cv-space-10` | 40px | Large section separation |
| `--cv-space-12` | 48px | Page-level section margins |
| `--cv-space-16` | 64px | Hero sections, major layout blocks |

### Container Widths
| Token | Value | Usage |
|-------|-------|-------|
| `--cv-container-sm` | 40rem (640px) | Narrow content (forms, articles) |
| `--cv-container-md` | 56rem (896px) | Standard content (dashboards, lists) |
| `--cv-container-lg` | 72rem (1152px) | Wide content (admin tables, grids) |
| `--cv-container-xl` | 88rem (1408px) | Full-width layouts (landing pages) |
| `--cv-container-full` | 100% | Edge-to-edge backgrounds |

### Grid System
- **12-column fluid grid** with 24px gutters (desktop), 16px (mobile)
- **Breakpoints:** Mobile < 640px, Tablet 640-1024px, Desktop > 1024px
- **Content max-width:** `--cv-container-lg` for most pages, `--cv-container-xl` for landing

---

## 5. Geometry & Shape

### Border Radius Scale
| Token | Value | Description | Usage |
|-------|-------|-------------|-------|
| `--cv-radius-none` | 0 | Sharp | Tables, full-bleed images |
| `--cv-radius-tight` | 4px | Slightly softened | Buttons, inputs, badges, pills |
| `--cv-radius-control` | 8px | Generous | Cards, dropdowns, modals, panels |
| `--cv-radius-panel` | 12px | Soft | Large containers, hero sections |
| `--cv-radius-pill` | 9999px | Fully rounded | Tags, avatar circles, progress pills |

### Shadows (Elevation System)
| Level | Token | Value | Usage |
|-------|-------|-------|-------|
| Flat | `--cv-shadow-none` | none | Default cards, surface level |
| Whisper | `--cv-shadow-whisper` | `0 1px 2px rgba(15,23,42,0.04), 0 1px 3px rgba(15,23,42,0.06)` | Cards on hover, subtle lift |
| Soft | `--cv-shadow-soft` | `0 4px 12px -2px rgba(15,23,42,0.08)` | Dropdowns, tooltips, floating panels |
| Floating | `--cv-shadow-floating` | `0 12px 24px -4px rgba(15,23,42,0.12), 0 4px 6px -2px rgba(15,23,42,0.08)` | Modals, drawers, toast notifications |
| Inner | `--cv-shadow-inner` | `inset 0 2px 4px rgba(15,23,42,0.04)` | Input focus, pressed buttons |

---

## 6. Component Stylings

### Buttons
| Variant | Shape | Background | Text | Border | Shadow | Padding | Min Height |
|---------|-------|------------|------|--------|--------|---------|------------|
| **Primary** | 8px | `--cv-brand` | Inverse | None | Whisper | 12px 24px | 44px |
| **Primary Hover** | 8px | `--cv-brand-hover` | Inverse | None | Soft | 12px 24px | 44px |
| **Primary Active** | 8px | `--cv-brand-active` | Inverse | None | Inner | 12px 24px | 44px |
| **Secondary** | 8px | Surface | Text Primary | `--cv-border` | Flat | 12px 24px | 44px |
| **Secondary Hover** | 8px | Surface Muted | Text Primary | `--cv-border` | Whisper | 12px 24px | 44px |
| **Ghost** | 8px | Transparent | Text Primary | None | Flat | 12px 24px | 44px |
| **Ghost Hover** | 8px | Surface Muted | Text Primary | None | Flat | 12px 24px | 44px |
| **Danger** | 8px | `--cv-danger` | Inverse | None | Whisper | 12px 24px | 44px |
| **Danger Ghost** | 8px | Transparent | `--cv-danger` | None | Flat | 12px 24px | 44px |
| **Small** | 6px | (variant) | (variant) | (variant) | (variant) | 8px 16px | 36px |
| **Large** | 10px | (variant) | (variant) | (variant) | (variant) | 16px 32px | 52px |

**Focus Ring (all):** `0 0 0 3px var(--cv-brand-subtle)` — visible, accessible, brand-tinted

### Inputs & Form Controls
| State | Border | Background | Text | Shadow |
|-------|--------|------------|------|--------|
| Default | `--cv-border` | Surface | Text Primary | Flat |
| Hover | `--cv-border` | Surface | Text Primary | Whisper |
| Focus | `--cv-brand` | Surface | Text Primary | `0 0 0 3px var(--cv-brand-subtle)` |
| Error | `--cv-danger` | Danger Subtle | Text Primary | `0 0 0 3px var(--cv-danger-subtle)` |
| Disabled | `--cv-border-subtle` | Surface Muted | Text Tertiary | Flat |

**Label:** Caption style, `--cv-space-2` gap above input
**Help Text:** Body Small, Text Tertiary, `--cv-space-1` gap below input
**Error Text:** Body Small, Danger color, `--cv-space-1` gap below input

### Cards & Containers
| Type | Radius | Background | Border | Shadow | Padding |
|------|--------|------------|--------|--------|---------|
| **Surface Card** | 8px | Surface | `--cv-border-subtle` | Flat | 24px |
| **Surface Card Hover** | 8px | Surface | `--cv-border` | Whisper | 24px |
| **Elevated Card** | 12px | Surface | `--cv-border-subtle` | Soft | 24px |
| **Panel** | 12px | Surface | `--cv-border` | Flat | 32px |
| **Hero Panel** | 16px | Surface | None | Soft | 48px |

### Badges & Tags
| Variant | Radius | Background | Text | Padding | Font |
|---------|--------|------------|------|---------|------|
| Default | Pill | Surface Muted | Text Secondary | 4px 10px | Caption |
| Brand | Pill | Brand Subtle | Brand | 4px 10px | Caption |
| Success | Pill | Success Subtle | Success | 4px 10px | Caption |
| Warning | Pill | Warning Subtle | Warning | 4px 10px | Caption |
| Danger | Pill | Danger Subtle | Danger | 4px 10px | Caption |
| Info | Pill | Info Subtle | Info | 4px 10px | Caption |

### Navigation
| Element | Style |
|---------|-------|
| **Top Bar** | Sticky, Surface, bottom border `--cv-border-subtle`, 16px vertical padding |
| **Brand Mark** | 40x40px, Brand background, Inverse text, 8px radius, semibold 14px |
| **Nav Items** | Ghost buttons, 12px 20px, Caption uppercase 0.08em tracking |
| **Active Nav** | Primary background, Inverse text, 8px radius |
| **User Menu** | Dropdown, Elevated Card, 12px radius, Soft shadow |

---

## 7. Data Display

### Tables
| Element | Style |
|---------|-------|
| **Container** | Surface Card, horizontal scroll on mobile |
| **Header** | Caption uppercase, Text Tertiary, 12px 16px, Surface Muted background |
| **Row** | 12px 16px, border-bottom `--cv-border-subtle` |
| **Row Hover** | Surface Muted background |
| **Cell Text** | Body Small, Text Primary |
| **Mono Data** | Data style (JetBrains Mono) for IDs, codes, numbers |

### Lists (Vertical)
| Element | Style |
|---------|-------|
| **Item Container** | 16px padding, border-bottom `--cv-border-subtle` |
| **Item Hover** | Surface Muted |
| **Leading** | Avatar (40px) or Icon (24px) |
| **Title** | Body, Text Primary |
| **Subtitle** | Body Small, Text Secondary |
| **Trailing** | Badge, Button Ghost, or Chevron |

### Data Cards (KPI/Stats)
| Element | Style |
|---------|-------|
| **Container** | Surface Card, 24px padding |
| **Label** | Caption uppercase, Text Tertiary |
| **Value** | H2 or Display, Text Primary, Tabular nums if numeric |
| **Trend** | Caption, Success/Warning/Danger, inline with label |
| **Icon** | 32x32, Brand Subtle bg, Brand color, 8px radius |

---

## 8. Feedback & Overlays

### Toast Notifications
| Type | Background | Icon | Border | Duration |
|------|------------|------|--------|----------|
| Success | Success Subtle | Check | Success | 5s |
| Error | Danger Subtle | X | Danger | 8s |
| Warning | Warning Subtle | Alert | Warning | 6s |
| Info | Info Subtle | Info | Info | 5s |

**Position:** Top-right, 24px from edges, stacked with 8px gap
**Animation:** Slide in from right + fade (200ms), slide out left + fade (150ms)

### Modals & Dialogs
| Element | Style |
|---------|-------|
| **Overlay** | `rgba(15,23,42,0.4)`, backdrop-blur-sm |
| **Container** | Surface, 12px radius, Floating shadow, max-width 560px |
| **Header** | 24px padding, border-bottom `--cv-border-subtle` |
| **Title** | H3, Text Primary |
| **Close** | Ghost button, top-right, 32x32px hit area |
| **Body** | 24px padding |
| **Footer** | 16px padding, border-top `--cv-border-subtle`, right-aligned actions |

### Tooltips
| Element | Style |
|---------|-------|
| **Container** | Text Primary bg, Text Inverse text, 6px radius |
| **Padding** | 8px 12px |
| **Font** | Body Small |
| **Arrow** | 6px, centered |
| **Offset** | 8px from trigger |
| **Animation** | Fade + scale (150ms) |

---

## 9. Motion & Interaction

### Timing Scale
| Token | Value | Usage |
|-------|-------|-------|
| `--cv-motion-instant` | 0ms | Immediate state changes |
| `--cv-motion-fast` | 150ms | Hover, focus, simple transitions |
| `--cv-motion-base` | 200ms | Default transitions, dropdowns, tooltips |
| `--cv-motion-smooth` | 300ms | Modals, drawers, complex state changes |
| `--cv-motion-slow` | 500ms | Page transitions, major reveals |

### Easing
| Token | Value | Usage |
|-------|-------|-------|
| `--cv-ease-out` | `cubic-bezier(0.25, 0.46, 0.45, 0.94)` | Default, most transitions |
| `--cv-ease-spring` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Bouncy reveals, success states |
| `--cv-ease-in-out` | `cubic-bezier(0.4, 0, 0.2, 1)` | Modals, drawers |

### Reduced Motion
Respect `prefers-reduced-motion: reduce` — disable all non-essential animations, keep instant state changes only.

---

## 10. Accessibility Baseline

- **Color Contrast:** All text meets WCAG AA (4.5:1), UI elements 3:1
- **Focus Visible:** 3px brand-tinted ring on ALL interactive elements
- **Touch Targets:** Minimum 44x44px for all interactive elements
- **Semantic HTML:** Proper heading hierarchy, landmarks, button/link roles
- **ARIA:** Labels, states, live regions for dynamic content
- **Keyboard:** Full keyboard navigation, visible focus order
- **Reduced Motion:** Respected globally
- **High Contrast:** Compatible with forced-colors mode

---

## 11. Responsive Behavior

| Breakpoint | Range | Container | Grid Gutters | Typography Scale |
|------------|-------|-----------|--------------|------------------|
| Mobile | < 640px | 100% - 32px | 16px | Base × 1.0 |
| Tablet | 640-1024px | 100% - 48px | 20px | Base × 1.0 |
| Desktop | > 1024px | `--cv-container-lg` | 24px | Base × 1.0 |
| Large Desktop | > 1440px | `--cv-container-xl` | 24px | Base × 1.0 |

**Mobile-First:** All components designed for mobile first, enhanced upward.

---

## 12. Design Tokens Reference (CSS Custom Properties)

```css
:root {
  /* Fonts */
  --cv-font-sans: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, sans-serif;
  --cv-font-serif: 'Lora', Georgia, serif;
  --cv-font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;

  /* Neutral */
  --cv-bg: #F8FAFC;
  --cv-surface: #FFFFFF;
  --cv-surface-muted: #F1F5F9;
  --cv-surface-subtle: #E2E8F0;
  --cv-border-subtle: rgba(15, 23, 42, 0.08);
  --cv-border: rgba(15, 23, 42, 0.16);

  /* Text */
  --cv-text: #0F172A;
  --cv-text-muted: #475569;
  --cv-text-subtle: #94A3B8;
  --cv-text-inverse: #F8FAFC;

  /* Brand */
  --cv-brand: #1E3A8A;
  --cv-brand-hover: #1E40AF;
  --cv-brand-active: #172554;
  --cv-brand-subtle: #EFF6FF;
  --cv-brand-container: #DBEAFE;

  /* Semantic */
  --cv-success: #059669;
  --cv-success-subtle: #ECFDF5;
  --cv-warning: #D97706;
  --cv-warning-subtle: #FFFBEB;
  --cv-danger: #DC2626;
  --cv-danger-subtle: #FEF2F2;
  --cv-info: #0EA5E9;
  --cv-info-subtle: #EFF6FF;

  /* Geometry */
  --cv-radius-none: 0;
  --cv-radius-tight: 4px;
  --cv-radius-control: 8px;
  --cv-radius-panel: 12px;
  --cv-radius-pill: 9999px;

  /* Shadows */
  --cv-shadow-none: none;
  --cv-shadow-whisper: 0 1px 2px rgba(15,23,42,0.04), 0 1px 3px rgba(15,23,42,0.06);
  --cv-shadow-soft: 0 4px 12px -2px rgba(15,23,42,0.08);
  --cv-shadow-floating: 0 12px 24px -4px rgba(15,23,42,0.12), 0 4px 6px -2px rgba(15,23,42,0.08);
  --cv-shadow-inner: inset 0 2px 4px rgba(15,23,42,0.04);

  /* Spacing */
  --cv-space-0: 0;
  --cv-space-1: 4px;
  --cv-space-2: 8px;
  --cv-space-3: 12px;
  --cv-space-4: 16px;
  --cv-space-5: 20px;
  --cv-space-6: 24px;
  --cv-space-8: 32px;
  --cv-space-10: 40px;
  --cv-space-12: 48px;
  --cv-space-16: 64px;

  /* Typography */
  --cv-text-display: 3.5rem;
  --cv-text-h1: 2.5rem;
  --cv-text-h2: 2rem;
  --cv-text-h3: 1.5rem;
  --cv-text-h4: 1.25rem;
  --cv-text-lg: 1.125rem;
  --cv-text-base: 1rem;
  --cv-text-sm: 0.875rem;
  --cv-text-xs: 0.75rem;
  --cv-text-data: 0.875rem;

  /* Motion */
  --cv-motion-instant: 0ms;
  --cv-motion-fast: 150ms;
  --cv-motion-base: 200ms;
  --cv-motion-smooth: 300ms;
  --cv-motion-slow: 500ms;
  --cv-ease-out: cubic-bezier(0.25, 0.46, 0.45, 0.94);
  --cv-ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
  --cv-ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);
}
```

---

## 13. Component Prompts for Stitch Generation

When generating new screens with Stitch, use these precise prompts:

### Landing Page
> "Sophisticated civic landing page with generous whitespace. Hero: centered headline in Display (3.5rem, 700 weight, Lora), subtext in Body Large (1.125rem, 400 weight, Inter). Primary CTA: pill-shaped button (8px radius) in Civic Navy (#1E3A8A) with 12px 24px padding, 44px min height, whisper shadow on hover. Trust strip: 6 badge items in Brand Subtle (#EFF6FF) with Civic Navy text, 4px 10px padding, pill-shaped. Social proof: 3-column card grid with Elevated Cards (12px radius, Soft shadow), each with quote in Body Large (Lora italic), author in Caption uppercase. Features: 3-column grid with icon + H3 + Body, icon in Brand Subtle circle. Pricing: 3 tiers in Surface Cards (8px radius, Whisper hover), middle tier highlighted with 2px Civic Navy border. CTA section: Brand Container background, centered H1 + Body + dual CTAs (Primary + Ghost). Footer: Brand mark + 4 utility links + copyright in Text Tertiary."

### Admin Dashboard
> "Institutional admin dashboard with sidebar navigation. Layout: 280px fixed sidebar + fluid main. Sidebar: Surface background, border-right subtle, Brand mark top (40x40px, 8px radius), nav items as Ghost buttons (Caption uppercase, 0.08em tracking, 12px 20px), active state = Primary background + Inverse text. Main: 32px padding, H1 page title (2.5rem, 700 weight, Inter), KPI row: 4 Data Cards (Surface Card, 24px padding, Caption uppercase label + H2 value in tabular Data font). Tables: Surface Card container, Caption uppercase headers in Text Tertiary on Surface Muted, rows 12px 16px with subtle border-bottom, hover = Surface Muted. Actions: Ghost buttons with inline icons."

### Voter Portal
> "Secure voter portal with centered single-column flow. Page: min-height 100vh, centered container max-width 480px, 32px side padding. Progress: 6-step horizontal indicator, 8px dots, Current = Civic Navy 12px, Done = Civic Navy 8px, Pending = Border Subtle. Stages: Welcome (Hero Panel 16px radius, centered fingerprint SVG 200px, H1 + Body + consent checkbox in Surface Card), Verify (centered animated fingerprint, status text in Body Large), Select (Surface Card, Candidate cards in vertical list: 12px radius, 16px padding, radio on left, avatar 48px + H4 name + Body party, selected = Brand Subtle bg + 2px Civic Navy border), Confirm (Elevated Card, large avatar 80px, H2 name, optional token input), Receipt (centered checkmark 80px Success, H1 'Vote Recorded', Data Card with monospace receipt ID, blockchain block, verification status). All buttons: Primary (44px min), Ghost (44px min), full-width on mobile."

---

## 14. Implementation Checklist

### Core Setup
- [ ] Replace all inline styles with design token classes
- [ ] Create utility CSS classes for all tokens
- [ ] Build component library (Button, Input, Card, Badge, Modal, Toast, Table, Avatar, Dropdown, Tooltip)
- [ ] Implement focus-visible system globally
- [ ] Add reduced-motion media query

### Pages to Refactor
- [ ] PublicLanding.jsx — apply landing page spec
- [ ] AdminPage.jsx — apply dashboard spec
- [ ] VoterUI.jsx — apply voter portal spec
- [ ] ObserverDashBoard.jsx — apply dashboard + charts spec
- [ ] LoginPage.jsx / SignupPage.jsx — apply form spec
- [ ] CandidatePortal.jsx — apply dashboard variant
- [ ] StudentManagement.jsx — apply table/list spec
- [ ] VerificationPortal.jsx — apply verification spec
- [ ] DemoPage.jsx — apply landing variant

### Quality Gates
- [ ] Zero inline `style={{}}` attributes
- [ ] Zero hardcoded colors, spacing, radii, shadows
- [ ] All interactive elements have 44px min touch target
- [ ] All focus states visible and brand-tinted
- [ ] All text meets WCAG AA contrast
- [ ] Responsive at all 4 breakpoints
- [ ] Dark mode support (if needed later)

---

*This DESIGN.md is the single source of truth for all CampusVote UI decisions. Every pixel should trace back to a token defined here.*