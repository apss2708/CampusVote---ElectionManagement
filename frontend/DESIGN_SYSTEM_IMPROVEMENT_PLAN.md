# CampusVote — Design System Improvement Plan

**Project:** CampusVote Election System  
**Frontend:** `/Users/ayush/CampusVote/frontend` (Vite + React 18 + framer-motion)  
**Status:** Current design is fragmented across three token sets (frontend `index.css`, `shared-ui/tokens.css`, `observer-dashboard/tailwind.config.js`) with heavy inline styling, no reusable component library, invalid CSS functions (`color-mix-fallback`), undefined CSS variables (`--surface-sunken`, `--shadow-premium`), and no dark mode or formal accessibility layer.

This plan consolidates everything into a single, versioned, WCAG 2.1 AA design system.

---

## 0. Current State Analysis

### What exists
| Asset | Location | Notes |
|-------|----------|-------|
| Design narrative | `frontend/DESIGN.md` | High-level theme; no token spec, no component spec |
| Design tokens | `frontend/src/index.css` | CSS custom properties, light mode only |
| Secondary tokens | `shared-ui/tokens.css` | Entirely different palette (emerald/cream) |
| Observer tokens | `observer-dashboard/tailwind.config.js` | Tailwind config, third palette |
| Components | `frontend/src/components/*.jsx` | 18 components, heavy inline styles, no library |

### Key problems
1. **Three conflicting palettes** — no single source of truth.
2. **No reusable components** — Button, Input, Card, Modal, Toast are inline in every page.
3. **Invalid CSS** — `color-mix-fallback()` is not a real CSS function (used in `index.css:291`).
4. **Undefined variables** — `--surface-sunken` (`index.css:187`), `--shadow-premium` (`index.css:686`) referenced but never declared.
5. **No dark mode**, no `prefers-color-scheme` support.
6. **No toast system**, no modal/dialog component, no breadcrumb/pagination/badge components.
7. **Ad-hoc form validation** — colors hardcoded inline, no systematic error/warning/success/info states.
8. **WCAG risk** — `--ink-soft` `#94a3b8` on white is ~2.56:1 (fails 4.5:1 AA for body text).

---

## 1. Design Tokens

All tokens live in one file: `frontend/src/css/design-tokens.css` (CSS custom properties).  
Naming convention: `--cv-<category>-<name>[-<state>]`

### 1.1 Color palette

Brand scale (Slate-Navy family):

| Token | Hex | Role | Contrast (on white) |
|-------|-----|------|---------------------|
| `--cv-color-brand-50` | `#eff6ff` | Brand lightest background | — |
| `--cv-color-brand-100` | `#dbeafe` | Brand light backgrounds | — |
| `--cv-color-brand-200` | `#bfdbfe` | Subtle brand accents | — |
| `--cv-color-brand-500` | `#3b82f6` | Interactive brand elements | 4.6:1 (white text) |
| `--cv-color-brand-600` | `#2563eb` | Primary buttons, links | 5.7:1 (white text) |
| `--cv-color-brand-700` | `#1d4ed8` | Primary hover | 7.3:1 (white text) |
| `--cv-color-brand-800` | `#1e3a8a` | **Primary brand** (existing) | 10.4:1 (white text) ✓ |
| `--cv-color-brand-900` | `#173f7a` | Primary active / pressed | 12.1:1 (white text) ✓ |
| `--cv-color-brand-950` | `#0f2a63` | Darkest brand, focus rings | 14.0:1 (white text) ✓ |

Neutral scale (slate) — text, surfaces, borders:

| Token | Hex | Role | Contrast (on white) |
|-------|-----|------|---------------------|
| `--cv-color-neutral-50` | `#f8fafc` | Page background | — |
| `--cv-color-neutral-100` | `#f1f5f9` | Secondary surfaces | — |
| `--cv-color-neutral-200` | `#e2e8f0` | Tertiary surfaces, dividers | — |
| `--cv-color-neutral-300` | `#cbd5e1` | Input borders, default borders (3:1 vs white ✓) | — |
| `--cv-color-neutral-400` | `#94a3b8` | Placeholders, disabled (NOT for body text on white — 2.6:1) | 2.6:1 ✗ |
| `--cv-color-neutral-500` | `#64748b` | Secondary text, helper text | 4.5:1 ✓ (large text only) |
| `--cv-color-neutral-600` | `#475569` | Body secondary text | 5.8:1 ✓ |
| `--cv-color-neutral-700` | `#334155` | Labels, captions | 8.5:1 ✓ |
| `--cv-color-neutral-800` | `#1e293b` | Headings, primary text | 12.6:1 ✓ |
| `--cv-color-neutral-900` | `#0f172a` | Critical labels, darkest text | 16.5:1 ✓ |
| `--cv-color-neutral-950` | `#020617` | Dark mode surface | — |

Semantic colors (accessible on both light bg as text and as bg with white text):

| Token | Hex | Role |
|-------|-----|------|
| `--cv-color-success-50` | `#ecfdf5` | Success background |
| `--cv-color-success-100` | `#d1fae5` | Success light border |
| `--cv-color-success-600` | `#059669` | Success icon / border |
| `--cv-color-success-700` | `#047857` | **Success text on light bg** (5.5:1 ✓) |
| `--cv-color-danger-50` | `#fef2f2` | Danger background |
| `--cv-color-danger-100` | `#fee2e2` | Danger light border |
| `--cv-color-danger-600` | `#dc2626` | Danger icon / border |
| `--cv-color-danger-700` | `#b91c1c` | **Danger text on light bg** (6.2:1 ✓) |
| `--cv-color-warning-50` | `#fffbeb` | Warning background |
| `--cv-color-warning-100` | `#fef3c7` | Warning light border |
| `--cv-color-warning-600` | `#d97706` | Warning icon / border |
| `--cv-color-warning-700` | `#b45309` | **Warning text on light bg** (5.4:1 ✓) |
| `--cv-color-info-50` | `#f0f9ff` | Info background |
| `--cv-color-info-100` | `#e0f2fe` | Info light border |
| `--cv-color-info-600` | `#0ea5e9` | Info icon / border |
| `--cv-color-info-700` | `#0369a1` | **Info text on light bg** (6.6:1 ✓) |

Glass / overlay:

| Token | Value | Role |
|-------|-------|------|
| `--cv-color-glass-bg` | `rgba(255, 255, 255, 0.85)` | Header backdrop |
| `--cv-color-overlay` | `rgba(15, 23, 42, 0.45)` | Modal backdrop |

### 1.2 Semantic aliases (the "design system" layer consumers use)

```css
:root {
  /* Brand / primary */
  --cv-color-primary: var(--cv-color-brand-800);       /* #1e3a8a */
  --cv-color-primary-hover: var(--cv-color-brand-900); /* #173f7a */
  --cv-color-primary-active: var(--cv-color-brand-950);/* #0f2a63 */
  --cv-color-primary-inverse: #ffffff;
  --cv-color-primary-soft: rgba(30, 58, 138, 0.10);
  --cv-color-primary-ring: rgba(30, 58, 138, 0.12);

  /* Neutral / text & surfaces */
  --cv-color-background: var(--cv-color-neutral-50);   /* #f8fafc page bg */
  --cv-color-surface: #ffffff;                         /* cards, modals */
  --cv-color-surface-secondary: var(--cv-color-neutral-100); /* #f1f5f9 */
  --cv-color-surface-tertiary: var(--cv-color-neutral-200);  /* #e2e8f0 */
  --cv-color-border: var(--cv-color-neutral-300);      /* #cbd5e1 */
  --cv-color-border-strong: var(--cv-color-neutral-400);
  --cv-color-border-focus: var(--cv-color-brand-800);
  --cv-color-text: var(--cv-color-neutral-900);        /* #0f172a */
  --cv-color-text-secondary: var(--cv-color-neutral-600); /* #475569 */
  --cv-color-text-tertiary: var(--cv-color-neutral-500); /* #64748b */
  --cv-color-text-disabled: var(--cv-color-neutral-400); /* #94a3b8 */
  --cv-color-text-on-primary: #ffffff;

  /* Semantic aliases */
  --cv-color-success: var(--cv-color-success-700);
  --cv-color-success-bg: var(--cv-color-success-50);
  --cv-color-success-border: var(--cv-color-success-600);
  --cv-color-danger: var(--cv-color-danger-700);
  --cv-color-danger-bg: var(--cv-color-danger-50);
  --cv-color-danger-border: var(--cv-color-danger-600);
  --cv-color-warning: var(--cv-color-warning-700);
  --cv-color-warning-bg: var(--cv-color-warning-50);
  --cv-color-warning-border: var(--cv-color-warning-600);
  --cv-color-info: var(--cv-color-info-700);
  --cv-color-info-bg: var(--cv-color-info-50);
  --cv-color-info-border: var(--cv-color-info-600);
}
```

### 1.3 Typography scale

| Token | Size | Line-height | Letter-spacing | Weight | Use |
|-------|------|-------------|----------------|--------|-----|
| `--cv-font-size-xs` | 0.75rem (12px) | 1.4 | 0.04em | 400 | Captions, helper text |
| `--cv-font-size-sm` | 0.875rem (14px) | 1.5 | 0.02em | 400 | Labels, small data |
| `--cv-font-size-base` | 1rem (16px) | 1.65 | 0 | 400 | Body copy |
| `--cv-font-size-lg` | 1.125rem (18px) | 1.6 | -0.01em | 500 | Subheadings |
| `--cv-font-size-xl` | 1.25rem (20px) | 1.5 | -0.02em | 600 | Section titles |
| `--cv-font-size-2xl` | 1.5rem (24px) | 1.5 | -0.02em | 700 | Page sub-headers |
| `--cv-font-size-3xl` | 1.875rem (30px) | 1.35 | -0.03em | 700 | Major headings |
| `--cv-font-size-4xl` | 2.25rem (36px) | 1.25 | -0.03em | 800 | Hero |
| `--cv-font-size-hero` | 3rem (48px) | 1.1 | -0.03em | 800 | Landing heading |

Font weights:
- `--cv-font-weight-normal`: 400
- `--cv-font-weight-medium`: 500
- `--cv-font-weight-semibold`: 600
- `--cv-font-weight-bold`: 700
- `--cv-font-weight-extrabold`: 800

Font families:
- `--cv-font-sans`: `Inter`, system-ui, -apple-system, BlinkMacSystemFont, `Segoe UI`, Roboto, sans-serif
- `--cv-font-serif`: `Lora`, Georgia, serif (institutional headings only)

```css
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Lora:ital,wght@0,600;1,600&display=swap');
```

### 1.4 Spacing scale (8px grid)

| Token | Value | rem | Use |
|-------|-------|-----|-----|
| `--cv-space-0` | 0 | 0 | — |
| `--cv-space-1` | 4px | 0.25rem | Tight gaps |
| `--cv-space-2` | 8px | 0.5rem | Default gap |
| `--cv-space-3` | 12px | 0.75rem | Compact padding |
| `--cv-space-4` | 16px | 1rem | Standard padding |
| `--cv-space-5` | 20px | 1.25rem | Section gaps |
| `--cv-space-6` | 24px | 1.5rem | Card padding |
| `--cv-space-8` | 32px | 2rem | Large section padding |
| `--cv-space-10` | 40px | 2.5rem | Page sections |
| `--cv-space-12` | 48px | 3rem | Hero padding |
| `--cv-space-16` | 64px | 4rem | Major sections |
| `--cv-space-20` | 80px | 5rem | — |
| `--cv-space-24` | 96px | 6rem | — |

Container widths:
- `--cv-container-sm`: 44rem (704px)
- `--cv-container-md`: 60rem (960px)
- `--cv-container-lg`: 72rem (1152px) — primary
- `--cv-container-xl`: 80rem (1280px) — wide

Breakpoints (max-width, media queries — iOS Safari compatible, no container queries per DESIGN.md):
- `--cv-break-sm`: 640px
- `--cv-break-md`: 768px
- `--cv-break-lg`: 1024px
- `--cv-break-xl`: 1280px

### 1.5 Border radius scale

| Token | Value | Use |
|-------|-------|-----|
| `--cv-radius-none` | 0 | — |
| `--cv-radius-sm` | 4px | Tight elements, badges |
| `--cv-radius-base` | 6px | Buttons, inputs |
| `--cv-radius-md` | 8px | Controls, dropdowns |
| `--cv-radius-lg` | 12px | Panels, cards |
| `--cv-radius-xl` | 16px | Modals, large cards |
| `--cv-radius-2xl` | 24px | Hero cards, modals |
| `--cv-radius-full` | 9999px | Pills, avatars |

### 1.6 Shadow / elevation scale

| Token | Value | Use |
|-------|-------|-----|
| `--cv-shadow-xs` | `0 1px 2px 0 rgb(15 23 42 / 0.05)` | Subtle inset |
| `--cv-shadow-sm` | `0 1px 3px 0 rgb(15 23 42 / 0.10), 0 1px 2px -1px rgb(15 23 42 / 0.06)` | Cards, dropdowns |
| `--cv-shadow-md` | `0 4px 6px -1px rgb(15 23 42 / 0.10), 0 2px 4px -2px rgb(15 23 42 / 0.06)` | Elevated cards |
| `--cv-shadow-lg` | `0 10px 15px -3px rgb(15 23 42 / 0.10), 0 4px 6px -4px rgb(15 23 42 / 0.06)` | Modals, overlays |
| `--cv-shadow-xl` | `0 20px 25px -5px rgb(15 23 42 / 0.10), 0 8px 10px -6px rgb(15 23 42 / 0.05)` | Large modals |
| `--cv-shadow-inner` | `inset 0 2px 4px 0 rgb(0 0 0 / 0.05)` | Pressed states |

Focus ring:
- `--cv-focus-ring`: `0 0 0 3px rgba(30, 58, 138, 0.12)`
- `--cv-focus-outline`: `2px solid var(--cv-color-brand-800)`

### 1.7 Motion / animation tokens

```css
:root {
  --cv-duration-instant: 0ms;
  --cv-duration-fast: 100ms;
  --cv-duration-normal: 200ms;
  --cv-duration-slow: 300ms;
  --cv-duration-slower: 500ms;
  --cv-ease-linear: linear;
  --cv-ease-ease-in: cubic-bezier(0.4, 0, 1, 1);
  --cv-ease-ease-out: cubic-bezier(0, 0, 0.2, 1);
  --cv-ease-ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);
  --cv-ease-spring: cubic-bezier(0.175, 0.885, 0.32, 1.275);
  --cv-motion-reduce: reduce; /* used with @media (prefers-reduced-motion: reduce) */
}
```

### 1.8 z-index scale

| Token | Value | Use |
|-------|-------|-----|
| `--cv-z-dropdown` | 100 | Dropdowns |
| `--cv-z-sticky` | 200 | Sticky header |
| `--cv-z-modal` | 300 | Modal backdrop |
| `--cv-z-modal-content` | 310 | Modal panel |
| `--cv-z-toast` | 400 | Toasts |
| `--cv-z-tooltip` | 500 | Tooltips |

---

## 2. Component Library Specifications

All components are reusable React components accepting `className`, `variant`, `size`, and `disabled` props. Styles live in `frontend/src/css/components/*.css`.

### 2.1 Button

Variants: `primary`, `secondary`, `ghost`, `outline`, `danger`, `success`  
Sizes: `sm` (32px), `md` (44px default), `lg` (48px)  
All: `min-height: 44px`, `min-width: 44px`, `border-radius: var(--cv-radius-base)`, `font-weight: 600`, `transition: all 150ms ease`, `display: inline-flex`, `align-items: center`, `justify-content: center`, `gap: 8px`.

```css
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  min-width: 44px;
  padding: 0 16px;
  border: none;
  border-radius: var(--cv-radius-base);
  font-family: inherit;
  font-size: var(--cv-font-size-base);
  font-weight: 600;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease, box-shadow 150ms ease, transform 150ms ease;
  touch-action: manipulation;
}
.btn:disabled { opacity: 0.5; cursor: not-allowed; }
.btn:focus-visible { outline: var(--cv-focus-outline); outline-offset: 2px; border-radius: var(--cv-radius-sm); }

/* Primary */
.btn--primary {
  background: var(--cv-color-primary);
  color: var(--cv-color-text-on-primary);
  box-shadow: var(--cv-shadow-sm);
}
.btn--primary:hover:not(:disabled) { background: var(--cv-color-primary-hover); box-shadow: var(--cv-shadow-md); }
.btn--primary:active:not(:disabled) { transform: translateY(0); }

/* Secondary */
.btn--secondary { background: var(--cv-color-surface-secondary); color: var(--cv-color-text); }
.btn--secondary:hover:not(:disabled) { background: var(--cv-color-surface-tertiary); }

/* Ghost */
.btn--ghost { background: transparent; color: var(--cv-color-text-secondary); }
.btn--ghost:hover:not(:disabled) { background: var(--cv-color-surface-secondary); color: var(--cv-color-text); }

/* Outline */
.btn--outline { background: transparent; color: var(--cv-color-text); border: 1px solid var(--cv-color-border); }
.btn--outline:hover:not(:disabled) { border-color: var(--cv-color-primary); color: var(--cv-color-primary); }

/* Danger */
.btn--danger { background: var(--cv-color-danger); color: #ffffff; }
.btn--danger:hover:not(:disabled) { background: var(--cv-color-danger-600); }

/* Success */
.btn--success { background: var(--cv-color-success); color: #ffffff; }
.btn--success:hover:not(:disabled) { background: var(--cv-color-success-600); }

/* Sizes */
.btn--sm { min-height: 32px; padding: 0 12px; font-size: var(--cv-font-size-sm); }
.btn--lg { min-height: 48px; padding: 0 20px; font-size: var(--cv-font-size-lg); }
```

```jsx
// Button.jsx
import { motion } from 'framer-motion';

export function Button({ children, variant = 'primary', size = 'md', disabled, loading, className, onClick, ...props }) {
  return (
    <motion.button
      type="button"
      disabled={disabled || loading}
      whileHover={{ scale: disabled || loading ? 1 : 1.02 }}
      whileTap={{ scale: disabled || loading ? 1 : 0.98 }}
      className={`btn btn--${variant} btn--${size} ${className}`}
      onClick={onClick}
      {...props}
    >
      {loading && <span className="btn__loader" aria-hidden="true">…</span>}
      {children}
    </motion.button>
  );
}
```

### 2.2 Input

Variants: `text`, `email`, `password`, `select`, `textarea`, `file`  
Sizes: `sm` (32px), `md` (44px default), `lg` (48px)  
States: default, focus, error, disabled

```css
.field {
  display: flex;
  flex-direction: column;
  gap: var(--cv-space-2);
}
.field-label {
  font-size: var(--cv-font-size-sm);
  font-weight: 600;
  color: var(--cv-color-text-secondary);
}
.field-input {
  width: 100%;
  min-height: 44px;
  padding: 11px 14px;
  border: 1px solid var(--cv-color-border);
  border-radius: var(--cv-radius-base);
  background: var(--cv-color-surface);
  color: var(--cv-color-text);
  font-family: inherit;
  font-size: var(--cv-font-size-base);
  transition: border-color 140ms ease, box-shadow 140ms ease;
  outline: none;
}
.field-input::placeholder { color: var(--cv-color-text-disabled); opacity: 0.7; }
.field-input:focus {
  border-color: var(--cv-color-border-focus);
  box-shadow: var(--cv-focus-ring);
}
/* Error state */
.field--error .field-input { border-color: var(--cv-color-danger-border); box-shadow: var(--cv-focus-ring-danger); }
.field--error .field-input::placeholder { color: var(--cv-color-danger); }
/* Success state */
.field--success .field-input { border-color: var(--cv-color-success-border); }
/* Disabled */
.field-input:disabled { background: var(--cv-color-surface-tertiary); color: var(--cv-color-text-disabled); cursor: not-allowed; }
.field-input--textarea { min-height: 120px; resize: vertical; }
.field-input--select { cursor: pointer; appearance: none; background-image: url("data:image/svg+xml,..."); background-repeat: no-repeat; background-position: right 12px center; padding-right: 34px; }

.field-helper { font-size: var(--cv-font-size-xs); color: var(--cv-color-text-tertiary); margin-top: var(--cv-space-1); }
.field-error-text { font-size: var(--cv-font-size-xs); color: var(--cv-color-danger); margin-top: var(--cv-space-1); }
```

### 2.3 Card

Variants: `default`, `elevated`, `outlined`, `filled`

```css
.card {
  border-radius: var(--cv-radius-lg);
  border: 1px solid var(--cv-color-border);
  background: var(--cv-color-surface);
  box-shadow: var(--cv-shadow-sm);
  transition: box-shadow 200ms ease, transform 200ms ease;
}
.card--default { box-shadow: var(--cv-shadow-sm); border: 1px solid var(--cv-color-border); }
.card--elevated { border: none; box-shadow: var(--cv-shadow-lg); }
.card--outlined { border: 1px solid var(--cv-color-border-strong); box-shadow: none; }
.card--filled { background: var(--cv-color-surface-secondary); border: none; box-shadow: none; }
.card:hover:not(.card--filled) { box-shadow: var(--cv-shadow-md); transform: translateY(-1px); }
```

### 2.4 Modal / Dialog

- Backdrop: `rgba(15, 23, 42, 0.45)`, `backdrop-filter: blur(8px)`
- Panel: `bg surface`, `radius-xl (16px)`, `shadow-xl`, `max-height: 90vh`, `max-width: 560px` (sm) / `720px` (lg), `padding: space-8`
- Behavior: focus trap, `Esc` to close, click-outside to close, `role="dialog"`, `aria-modal="true"`, `aria-labelledby`
- Close button: top-right, ghost variant, 44px touch target

```css
.modal-overlay {
  position: fixed; inset: 0; z-index: var(--cv-z-modal);
  background: var(--cv-color-overlay);
  backdrop-filter: blur(8px);
  display: flex; align-items: center; justify-content: center;
  padding: var(--cv-space-4);
  animation: modal-fade-in var(--cv-duration-normal) var(--cv-ease-ease-out);
}
.modal-panel {
  position: relative; z-index: var(--cv-z-modal-content);
  background: var(--cv-color-surface);
  border-radius: var(--cv-radius-xl);
  box-shadow: var(--cv-shadow-xl);
  max-height: 90vh; max-width: 560px; width: 100%;
  overflow-y: auto;
  animation: modal-slide-in var(--cv-duration-normal) var(--cv-ease-ease-out);
}
@media (prefers-reduced-motion: reduce) {
  .modal-overlay, .modal-panel { animation: none; }
}
```

### 2.5 Toast / Notification

- Position: `top-right` (default) or `bottom-right`
- `z-index: var(--cv-z-toast)` (400)
- `min-height: 44px`, `radius-md (8px)`, `shadow-lg`
- Variants: `default` (neutral-900 bg, white text), `success`, `warning`, `danger`, `info`
- Auto-dismiss: 5000ms, dismissible via close button, swipe-to-dismiss on touch
- `role="alert"`, `aria-live="polite"`

```css
.toast {
  position: fixed; top: var(--cv-space-6); right: var(--cv-space-6);
  z-index: var(--cv-z-toast); display: flex; align-items: center; gap: var(--cv-space-3);
  min-height: 44px; padding: var(--cv-space-3) var(--cv-space-4);
  border-radius: var(--cv-radius-md); box-shadow: var(--cv-shadow-lg);
  border: 1px solid var(--cv-color-border);
  background: var(--cv-color-surface); color: var(--cv-color-text);
  animation: toast-slide var(--cv-duration-normal) var(--cv-ease-ease-out);
}
.toast--success { background: var(--cv-color-success-bg); border-color: var(--cv-color-success-border); color: var(--cv-color-success); }
.toast--danger { background: var(--cv-color-danger-bg); border-color: var(--cv-color-danger-border); color: var(--cv-color-danger); }
.toast--warning { background: var(--cv-color-warning-bg); border-color: var(--cv-color-warning-border); color: var(--cv-color-warning); }
.toast--info { background: var(--cv-color-info-bg); border-color: var(--cv-color-info-border); color: var(--cv-color-info); }
.toast__close { background: none; border: none; padding: var(--cv-space-1); cursor: pointer; border-radius: var(--cv-radius-sm); }
.toast__close:hover { background: var(--cv-color-surface-tertiary); }
```

### 2.6 Badge

- `radius-full` (pill) or `radius-sm`
- `px-2 py-0.5`, `text-xs`, `font-weight: 600`
- Variants: `default`, `brand`, `success`, `warning`, `danger`, `info`

```css
.badge {
  display: inline-flex; align-items: center;
  padding: 2px 8px; border-radius: var(--cv-radius-full);
  font-size: var(--cv-font-size-xs); font-weight: 600;
  line-height: 1;
}
.badge--default { background: var(--cv-color-surface-tertiary); color: var(--cv-color-text-secondary); }
.badge--brand { background: var(--cv-color-brand-50); color: var(--cv-color-primary); }
.badge--success { background: var(--cv-color-success-bg); color: var(--cv-color-success); }
.badge--warning { background: var(--cv-color-warning-bg); color: var(--cv-color-warning); }
.badge--danger { background: var(--cv-color-danger-bg); color: var(--cv-color-danger); }
.badge--info { background: var(--cv-color-info-bg); color: var(--cv-color-info); }
```

### 2.7 Tabs

- Pill container: `radius-full`, `bg surface-secondary`, `border border-border`
- Active tab: `bg brand-soft`, `text text`, `shadow-sm`
- Inactive: `text text-secondary`, `hover bg surface-tertiary`
- Min-height 40px

### 2.8 Breadcrumb

- `text-sm`, separator `›` or chevron
- Non-current: `text text-tertiary`, hover `text primary`
- Current: `font-weight 600`, `text text`
- `aria-label="Breadcrumb"`, `nav` landmark

### 2.9 Pagination

- Items: `radius-base`, `min-height 40px`, `min-width 40px`
- Active: `bg primary`, `text inverse`
- Hover: `bg surface-tertiary`
- Disabled: `opacity 0.4`, `cursor not-allowed`
- Ellipsis: `text text-tertiary`

### 2.10 Data Table

- Wrapper: `overflow-x: auto`, `-webkit-overflow-scrolling: touch`, `radius-sm`
- Header cells: `bg neutral-50`, `text-xs uppercase letter-spacing-wide`, `text text-secondary`, `font-weight 700`, `border-bottom 1px border`, `padding space-4`
- Body cells: `text-sm`, `text text`, `border-bottom 1px border`, `padding space-4`, `vertical-align top`
- Striped: even rows `bg neutral-50`
- Hover: row `bg neutral-100`
- Mobile: horizontal scroll container

### 2.11 Form validation states

| State | Border | Ring / Shadow | Text | Helper | Icon |
|-------|--------|---------------|------|--------|------|
| error | `danger-border` | `danger-ring` | `danger` | `danger` | ⚠️ / error |
| warning | `warning-border` | `warning-ring` | `warning` | `warning` | ⚠️ |
| success | `success-border` | `success-ring` | `success` | `success` | ✅ |
| info | `info-border` | `info-ring` | `info` | `info` | ℹ️ |

Each field associates `aria-describedby` with the helper/error text, and `aria-invalid="true"` on error.

---

## 3. Page Templates

### 3.1 Authentication pages (login, register, forgot password)

Layout: centered narrow card, `max-width: 440px` (container-sm), `padding: space-12` vertical.  
Structure:
- Brand lockup (CV mark + "CampusVote")
- Section kicker ("Secure Access") + H1
- Card (`radius-lg`, `shadow-sm`, `border border-border`)
- Field groups with labels + validation text
- Primary button full-width (`width: 100%`, `min-height 48px`)
- Ghost secondary action ("Forgot password?")
- Security reassurance line (Shield icon + "256-bit encrypted • Credentials never stored in plaintext")

### 3.2 Dashboard layouts

**Admin (Returning Officer):** Collapsible sidebar drawer on mobile (`< 768px`), top app bar (sticky, glass), stats grid (4 cards), table + action toolbar, modal for forms.  
**Voter:** Terminal-style centered flow (progress steps 1–6), fingerprint UI, candidate grid, confirmation card, receipt.  
**Observer:** Real-time polling dashboard, ML health chips, audit log table, alert banner for fraud/SOS, socket-driven live updates.

Common shell: `app-shell` (min-height 100dvh, flex column), `app-header` (sticky glass, z-sticky), `app-main` (flex:1, padding space-8 space-12, max-width container-xl).

### 3.3 Data-heavy pages

Pattern: Filter toolbar (search input + select + date range) + primary action button + data table + pagination + empty state.  
Empty state: `EmptyState` component (icon, H3, subtitle, optional primary action).  
Loading: `SkeletonCard` / `SkeletonTableRow` / `PageSkeleton`.  
Error: `ErrorState` (icon, title, retry button, optional support contact).

### 3.4 Empty / loading / error states

| State | Component | Key elements |
|-------|-----------|--------------|
| Empty | `EmptyState` | Icon (emoji/SVG), H3 (serif), subtitle (text-secondary), optional primary button |
| Loading | `SkeletonCard` / `PageSkeleton` | Pulse skeleton lines, `aria-busy="true"` on region |
| Error | `ErrorState` | Alert icon, title, description, "Try again" button, optional error code |

---

## 4. Accessibility Specifications (WCAG 2.1 AA)

### 4.1 Contrast checklist

| Element | Requirement | Token |
|---------|-------------|-------|
| Body text | 4.5:1 vs background | `--cv-color-text` (#0f172a) on `--cv-color-background` (#f8fafc) = 16.5:1 ✓ |
| Large text (≥18px bold or ≥24px) | 3:1 | `--cv-color-text-secondary` (#475569) = 5.8:1 ✓ |
| UI components (buttons, inputs borders) | 3:1 vs adjacent | `--cv-color-border` (#cbd5e1) on white = 2.9:1 — use `--cv-color-border-strong` for critical borders |
| Placeholder / disabled | avoid sole reliance | Use `opacity` + `cursor: not-allowed` + `aria-disabled` |
| Text over colored bg | 4.5:1 | Semantic `-700` text on `-50` bg passes |

### 4.2 Focus management

- `focus-visible` outline: `2px solid var(--cv-color-brand-800)`, `outline-offset: 2px`, `border-radius: var(--cv-radius-sm)`
- Never `outline: none` without `:focus-visible` replacement
- Modal: focus trap, focus moves to modal on open, returns to trigger on close
- Skip-to-content link: visually hidden, `:focus-visible` reveals
- Tab order follows DOM order; avoid positive `tabindex`

```css
:focus-visible {
  outline: 2px solid var(--cv-color-brand-800);
  outline-offset: 2px;
  border-radius: var(--cv-radius-sm);
}
```

### 4.3 Touch targets

- Minimum `44px × 44px` for all interactive elements (buttons, inputs, links, icons)
- `min-height: 44px`, `min-width: 44px`, `touch-action: manipulation`
- Spacing between targets ≥ 8px

### 4.4 Screen reader patterns

- All images: `alt` or `aria-hidden="true"` if decorative
- Icons: `aria-hidden="true"` with visually hidden label, or `aria-label` on parent button
- Status messages: `role="status"` `aria-live="polite"`; alerts: `role="alert"` `aria-live="assertive"`
- Form errors: `aria-invalid="true"` + `aria-describedby` pointing to error text ID
- Modals: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`
- Tabs: `role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls`
- Landmarks: `<header>`, `<nav>`, `<main>`, `<aside>`, `<footer>`, with `aria-label` when multiple

### 4.5 Reduced motion

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

### 4.6 Dark mode

Prepare tokens with `@media (prefers-color-scheme: dark)` overrides swapping surface/background and text/inverse. Defer full implementation to post-MVP (Week 5+), but structure tokens to support it.

---

## 5. Implementation Roadmap

### Week 1 — Design tokens & base styles
- [ ] Create `frontend/src/css/design-tokens.css` (all tokens from Section 1)
- [ ] Create `frontend/src/css/base.css` (reset, typography, focus, reduced motion)
- [ ] Create `frontend/src/css/components.css` (shared component base classes)
- [ ] Remove invalid `color-mix-fallback()`; define missing `--surface-sunken`, `--shadow-premium` or replace references
- [ ] Verify contrast ratios for all text/background combos
- [ ] Update `index.css` imports to use new token file; deprecate `shared-ui/tokens.css` and observer Tailwind palette divergence

### Week 2 — Core components
- [ ] `Button` (all variants/sizes)
- [ ] `Input` / `Field` wrapper (text, email, password, select, textarea, file + validation states)
- [ ] `Card` (all variants)
- [ ] `Badge`
- [ ] `Toast` + `useToast` hook
- [ ] `Modal` / `Dialog` (with focus trap)
- [ ] Migrate LoginPage, SignupPage to use `Button` + `Field` (remove inline styles)
- [ ] Add unit/lint checks for hardcoded colors

### Week 3 — Page layouts
- [ ] `WorkspaceShell` (sidebar + app bar) refactor using tokens
- [ ] Auth page template (login/register/forgot)
- [ ] Data table + pagination + empty/loading/error states
- [ ] Dashboard layouts (admin, voter, observer) using Card/Stat-card
- [ ] Breadcrumb, tabs, badge components integrated
- [ ] Responsive breakpoints (640/768/1024/1280)

### Week 4 — Accessibility & testing
- [ ] WCAG 2.1 AA audit (axe-core / Lighthouse)
- [ ] Focus-order & focus-visible verification across all interactive elements
- [ ] Touch-target audit (44px min)
- [ ] Screen-reader testing (NVDA / VoiceOver) on login, dashboard, table
- [ ] Reduced-motion verification
- [ ] Color-contrast report sign-off
- [ ] Design token documentation published; `DESIGN.md` updated

---

## 6. Implementation Code Snippets

### 6.1 design-tokens.css (new file)

```css
/* frontend/src/css/design-tokens.css — CampusVote design tokens (single source of truth) */
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Lora:ital,wght@0,600;1,600&display=swap');

:root {
  /* --- Fonts --- */
  --cv-font-sans: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --cv-font-serif: 'Lora', Georgia, serif;

  /* --- Brand (Slate-Navy) --- */
  --cv-color-brand-50: #eff6ff;
  --cv-color-brand-100: #dbeafe;
  --cv-color-brand-200: #bfdbfe;
  --cv-color-brand-500: #3b82f6;
  --cv-color-brand-600: #2563eb;
  --cv-color-brand-700: #1d4ed8;
  --cv-color-brand-800: #1e3a8a;
  --cv-color-brand-900: #173f7a;
  --cv-color-brand-950: #0f2a63;

  /* --- Neutral (Slate) --- */
  --cv-color-neutral-50: #f8fafc;
  --cv-color-neutral-100: #f1f5f9;
  --cv-color-neutral-200: #e2e8f0;
  --cv-color-neutral-300: #cbd5e1;
  --cv-color-neutral-400: #94a3b8;
  --cv-color-neutral-500: #64748b;
  --cv-color-neutral-600: #475569;
  --cv-color-neutral-700: #334155;
  --cv-color-neutral-800: #1e293b;
  --cv-color-neutral-900: #0f172a;
  --cv-color-neutral-950: #020617;

  /* --- Semantic --- */
  --cv-color-success-50: #ecfdf5;
  --cv-color-success-100: #d1fae5;
  --cv-color-success-600: #059669;
  --cv-color-success-700: #047857;
  --cv-color-danger-50: #fef2f2;
  --cv-color-danger-100: #fee2e2;
  --cv-color-danger-600: #dc2626;
  --cv-color-danger-700: #b91c1c;
  --cv-color-warning-50: #fffbeb;
  --cv-color-warning-100: #fef3c7;
  --cv-color-warning-600: #d97706;
  --cv-color-warning-700: #b45309;
  --cv-color-info-50: #f0f9ff;
  --cv-color-info-100: #e0f2fe;
  --cv-color-info-600: #0ea5e9;
  --cv-color-info-700: #0369a1;

  /* --- Glass / overlay --- */
  --cv-color-glass-bg: rgba(255, 255, 255, 0.85);
  --cv-color-overlay: rgba(15, 23, 42, 0.45);

  /* --- Semantic aliases --- */
  --cv-color-primary: var(--cv-color-brand-800);
  --cv-color-primary-hover: var(--cv-color-brand-900);
  --cv-color-primary-active: var(--cv-color-brand-950);
  --cv-color-primary-inverse: #ffffff;
  --cv-color-primary-soft: rgba(30, 58, 138, 0.10);
  --cv-color-primary-ring: rgba(30, 58, 138, 0.12);

  --cv-color-background: var(--cv-color-neutral-50);
  --cv-color-surface: #ffffff;
  --cv-color-surface-secondary: var(--cv-color-neutral-100);
  --cv-color-surface-tertiary: var(--cv-color-neutral-200);

  --cv-color-border: var(--cv-color-neutral-300);
  --cv-color-border-strong: var(--cv-color-neutral-400);
  --cv-color-border-focus: var(--cv-color-brand-800);

  --cv-color-text: var(--cv-color-neutral-900);
  --cv-color-text-secondary: var(--cv-color-neutral-600);
  --cv-color-text-tertiary: var(--cv-color-neutral-500);
  --cv-color-text-disabled: var(--cv-color-neutral-400);
  --cv-color-text-on-primary: #ffffff;

  --cv-color-success: var(--cv-color-success-700);
  --cv-color-success-bg: var(--cv-color-success-50);
  --cv-color-success-border: var(--cv-color-success-600);
  --cv-color-danger: var(--cv-color-danger-700);
  --cv-color-danger-bg: var(--cv-color-danger-50);
  --cv-color-danger-border: var(--cv-color-danger-600);
  --cv-color-warning: var(--cv-color-warning-700);
  --cv-color-warning-bg: var(--cv-color-warning-50);
  --cv-color-warning-border: var(--cv-color-warning-600);
  --cv-color-info: var(--cv-color-info-700);
  --cv-color-info-bg: var(--cv-color-info-50);
  --cv-color-info-border: var(--cv-color-info-600);

  /* --- Typography --- */
  --cv-font-weight-normal: 400;
  --cv-font-weight-medium: 500;
  --cv-font-weight-semibold: 600;
  --cv-font-weight-bold: 700;
  --cv-font-weight-extrabold: 800;

  --cv-font-size-xs: 0.75rem;    --cv-line-height-xs: 1.4;
  --cv-font-size-sm: 0.875rem;   --cv-line-height-sm: 1.5;
  --cv-font-size-base: 1rem;     --cv-line-height-base: 1.65;
  --cv-font-size-lg: 1.125rem;   --cv-line-height-lg: 1.6;
  --cv-font-size-xl: 1.25rem;    --cv-line-height-xl: 1.5;
  --cv-font-size-2xl: 1.5rem;    --cv-line-height-2xl: 1.5;
  --cv-font-size-3xl: 1.875rem;  --cv-line-height-3xl: 1.35;
  --cv-font-size-4xl: 2.25rem;   --cv-line-height-4xl: 1.25;
  --cv-font-size-hero: 3rem;     --cv-line-height-hero: 1.1;

  /* --- Spacing (8px grid) --- */
  --cv-space-0: 0; --cv-space-1: 4px; --cv-space-2: 8px; --cv-space-3: 12px;
  --cv-space-4: 16px; --cv-space-5: 20px; --cv-space-6: 24px; --cv-space-8: 32px;
  --cv-space-10: 40px; --cv-space-12: 48px; --cv-space-16: 64px; --cv-space-20: 80px; --cv-space-24: 96px;

  /* --- Containers --- */
  --cv-container-sm: 44rem; --cv-container-md: 60rem; --cv-container-lg: 72rem; --cv-container-xl: 80rem;

  /* --- Breakpoints --- */
  --cv-break-sm: 640px; --cv-break-md: 768px; --cv-break-lg: 1024px; --cv-break-xl: 1280px;

  /* --- Radius --- */
  --cv-radius-none: 0; --cv-radius-sm: 4px; --cv-radius-base: 6px; --cv-radius-md: 8px;
  --cv-radius-lg: 12px; --cv-radius-xl: 16px; --cv-radius-2xl: 24px; --cv-radius-full: 9999px;

  /* --- Shadows --- */
  --cv-shadow-xs: 0 1px 2px 0 rgb(15 23 42 / 0.05);
  --cv-shadow-sm: 0 1px 3px 0 rgb(15 23 42 / 0.10), 0 1px 2px -1px rgb(15 23 42 / 0.06);
  --cv-shadow-md: 0 4px 6px -1px rgb(15 23 42 / 0.10), 0 2px 4px -2px rgb(15 23 42 / 0.06);
  --cv-shadow-lg: 0 10px 15px -3px rgb(15 23 42 / 0.10), 0 4px 6px -4px rgb(15 23 42 / 0.06);
  --cv-shadow-xl: 0 20px 25px -5px rgb(15 23 42 / 0.10), 0 8px 10px -6px rgb(15 23 42 / 0.05);
  --cv-shadow-inner: inset 0 2px 4px 0 rgb(0 0 0 / 0.05);

  /* --- Focus --- */
  --cv-focus-outline: 2px solid var(--cv-color-brand-800);
  --cv-focus-ring: 0 0 0 3px rgba(30, 58, 138, 0.12);
  --cv-focus-offset: 2px;

  /* --- Motion --- */
  --cv-duration-instant: 0ms;
  --cv-duration-fast: 100ms;
  --cv-duration-normal: 200ms;
  --cv-duration-slow: 300ms;
  --cv-duration-slower: 500ms;
  --cv-ease-linear: linear;
  --cv-ease-ease-in: cubic-bezier(0.4, 0, 1, 1);
  --cv-ease-ease-out: cubic-bezier(0, 0, 0.2, 1);
  --cv-ease-ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);
  --cv-ease-spring: cubic-bezier(0.175, 0.885, 0.32, 1.275);

  /* --- z-index --- */
  --cv-z-dropdown: 100;
  --cv-z-sticky: 200;
  --cv-z-modal: 300;
  --cv-z-modal-content: 310;
  --cv-z-toast: 400;
  --cv-z-tooltip: 500;
}

/* Dark mode skeleton (structure only — enable in Week 5+) */
@media (prefers-color-scheme: dark) {
  :root {
    --cv-color-background: var(--cv-color-neutral-950);
    --cv-color-surface: var(--cv-color-neutral-900);
    --cv-color-text: var(--cv-color-neutral-50);
    --cv-color-border: var(--cv-color-neutral-800);
  }
}
```

### 6.2 base.css

```css
/* frontend/src/css/base.css */
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

html { scrollbar-gutter: stable; -webkit-text-size-adjust: 100%; }
html, body, #root { min-height: 100%; }

body {
  font-family: var(--cv-font-sans);
  font-size: var(--cv-font-size-base);
  line-height: var(--cv-line-height-base);
  color: var(--cv-color-text);
  background: var(--cv-color-background);
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  overflow-x: clip;
}

img, video, svg { display: block; max-width: 100%; }
button, input, select, textarea { font: inherit; color: inherit; }
a { color: inherit; text-decoration: none; }

:focus-visible {
  outline: var(--cv-focus-outline);
  outline-offset: var(--cv-focus-offset);
  border-radius: var(--cv-radius-sm);
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

### 6.3 useToast hook

```jsx
// frontend/src/hooks/useToast.jsx
import { useState, useCallback, useRef, useEffect } from 'react';

export function useToast() {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);

  const toast = useCallback(({ title, description, variant = 'default', duration = 5000 }) => {
    const id = ++idRef.current;
    const item = { id, title, description, variant };
    setToasts((prev) => [...prev, item]);
    if (duration > 0) {
      setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), duration);
    }
    return () => setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return { toasts, toast, dismiss };
}
```

---

## 7. Migration checklist (debt to fix now)

1. Delete/replace `color-mix-fallback()` occurrences in `index.css` (`:291`, `:423`) with real `color-mix()` or a static hex fallback.
2. Define or remove references to `--surface-sunken` (`:187`) and `--shadow-premium` (`:686`).
3. Replace `--ink-soft` body-text usage with `--cv-color-text-secondary` (passes 4.5:1).
4. Consolidate `shared-ui/tokens.css` and observer Tailwind palette into the single `--cv-` token system.
5. Add `lang="en"` to `<html>`, skip-to-content link, and ARIA landmarks across pages.

---

**Next step:** Approve this plan, then I can begin implementing Week 1 (tokens + base styles) by creating `design-tokens.css`, `base.css`, and `components.css`, and wiring them into `main.jsx`/`App.jsx`.
