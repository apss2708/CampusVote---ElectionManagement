# Design System: CampusVote
**Project ID:** campusvote-election-system

## 1. Visual Theme & Atmosphere

**Atmosphere:** Clean, institutional, trustworthy, utilitarian.
**Mood:** Formal, authoritative, accessible.
**Philosophy:** Government/civic design — prioritize clarity, legibility, and reliability over decorative flourishes. The interface should feel like an official election portal: stable, unambiguous, and easy to use under pressure.

## 2. Color Palette & Roles

| Descriptive Name | Hex Code | Functional Role |
|------------------|----------|-----------------|
| Slate-Navy (Primary Brand) | `#1e3a8a` | Primary actions, active states, brand emphasis |
| Navy-Deep | `#1e40af` | Hover states, pressed buttons |
| Brand-Shadow | `rgba(30, 58, 138, 0.1)` | Subtle card glows, soft backgrounds |
| Sky-Bright | `#0ea5e9` | Secondary accents, informational highlights |
| Slate-Deep | `#0f172a` | Primary text, headings, critical labels |
| Slate-Muted | `#475569` | Secondary text, captions, helper text |
| Slate-Soft | `#94a3b8` | Disabled states, placeholders, borders |
| Background-Paper | `#f8fafc` | Main page background |
| Surface-White | `#ffffff` | Card backgrounds, modal surfaces |
| Surface-Light | `#f1f5f9` | Secondary surfaces, stat card backgrounds |
| Surface-Muted | `#e2e8f0` | Tertiary surfaces, dividers |
| Line-Faint | `rgba(15, 23, 42, 0.08)` | Subtle borders, dividers |
| Line-Strong | `rgba(15, 23, 42, 0.16)` | Strong borders, input outlines |
| Success-Emerald | `#059669` | Confirmation states, success indicators |
| Danger-Red | `#dc2626` | Error states, destructive actions |
| Warning-Amber | `#d97706` | Warning states, caution indicators |
| Glass-White | `rgba(255, 255, 255, 0.85)` | Header backdrop, overlay surfaces |

## 3. Typography Rules

**Font Families:**
- **Sans-serif (UI):** `Inter`, system-ui, -apple-system, sans-serif — Used for all body text, labels, buttons, and data.
- **Serif (Headings):** `Lora`, Georgia, serif — Used for page titles, section headings, and hero copy to convey institutional gravitas.

**Type Scale (px):**
- `text-xs`: 0.75rem — Captions, helper text
- `text-sm`: 0.875rem — Labels, small data
- `text-base`: 1rem — Body copy, default text
- `text-lg`: 1.125rem — Subheadings, emphasis
- `text-xl`: 1.25rem — Section titles
- `text-2xl`: 1.5rem — Page sub-headers
- `text-3xl`: 1.875rem — Major section headings
- `text-4xl`: 2.25rem — Hero headings
- `text-hero`: 3rem — Landing page main heading

**Characteristics:** Letter-spacing -0.03em on headings for tight, editorial feel. Line-height 1.65 for body readability.

## 4. Component Stylings

**Buttons:**
- Shape: Rounded pill/capsule (radius 8px), primary buttons slightly softer
- Primary: Slate-Navy background, white text, subtle drop shadow on hover
- Secondary: Transparent background, Slate-Muted text, thin border
- Ghost: Transparent, no border, Slate-Muted text
- Touch target: Minimum 44px height for accessibility
- Transition: 150ms ease on all state changes

**Cards/Containers:**
- Corner roundness: 12px panels, 8px controls, 4px tight elements
- Background: Surface-White (#ffffff) or Surface-Light (#f1f5f9)
- Border: 1px Line-Faint, subtle shadow on hover
- Shadow: Whisper-soft diffused shadow (0 1px 3px), slightly deeper on hover (0 4px 12px)
- Glass header: Backdrop blur with white translucent background

**Inputs/Forms:**
- Stroke: 1px Line-Strong, rounded 8px corners
- Background: Surface-White
- Focus: Slate-Navy border, soft blue ring shadow
- Minimum height: 44px for mobile touch targets
- Placeholder: Slate-Soft at 50% opacity

**Tables:**
- Header cells: Uppercase, letter-spaced, Slate-Muted text, 0.75rem font
- Body cells: Slate-Deep text, 0.875rem font
- Row borders: 1px Line-Faint
- Horizontal scroll on mobile for wide tables

**Navigation Tabs:**
- Pill-shaped (999px radius), Slate-Muted inactive, Slate-Navy active
- Active state: Brand-Soft background with subtle shadow
- Mobile: Full-width drawer menu on screens under 800px

## 5. Layout Principles

**Spacing:** 8px base rhythm. Gap scale: 0.5rem / 1rem / 1.5rem / 2rem. Section padding: 3rem. Inner padding: 2rem.

**Containers:** Max-width 72rem (1152px) for primary content, 80rem for wide layouts. Fluid horizontal padding (clamp 1rem to 2.5rem).

**Responsiveness:** Mobile-first. Single column on phones, two-column grid on tablets (768px+), three-column on desktops (1024px+). Sidebar collapses to drawer on mobile.

**Accessibility:** WCAG contrast ratios (4.5:1 minimum), focus-visible outlines (2px Slate-Navy), reduced motion support, touch targets minimum 44px.

**iOS Compatibility:** No CSS container queries (unsupported on Safari iOS). Standard `@media` queries used instead. Fixed chart heights with relative positioning for stable rendering.
