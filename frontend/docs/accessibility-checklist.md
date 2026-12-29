# Synthopsis — Accessibility Checklist

- [x] Semantic landmarks: `<nav>`, `<main>`, `<section>`, `<header>`, `<article>`, `<aside>`, `<footer>`.
- [x] Skip link (`Skip to main content`) visible on keyboard focus.
- [x] Strong contrast: Void `#121210` ink on Paper `#E4E4E2` field; muted ink `#52524E` exceeds WCAG AA; Signal Red `#DC1F26` with white text on primary CTAs.
- [x] Non-color-only `:focus-visible` outlines (double Void + Signal Red ring).
- [x] Informative specimen images carry meaningful `alt` text; decorative SVGs/crosshairs marked `aria-hidden="true"`.
- [x] Inline form validation placed directly beneath fields with `aria-invalid` and `aria-live="polite"`.
- [x] Reduced motion supported via `@media (prefers-reduced-motion: reduce)` and manual `Motion: Calm` toggle.
- [x] Modal and mobile menu return focus to their triggering control on close (`Escape` supported).
- [x] Logical reading order preserved in DOM across overlapping desktop panels and stacked mobile layouts.
- [x] No-JS static fallback (`<noscript>` banner + settled wordmark base styles).
