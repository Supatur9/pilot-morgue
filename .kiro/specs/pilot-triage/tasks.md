# Implementation Plan: Pilot Triage

## Overview

Build Pilot Morgue as a static, single-page web application with a pure triage engine module and a separate DOM interface layer. Tasks progress from scaffolding through the engine, tests, storage, UI components, print view, and accessibility, then finish with documentation.

## Tasks

- [x] 1. Create package.json and directory scaffolding
  - Create `package.json` with `{ "type": "module", "scripts": { "test": "node --test \"test/*.test.js\"" }, "devDependencies": { "fast-check": "^3.22.0" } }`
  - Create the directory tree: `index.html` (empty HTML shell), `css/styles.css` (empty), `js/engine.js` (empty exports), `js/storage.js` (empty exports), `js/samples.js` (empty exports), `js/ui.js` (empty), `test/engine.test.js` (empty test stub with one `test()` call), `test/data.test.js` (empty test stub with one `test()` call)
  - Run `npm install` to install fast-check
  - Confirm `npm test` passes against the empty test stub
  - _Requirements: REQ-006_

- [x] 2. Implement the triage engine
  - [x] 2.1 Implement `normalize(input)` in `js/engine.js`
    - Trim and truncate `name` to 80 chars; non-string name becomes `"Unnamed pilot"`; default empty/missing to `"Unnamed pilot"`
    - Parse `months` via `Number()`; default `NaN` to 0; `Math.round()`; clamp to `[0, 60]`
    - Default unknown `risk` to `"high"`; default unknown `spend` to `"over"`
    - Parse each signal via `Number()`; default `NaN` to 0; `Math.round()`; clamp to `[0, 4]`
    - Wrap entire body in `try/catch`; catch block returns the safe default pilot (`{ name: "Unnamed pilot", months: 0, risk: "high", spend: "over", owner: 0, evidence: 0, usage: 0, data: 0, controls: 0, fit: 0 }`) so junk input (null, undefined, circular refs, Symbols, BigInts, getters that throw) never throws
    - _Requirements: REQ-006, REQ-013_
  - [x] 2.2 Implement `computePulse(pilot)` in `js/engine.js`
    - `pulse = Math.round(100 * (owner + 2*evidence + 2*usage + data + controls + fit) / 32)`
    - Return an integer in `[0, 100]`
    - _Requirements: REQ-001_
  - [x] 2.3 Implement `triage(input, options)` in `js/engine.js`
    - `options` is optional; destructure `today` from it, defaulting to `undefined` when options is absent
    - Call `normalize()` then `computePulse()` before rule evaluation
    - Apply six rules in fixed order: Bury → Exorcise → Embalm → Unleash → Resurrect → Séance
    - Produce at least two reasons per pilot; each reason references at least one input value
    - For Resurrect, name the two weakest signals using tie-break order `owner, evidence, usage, data, controls, fit`
    - For Séance, compute judge-by date as `today + 30 days` using UTC math (`setUTCDate`); if `today` is not a valid YYYY-MM-DD string, use "30 days from admission" instead of a date
    - Set `humanReview = (risk === "moderate" || risk === "high") || (verdict === "Unleash" || verdict === "Bury")`
    - Return exactly one `TriageResult` with fields `verdict`, `pulse`, `reasons`, `nextStep`, `humanReview`
    - Never claim ROI, savings, or specific results in any generated text
    - _Requirements: REQ-001, REQ-002, REQ-003, REQ-004, REQ-005, REQ-006_
  - Confirm `npm test` passes
  - _Requirements: REQ-001, REQ-002, REQ-003, REQ-004, REQ-005, REQ-006_

- [x] 3. Write all seven property-based tests
  - [x] 3.1 Write P1 — Output Completeness in `test/engine.test.js`
    - Generate arbitrary valid pilot inputs; assert `verdict` is in the six-verdict set, `reasons.length >= 2`, `nextStep` is a non-empty string
    - **Property 1: Output Completeness**
    - **Validates: REQ-007**
  - [x] 3.2 Write P2 — Determinism in `test/engine.test.js`
    - Call `triage()` twice with the same generated input and fixed `today`; assert identical `verdict`, `pulse`, and `humanReview`
    - **Property 2: Determinism**
    - **Validates: REQ-008**
  - [x] 3.3 Write P3 — Pulse Range and Monotonicity in `test/engine.test.js`
    - Assert `pulse` is in `[0, 100]` for all valid inputs; generate a pilot, increment one signal by 1 (capped at 4), assert new pulse `>=` original
    - **Property 3: Pulse Range and Monotonicity**
    - **Validates: REQ-009**
  - [x] 3.4 Write P4 — High Risk Controls Constraint in `test/engine.test.js`
    - Generate pilots with `risk = "high"` and `controls <= 1`; assert verdict is never `"Unleash"` and never `"Resurrect"`
    - **Property 4: High Risk Controls Constraint**
    - **Validates: REQ-010**
  - [x] 3.5 Write P5 — Human-Review Flag Correctness in `test/engine.test.js`
    - Assert flag is `true` when `risk` is moderate or high; assert flag is `true` when verdict is Unleash or Bury; assert flag is `false` when `risk = "low"` and verdict is neither Unleash nor Bury
    - **Property 5: Human-Review Flag Correctness**
    - **Validates: REQ-011**
  - [x] 3.6 Write P6 — Unleash Stability in `test/engine.test.js`
    - Generate pilots that satisfy all Unleash conditions (`evidence >= 3`, `usage >= 3`, `controls >= 2`, `owner >= 2`, `data >= 2`) across all valid values of `risk`, `spend`, `months`, and `fit`; derive a variant with `evidence` and/or `usage` increased (each capped at 4); assert verdict remains `"Unleash"`
    - **Property 6: Unleash Stability**
    - **Validates: REQ-012**
  - [x] 3.7 Write P7 — Fault Tolerance in `test/engine.test.js`
    - Use `fc.oneof` on each field combining valid values, `null`, `undefined`, out-of-range integers, strings, and arrays; also test `null` and `undefined` as the entire input, and explicitly test Symbol, BigInt, objects whose getters or valueOf throw, a missing `today` argument, and a missing options argument; wrap each call in `try/catch`; assert the catch block is never reached and the result is a valid triage result (not an error object)
    - **Property 7: Fault Tolerance**
    - **Validates: REQ-013**
  - Confirm `npm test` passes all 7 properties
  - _Requirements: REQ-007, REQ-008, REQ-009, REQ-010, REQ-011, REQ-012, REQ-013_

- [x] 4. Implement storage module, sample pilots, and data tests
  - [x] 4.1 Implement `js/storage.js`
    - `load()`: read `localStorage` key `"pilotmorgue_v1"`; return `null` when the key is absent (first visit); parse JSON; check the parsed value is an array, returning `[]` if not; drop entries missing required fields; normalize the rest; return `[]` on any parse error
    - `save(pilots)`: stringify and write to same key; swallow errors; call registered handler on failure
    - `setSaveErrorHandler(fn)`: register a callback so `storage.js` stays DOM-free
    - Wrap every `localStorage` access in `try/catch`
    - _Requirements: REQ-022, REQ-027, REQ-028_
  - [x] 4.2 Implement `js/samples.js`
    - Hold pilot data only; do not import `engine.js` or any other module
    - Define six fictional `StoredPilot` objects with `isSample: true`, stable string IDs, and a fixed `admittedOn` date
    - Use short, funny, spooky pilot names with no "ROI" and no real brand names (e.g., "Invoice Whisperer")
    - One sample per verdict: Bury (Tombstone Transcriber), Exorcise (Phantom Compliance Bot), Embalm (Grave Budget Tracker), Séance (Specter Scheduler), Resurrect (Invoice Whisperer), Unleash (Midnight Momentum)
    - Export `getSamples()` returning all six records
    - _Requirements: REQ-022_
  - [x] 4.3 Write `test/data.test.js`
    - Storage tests: use a fake `localStorage` including one scenario where `setItem` throws; assert `load()` returns `null` when the key is absent and `[]` when the value is not an array; assert `save()` calls the error handler when `setItem` throws
    - Sample tests: import `getSamples()` and call `triage()` on each sample's `pilot` field; assert the six samples produce the six distinct expected verdicts
    - Content tests: assert no user-facing string in generated triage output contains "ROI" or "savings"
    - _Requirements: REQ-022, REQ-027, REQ-028_
  - Confirm `npm test` passes
  - _Requirements: REQ-022, REQ-027, REQ-028_

- [x] 5. Build the page shell and base styles
  - [x] 5.1 Write `index.html`
    - `<!DOCTYPE html>`, `<meta name="viewport" content="width=device-width, initial-scale=1">`, `<link>` to `css/styles.css`, `<script type="module" src="js/ui.js"></script>`
    - Semantic structure: `<header>` with app title; `<div id="yard-toolbar">` with four buttons: "Admit a pilot", "Load samples", "Clear the yard", "Show the brief"; `<main id="graveyard">`; `<footer>` with exact text `"Pilot Morgue is an open-source demo by deepmoat.ai, an AI decision intelligence firm. Built for Kiroween 2026."`
    - Hidden `<table id="print-brief">` with columns: Pilot, Verdict, Pulse, Human review, Next step; plus a print date row, disclaimer row, and footer row
    - Visible disclaimer in the main view stating verdicts are starting points for a human decision, not conclusions
    - Zero references to external origins (no CDN, no web fonts, no analytics)
    - _Requirements: REQ-021, REQ-023, REQ-027, REQ-030_
  - [x] 5.2 Write base styles in `css/styles.css`
    - Dark desaturated background evoking a moonlit graveyard; legible typography at small sizes; system serif for carved names, system sans for all other text
    - Six verdict CSS custom properties: `--color-bury: #c9c4b8`, `--color-exorcise: #ff5c5c`, `--color-embalm: #6fb7ff`, `--color-seance: #c38bff`, `--color-resurrect: #ffb84d`, `--color-unleash: #5dff9b`
    - `.verdict-{name}` classes using `--verdict-color`; tombstone border and tinted background
    - Responsive CSS Grid `#graveyard`: `grid-template-columns: repeat(auto-fill, minmax(280px, 1fr))`
    - No fixed widths wider than 360 px; use relative sizing units throughout
    - Footer styles
    - _Requirements: REQ-017, REQ-024, REQ-027_
  - Confirm `npm test` passes
  - _Requirements: REQ-017, REQ-024, REQ-027, REQ-030_

- [x] 6. Implement tombstone cards, heartbeat SVG, and autopsy panel
  - [x] 6.1 Implement tombstone card rendering in `js/ui.js`
    - Render one `<button class="tombstone verdict-{lowerName}">` per `StoredPilot`
    - Set `aria-label` to include pilot name and verdict (e.g., `"Pilot: Tombstone Transcriber — Verdict: Bury — Stop it"`)
    - Verdict text always as `"SpookyName — Plain meaning"` (e.g., `"Bury — Stop it"`)
    - Pulse number rendered as visible text via `textContent`
    - Sample badge (`<span class="sample-badge">Sample</span>`) when `isSample === true`
    - Human-review indicator when `humanReview === true`
    - All text inserted via `textContent`; no `innerHTML` with user or stored values
    - _Requirements: REQ-017, REQ-029_
  - [x] 6.2 Implement heartbeat SVG animation
    - Animated `<polyline>` with amplitude `4 + (pulse / 100) * 20` px and duration `2.5 - (pulse / 100) * 1.8` s set via inline CSS custom properties `--hb-amplitude` and `--hb-duration`
    - Bury verdict: flat horizontal line `points="0,12 200,12"`, no animation class
    - `@keyframes` on `stroke-dashoffset` looping indefinitely in `css/styles.css`
    - Under `prefers-reduced-motion: reduce`: skip animation class; display static polyline at computed amplitude
    - _Requirements: REQ-018, REQ-026_
  - [x] 6.3 Implement tombstone entry animation
    - `@keyframes tombstone-rise { from { transform: translateY(40px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }` applied with `0.4s ease-out both`
    - On first page load, stagger cards one after another using `animation-delay` derived from index; newly admitted cards also animate in
    - No `.no-entry-anim` class
    - `@media (prefers-reduced-motion: reduce) { .tombstone { animation: none; } }`
    - _Requirements: REQ-019, REQ-026_
  - [x] 6.4 Implement Autopsy Panel
    - Native `<dialog id="autopsy-panel" role="dialog" aria-labelledby="autopsy-pilot-name" aria-modal="true">`
    - Display all pilot inputs and full triage result (pulse, verdict as "SpookyName — Plain meaning", all reasons, next step, human-review flag) via `textContent`
    - Display a labeled meter for each of the six signal scores (e.g., `<meter min="0" max="4" value="...">` with a `<label>`)
    - Close on Escape (native `<dialog>` behavior); close button also available
    - Store triggering tombstone `<button>` before `dialog.showModal()`; on `dialog.close` call `triggerElement.focus()`
    - _Requirements: REQ-020, REQ-025, REQ-029_
  - Confirm `npm test` passes
  - _Requirements: REQ-017, REQ-018, REQ-019, REQ-020, REQ-025, REQ-026, REQ-029_

- [x] 7. Implement Admit Form, yard toolbar, and bootstrap
  - [x] 7.1 Implement the Admit Form dialog
    - Native `<dialog>` containing: text `<input>` for name; `<input type="number" min="0" max="60">` for months; `<select>` for risk (low/moderate/high); `<select>` for spend (under/on/over); six `<input type="range" min="0" max="4" step="1">` controls for signals, each labeled with full signal name and showing current score alongside the plain meaning (0 = none, 1 = weak, 2 = partial, 3 = good, 4 = strong) updated live
    - Validation on submit: empty name → inline error via `textContent`, block submit; months out of range → inline error, block submit; signal out of range → inline error, block submit
    - Focus management: on open move focus to first field; on close return focus to trigger element
    - Close on Escape (native); keyboard focus trapped inside while open (native `showModal()`)
    - _Requirements: REQ-014, REQ-015, REQ-016, REQ-025_
  - [x] 7.2 Implement yard toolbar actions
    - "Admit a pilot": open Admit Form dialog; on valid submit create `StoredPilot` with `crypto.randomUUID()` and `admittedOn` set to today's local YYYY-MM-DD; call `save()`, append tombstone card with entry animation
    - "Load samples": add any of the six samples not already present in the store (match by `id`), leaving user pilots untouched; call `save()`, render any new cards with entry animation
    - "Clear the yard": open the native `#confirm-clear` dialog for confirmation; on confirm remove every record, call `save([])`, remove all tombstone cards; the saved empty list stays empty on reload (do not reseed samples)
    - "Show the brief": open `#brief-dialog` showing `#print-brief` table with a Print button; activating Print calls `window.print()`; `@media print` always prints the brief from anywhere in the app
    - All text written to DOM via `textContent`
    - _Requirements: REQ-021, REQ-029_
  - [x] 7.3 Implement bootstrap in `js/ui.js`
    - On `DOMContentLoaded`: call `load()`; if result is `null` (key absent, first visit), call `getSamples()`, call `save()`, use samples; if result is an array (including empty), use it as-is; compute `triage(storedPilot.pilot, { today: storedPilot.admittedOn })` for each pilot at render time
    - Animate all cards on first page load, staggered by index
    - Register save-error handler with `setSaveErrorHandler()` to show non-blocking toast: `"Could not save — data is safe this session but won't persist."`
    - _Requirements: REQ-022, REQ-028_
  - Confirm `npm test` passes
  - _Requirements: REQ-014, REQ-015, REQ-016, REQ-021, REQ-022, REQ-025, REQ-028, REQ-029_

- [x] 8. Build the one-page print brief
  - [x] 8.1 Implement `#print-brief` table rendering in `js/ui.js`
    - Populate `<table id="print-brief">` with one row per `StoredPilot`: columns Pilot, Verdict (spooky name and plain meaning), Pulse, Human review, Next step
    - For sample rows append `" (Sample)"` to the name cell via `textContent`
    - Add a date row showing the current date, the disclaimer sentence, and the footer sentence
    - Re-render the table whenever the pilot list changes (add, clear, load samples)
    - _Requirements: REQ-023_
  - [x] 8.2 Add `@media print` styles to `css/styles.css`
    - `#print-brief { display: none; }` in screen styles
    - Under `@media print`: hide `#graveyard`, `#yard-toolbar`, `header nav`, all `dialog` elements, interactive controls, and decorative elements; show `#print-brief` as `display: table; width: 100%; font-size: 10pt;`
    - Print-safe typography and layout so the table fits on one page at standard paper size for up to 12 pilots
    - _Requirements: REQ-023_
  - Confirm `npm test` passes
  - _Requirements: REQ-023_

- [ ] 9. Accessibility, reduced-motion, and 360 px layout pass
  - Verify and fix visible focus styles on every interactive element: tombstone `<button>` cards, Admit Form inputs and selects, Autopsy Panel buttons, any links; use `outline` or `box-shadow` with sufficient contrast
  - Verify and fix logical tab order matching visual reading order throughout the page
  - Verify and fix layout usability at 360 px viewport width: no horizontal overflow, no clipped controls, dialogs use `max-width: calc(100vw - 2rem)` and `width: min(480px, 100%)`
  - Verify and fix blanket `prefers-reduced-motion: reduce` CSS rule freezing all animations: tombstone entry, heartbeat `stroke-dashoffset`, CSS transitions, fog and star animations
  - Verify and fix Autopsy Panel `<dialog>` keyboard trap and Escape close behavior
  - Verify and fix tombstone `<button>` `aria-label` values include pilot name and verdict
  - Verify verdict text is always present on tombstone cards (color never the only cue)
  - Verify pulse number is shown as visible text alongside the heartbeat SVG
  - Check that no file in the repo loads any resource from another host (no CDN URLs, no external font `src`, no external image `src` or `href`)
  - Confirm `npm test` passes
  - _Requirements: REQ-024, REQ-025, REQ-026, REQ-027_

- [ ] 10. Write README and LICENSE
  - Write `README.md`: what Pilot Morgue is and who it is for; how to run locally (`npm install && npx serve .` or `python -m http.server`); how to test (`npm test`); stack summary (HTML/CSS/ES modules, no build step, fast-check property-based tests, Node 22); link to deepmoat.ai; note that it is an open-source demo built for Kiroween 2026
  - Write `LICENSE`: MIT license, copyright 2026 deepmoat.ai
  - Confirm `npm test` passes
  - _Requirements: REQ-030_

## Notes

- Each task references specific requirements for traceability
- The triage engine (`js/engine.js`) must never import any browser global or DOM module; this boundary is enforced throughout
- All user-supplied text must reach the DOM only through `textContent`, never `innerHTML`
- The design document's Correctness Properties section defines the exact fast-check generator strategies for P1–P7

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2"] },
    { "id": 3, "tasks": ["2.3"] },
    { "id": 4, "tasks": ["3.1", "3.2", "3.3", "3.4", "3.5", "3.6", "3.7"] },
    { "id": 5, "tasks": ["4.1", "4.2"] },
    { "id": 6, "tasks": ["4.3"] },
    { "id": 7, "tasks": ["5.1", "5.2"] },
    { "id": 8, "tasks": ["6.1", "6.2", "6.3"] },
    { "id": 9, "tasks": ["6.4"] },
    { "id": 10, "tasks": ["7.1"] },
    { "id": 11, "tasks": ["7.2", "7.3"] },
    { "id": 12, "tasks": ["8.1"] },
    { "id": 13, "tasks": ["8.2"] },
    { "id": 14, "tasks": ["9"] },
    { "id": 15, "tasks": ["10"] }
  ]
}
```
