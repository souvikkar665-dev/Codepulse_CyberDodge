# Synthopsis — Interaction Inventory

| Interaction | Trigger | Controller | Feedback |
|-------------|---------|------------|----------|
| Loading progress rail | Initial page load | `19-loading-state.js` | Brief <450ms rail fill; skipped on reduced motion |
| Wordmark assembly | Post-load | `07-hero-sequence.js` | 3-state reveal (fragment → resolving → settled); 1-shot red pulse |
| Floating nav hide/reveal | Window scroll | `04-scroll-state.js` | Paper surface shift at >48px, hides downward >420px, reveals upward |
| Section observer & rail | Scroll intersection | `05-section-observer.js`, `06-progress-rail.js` | Updates active nav link, mobile index readout & right progress bar |
| Mobile full-height menu | Tap `Menu` / `Close` / `Esc` | `03-menu-controller.js` | Full-height paper panel with focus restore |
| Cognition idea focus | Click / scroll / tap | `08-cognition-panels.js` | Sliding red rail indicator + contrast lock on active panel |
| Signals expand & mode | `Open signal` / mode buttons | `09-signals-controller.js`, `10-signal-readout.js` | Opens layer 2, swaps SVG waveform path & live metrics |
| Archive filter | `All` / `Research` / `Prototype` / `Outcome` | `11-archive-filter.js` | Filters editorial wall, updates count, shows empty state if 0 |
| Archive modal overlay | `Inspect plate` / Prev / Next / `Esc` | `12-archive-modal.js` | Wide clipped overlay with keyboard arrows & focus return |
| Contact form validation | Blur / Input / Submit | `13-contact-form.js`, `14-form-validation.js` | Inline errors beside fields; replaces form with confirmation panel; stored on the server when it runs |
| Calm motion toggle | `Motion: Full` button | `16-motion-preferences.js` | Persists preference in `localStorage`, disables transforms/loops |
| Section shortcuts | Keys `1`–`5` | `18-keyboard-controls.js` | Jumps directly to matching section (ignored inside form inputs) |
