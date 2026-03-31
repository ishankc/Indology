# TODOS

## Design

### Dark mode support

**What:** Add dark mode color tokens and `prefers-color-scheme` media query support.

**Why:** Reading-heavy app used by the Indian diaspora across time zones. Evening/night reading in dark mode reduces eye strain. The CSS variable system is already designed to support this.

**Context:** Define dark mode equivalents for all color tokens: `--bg-base` → #1a1a1a, `--text-primary` → #e5e5e5, era colors shift to darker variants. Use `prefers-color-scheme: dark` media query. No toggle button in V1.1, just follow system preference. Ensure Pretext re-prepares text when color scheme changes (if text color affects font rendering).

**Effort:** S
**Priority:** P3
**Depends on:** DESIGN.md created, V1 shipped

## Completed

### Race condition guard for zoom-during-scroll
Incorporated into plan step 4b: `isZooming` flag + scroll buffer during 150ms crossfade.
**Completed:** incorporated into plan (2026-03-31)

### Invalid deep link hash fallback
Incorporated into plan step 5: fallback to Z1 top + "Era not found" toast.
**Completed:** incorporated into plan (2026-03-31)

### Font loading strategy for Pretext
Incorporated into plan step 0: three approaches tested during spike, pick best perceived performance.
**Completed:** incorporated into plan (2026-03-31)

### Safari rIC fallback performance test
Incorporated into plan step 4b: Playwright test, pass criterion no frames >16ms.
**Completed:** incorporated into plan (2026-03-31)

### Overlapping node parallel track layout
Incorporated into plan step 4b: tabbed view at Z2+ for concurrent polities, accordion on mobile.
**Completed:** incorporated into plan (2026-03-31)

### Create DESIGN.md from plan tokens
Incorporated into plan step 0: output DESIGN.md after Pretext spike validates font rendering.
**Completed:** incorporated into plan (2026-03-31)
