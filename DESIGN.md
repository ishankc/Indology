# Indology Design System

Validated design tokens for the semantic zoom timeline. Extracted from the approved design doc and verified during Sprint 1 implementation.

## Typography

| Role | Font | Size | Weight | Line Height | Color |
|------|------|------|--------|-------------|-------|
| Body text | Literata | 18px | 400 | 1.65 | `--text-primary` (#1a1a1a) |
| Era titles | Literata | 28px (Z0-Z1), 24px (Z2+) | 600 | 1.3 | `--text-primary` |
| Date subtitles | DM Sans | 14px | 400 | 1.4 | `--text-secondary` (#666) |
| Citation superscripts | Literata | 12px | 400 | — | `--citation-link` (#2563EB) |
| Ruler labels | DM Sans | 11px | 400 | — | `--text-muted` (#999) |
| Zoom hint pill | DM Sans | 13px | 400 | — | `--text-secondary` |
| Wordmark | Literata italic | 16px | 400 | — | `--text-secondary` |

## Color System

```css
/* Text */
--text-primary:     #1a1a1a
--text-secondary:   #666666
--text-muted:       #999999

/* Backgrounds */
--bg-base:          #faf8f5    /* warm paper white */
--bg-geological:    #f0ebe3    /* sandstone warmth */
--bg-ancient:       #f5f0e8    /* parchment */
--bg-colonial:      #eef1f5    /* cooler, institutional */

/* Accents (per-era) */
--accent-geological: #8B7355   /* earth brown */
--accent-ancient:    #B8860B   /* golden */
--accent-colonial:   #4A5568   /* steel gray */

/* Chrome */
--border:           #e5e1db    /* subtle warm gray */
--citation-link:    #2563EB    /* standard link blue */
```

## Spacing

Base unit: 4px. Scale: 4, 8, 12, 16, 24, 32, 48, 64, 96.

| Element | Value |
|---------|-------|
| Content column max-width | 680px |
| Content horizontal padding | 32px |
| Era divider vertical gap | 48px |
| First item top offset | 48px (clears wordmark) |
| Ruler width | 32px |

## Responsive Breakpoints

| Breakpoint | Content | Ruler | Zoom | Title Size |
|------------|---------|-------|------|------------|
| Mobile (<=640px) | full-width, 16px padding | Hidden, 4px era strip | Badge (36x36) | 22px |
| Tablet (641-1024px) | max-width 600px | 28px wide | Badge on touch | 26px |
| Desktop (1025px+) | max-width 680px | 32px, right edge | Ctrl+scroll | 28px |

## Accessibility

- Focus ring: 2px solid #2563EB, 2px offset
- Touch targets: 44px minimum
- Reduced motion: `prefers-reduced-motion: reduce` disables crossfade, pulse animation
- Screen reader: `aria-live="polite"` on zoom level announcements
- Skip link: "Skip to content" as first focusable element
- Color contrast: all text meets WCAG AA (4.5:1 body, 3:1 large)

## Pretext Performance (validated)

| Operation | Time | Notes |
|-----------|------|-------|
| prepare() | ~3.8ms / 1,258 chars | Run once per text, after fonts load |
| layout() | <0.001ms | Pure arithmetic, run on zoom/resize |
| Font loading | document.fonts.ready | Strategy (a): delay prepare until fonts loaded |

Target: <50ms total layout for visible content (~15 nodes). Validated at ~57ms worst case.
