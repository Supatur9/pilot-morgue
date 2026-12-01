# Design Document: Pilot Triage

## Overview

Pilot Morgue is a static, single-page web application that triages zombie AI pilots for leadership teams. The user enters one record per pilot; the app returns a pulse score, a verdict, plain-language reasons, a next step, and a human-review flag. Everything runs in the browser with no server and no network calls. Six fictional sample pilots ship with the app — one per verdict — so the graveyard is never empty on first load.

The architecture splits cleanly into two layers: a pure triage engine (`js/engine.js`) that accepts plain objects and returns plain objects, and an interface layer (`js/ui.js` and friends) that owns the DOM, `localStorage`, and all user interaction. The engine has no knowledge of the browser. The interface layer never executes triage logic directly — it always delegates to the engine. This boundary is a hard constraint from REQ-006.

---

## Architecture

The application is a static site with no build step and no server. All modules load as native ES modules from the browser.

```mermaid
graph TD
    HTML[index.html]
    UI[js/ui.js — Interface Layer]
    ENGINE[js/engine.js — Triage Engine]
    STORAGE[js/storage.js — localStorage Wrapper]
    SAMPLES[js/samples.js — Sample Pilots]
    LS[(localStorage)]
    DOM[DOM / User]

    HTML --> UI
    UI --> ENGINE
    UI --> STORAGE
    UI --> SAMPLES
    STORAGE --> LS
    DOM <--> UI
```

**Module dependency rule (REQ-006):** `engine.js` imports nothing. `storage.js` imports nothing. `samples.js` holds pilot data only and imports nothing. `ui.js` imports all three. No module imports `ui.js`. The test file imports `engine.js` and `samples.js`.

### File Layout

```
pilot-morgue/
├── index.html              # Single HTML page; imports all JS as ES modules
├── css/
│   └── styles.css          # All styles: layout, verdicts, animations, print, a11y
├── js/
│   ├── engine.js           # Triage engine — pure, no DOM (REQ-006)
│   ├── storage.js          # localStorage wrapper (REQ-028)
│   ├── samples.js          # Six sample StoredPilot objects (REQ-022)
│   └── ui.js               # Main interface layer: render, events, dialogs
├── test/
│   ├── engine.test.js      # Engine property-based tests (REQ-007–REQ-013)
│   └── data.test.js        # Storage and sample data tests (REQ-022, REQ-027–REQ-028)
├── package.json            # scripts: { "test": "node --test \"test/*.test.js\"" }
├── README.md
└── LICENSE
```

### Verdict Color Palette

Each verdict is assigned a distinct CSS custom property. Colors are chosen to be clearly distinguishable from each other on a near-black night background and achieve at least 3:1 contrast against it (REQ-017 AC2). Color is never the only cue — the verdict text label is always present.

```css
:root {
  --color-bury:      #c9c4b8;  /* bone-white/ash — Stop it         */
  --color-exorcise:  #ff5c5c;  /* red — Govern it first            */
  --color-embalm:    #6fb7ff;  /* ice blue — Pause it              */
  --color-seance:    #c38bff;  /* violet — Prove it first          */
  --color-resurrect: #ffb84d;  /* amber — Improve it               */
  --color-unleash:   #5dff9b;  /* green — Scale it                 */
}

.verdict-bury      { --verdict-color: var(--color-bury);      }
.verdict-exorcise  { --verdict-color: var(--color-exorcise);  }
.verdict-embalm    { --verdict-color: var(--color-embalm);    }
.verdict-seance    { --verdict-color: var(--color-seance);    }
.verdict-resurrect { --verdict-color: var(--color-resurrect); }
.verdict-unleash   { --verdict-color: var(--color-unleash);   }

.tombstone {
  border: 2px solid var(--verdict-color);
  background-color: color-mix(in srgb, var(--verdict-color) 15%, var(--bg-surface));
}
```

The CSS class name is derived from the verdict string lowercased with the accent stripped (`Séance` → `seance`).

---

## Visual Direction

The page is one full-width night scene, not a card grid floating in a void.

**Scene structure (top to bottom):**

A large glowing moon sits high behind drifting fog layers rendered as animated SVG ellipses. Below the moon, bare tree silhouettes and a low hill line are drawn as inline SVG paths in the page background. An iron fence runs across the front of the scene, also inline SVG. The ground is a band of dark earth tones at the bottom of the viewport.

**Tombstone cards** stand in the earth, each at a small tilt derived from its `id` (e.g., `tiltDeg = ((id.charCodeAt(0) % 7) - 3) * 1.5`). Card tops are rounded or pointed. Each stone shows:
- The pilot name carved in serif capitals (system serif stack).
- The verdict label as a glowing epitaph line in the verdict color.
- The heartbeat line across the face of the stone.
- Pulse number in small sans text below the heartbeat.
- Sample badge and human-review flag when applicable.

**Legend:** A row of six verdict icons with counts (e.g., "Bury — Stop it (2)") doubles as the visual key. It sits above or below the graveyard and uses the same verdict colors.

**Fonts:** System serif (`Georgia, 'Times New Roman', serif`) for carved names; system sans (`system-ui, sans-serif`) for all other text.

**Fog and stars:** Drifting fog SVG animation and CSS star-field stop completely under `prefers-reduced-motion: reduce`.

**All art** is CSS or inline SVG defined in the repo. No images from external hosts. No web fonts.

---

## Components and Interfaces

### Component 1: Triage Engine (`js/engine.js`)

**Purpose:** Pure computation layer. Accepts raw pilot input, normalizes it, computes pulse, applies triage rules, and returns a complete `TriageResult`. Has no DOM access and no side effects other than computation (REQ-006).

**Interface:**

```js
/**
 * @param {RawInput} input
 * @returns {Pilot}
 */
export function normalize(input) { ... }

/**
 * @param {Pilot} pilot
 * @returns {number}  integer 0–100
 */
export function computePulse(pilot) { ... }

/**
 * @param {RawInput}                      input
 * @param {{ today?: string }}            [options]  — ISO date string, e.g. "2026-12-01"; optional
 * @returns {TriageResult}
 */
export function triage(input, options) { ... }
```

**Responsibilities:**
- Normalize any input into a valid `Pilot` (fault tolerance, REQ-013)
- Compute pulse using the weighted formula (REQ-001)
- Apply six triage rules in fixed order and assign exactly one verdict (REQ-002)
- Produce at least two reasons referencing input values (REQ-003)
- Produce exactly one next step (REQ-004); for Séance, compute judge-by date as `today + 30 days`
- Set the human-review flag (REQ-005)
- Never read the clock; caller passes `today` so the function is deterministic (REQ-006 AC4, REQ-008)

### Component 2: Storage (`js/storage.js`)

**Purpose:** Owns all `localStorage` access. Wraps every read and write in `try/catch` (REQ-028 AC2). Never exposes raw JSON to the rest of the app.

**Interface:**

```js
/**
 * Reads all stored pilots. Returns [] on any error.
 * @returns {StoredPilot[]}
 */
export function load() { ... }

/**
 * Writes all pilots. On failure, calls the registered error handler.
 * @param {StoredPilot[]} pilots
 * @returns {void}
 */
export function save(pilots) { ... }

/**
 * Registers a callback to invoke when a save fails.
 * Called by ui.js at startup so storage.js stays DOM-free.
 * @param {() => void} fn
 */
export function setSaveErrorHandler(fn) { ... }
```

**Responsibilities:**
- Persist all pilots under `"pilotmorgue_v1"` (single key, REQ-028 AC1)
- Return `[]` and swallow errors on failed reads (REQ-028 AC2)
- Swallow write errors and notify the UI via the registered handler (REQ-028 AC3)
- Restore data on page load (REQ-028 AC4)

### Component 3: Sample Pilots (`js/samples.js`)

**Purpose:** Provides the six built-in fictional pilot records, one per verdict. Holds pilot data only and imports nothing — it does not call the triage engine.

**Interface:**

```js
/**
 * Returns the six sample StoredPilot objects.
 * Each has isSample: true and a stable string id.
 * @returns {StoredPilot[]}
 */
export function getSamples() { ... }
```

**Responsibilities:**
- Provide exactly one sample per verdict: Bury, Exorcise, Embalm, Séance, Resurrect, Unleash (REQ-022 AC1)
- Use stable string IDs (not random UUIDs) so re-loading the page produces the same records
- Set `isSample: true` on every record (REQ-022 AC3)
- Use short, funny, spooky pilot names with no "ROI" and no real brand names; set `admittedOn` to a fixed date

### Component 4: Interface Layer (`js/ui.js`)

**Purpose:** Renders the DOM, handles all user events, manages dialog open/close, and coordinates storage reads and writes. Never executes triage logic directly — always calls `triage()` from `engine.js` (REQ-006 AC3).

**Responsibilities:**
- Bootstrap: call `load()`; if result is `null` (key absent, first visit), seed with samples and save; render graveyard (REQ-022 AC2)
- Render one tombstone `<button>` per `StoredPilot`, computing `triage(pilot, { today: admittedOn })` at render time (REQ-017)
- Apply verdict color class and heartbeat animation to each card (REQ-017 AC2, REQ-018)
- Animate all cards on first page load, one after another; animate newly admitted cards (REQ-019)
- Open Autopsy Panel `<dialog>` on card activation; close on Escape or close button (REQ-020)
- Open Admit Form `<dialog>` on "Admit a pilot" action from the yard toolbar (REQ-021)
- Validate and submit the Admit Form; call `triage()` and persist result (REQ-015)
- Render yard toolbar with "Admit a pilot", "Load samples", "Clear the yard", and "Show the brief" (REQ-021)
- Escape all user text via `textContent` (REQ-029)
- Show non-blocking toast on `localStorage` write failure (REQ-028 AC3)
- Render `#print-brief` table from in-memory pilot list (REQ-023)

---

## Data Models

```js
/**
 * RawInput — the shape accepted from the Admit Form or any external caller.
 * Every field is optional / possibly null to support REQ-013 (fault tolerance).
 *
 * @typedef {Object} RawInput
 * @property {any} [name]
 * @property {any} [months]
 * @property {any} [risk]
 * @property {any} [spend]
 * @property {any} [owner]
 * @property {any} [evidence]
 * @property {any} [usage]
 * @property {any} [data]
 * @property {any} [controls]
 * @property {any} [fit]
 */

/**
 * Pilot — the normalized internal shape produced by normalize().
 * All fields are guaranteed present and in-range.
 *
 * @typedef {Object} Pilot
 * @property {string}                        name     — trimmed, max 80 chars, never empty
 * @property {number}                        months   — integer 0–60
 * @property {"low"|"moderate"|"high"}       risk
 * @property {"under"|"on"|"over"}           spend
 * @property {0|1|2|3|4}                     owner
 * @property {0|1|2|3|4}                     evidence
 * @property {0|1|2|3|4}                     usage
 * @property {0|1|2|3|4}                     data
 * @property {0|1|2|3|4}                     controls
 * @property {0|1|2|3|4}                     fit
 */

/**
 * Verdict — the six possible triage outcomes.
 *
 * @typedef {"Bury"|"Exorcise"|"Embalm"|"Séance"|"Resurrect"|"Unleash"} Verdict
 */

/**
 * TriageResult — the full output of one triage call.
 *
 * @typedef {Object} TriageResult
 * @property {Verdict}  verdict      — exactly one (REQ-002)
 * @property {number}   pulse        — integer 0–100 (REQ-001)
 * @property {string[]} reasons      — at least two strings (REQ-003)
 * @property {string}   nextStep     — exactly one sentence (REQ-004)
 * @property {boolean}  humanReview  — true when risk is moderate/high or verdict is Unleash/Bury (REQ-005)
 */

/**
 * StoredPilot — a Pilot augmented with identity, sample flag, and admission date.
 * This is the shape written to and read from localStorage.
 * triage(pilot, { today: admittedOn }) is computed at render time — the result is never cached.
 *
 * @typedef {Object} StoredPilot
 * @property {string}   id          — UUID v4 for user pilots; stable string constant for samples
 * @property {boolean}  isSample    — true for the six built-in sample pilots (REQ-022)
 * @property {string}   admittedOn  — the user's local YYYY-MM-DD date when the record was created
 * @property {Pilot}    pilot       — the normalized pilot data
 */
```

**Validation Rules for `Pilot` (enforced by `normalize()`):**

| Field | Rule |
|-------|------|
| `name` | Trimmed; truncated to 80 chars; empty → `"Unnamed pilot"` |
| `months` | `Number(x)`; `NaN → 0`; `Math.round()`; clamped to `[0, 60]` |
| `risk` | If not `"low"` / `"moderate"` / `"high"` → `"high"` (missing info is never safe) |
| `spend` | If not `"under"` / `"on"` / `"over"` → `"over"` (missing info is never safe) |
| `owner`, `evidence`, `usage`, `data`, `controls`, `fit` | `Number(x)`; `NaN → 0`; `Math.round()`; clamped to `[0, 4]` |

---

## Engine Functions (Detail)

### `normalize(input)` — REQ-013

Accepts any value. Returns a `Pilot` with every field valid and in range. Wraps the entire body in `try/catch` to satisfy REQ-013: junk input (null, undefined, wrong types, circular references) must never throw.

**Defaulting rationale:** Unknown `risk` → `"high"` and unknown `spend` → `"over"` because missing information is never treated as safe. `months` is rounded before clamping. The `catch` block returns the safe default pilot: `{ name: "Unnamed pilot", months: 0, risk: "high", spend: "over", owner: 0, evidence: 0, usage: 0, data: 0, controls: 0, fit: 0 }`. A non-string name becomes `"Unnamed pilot"`.

### `computePulse(pilot)` — REQ-001

```
pulse = round(100 × (owner + 2×evidence + 2×usage + data + controls + fit) / 32)
```

Denominator derivation: weights sum to 8 (owner=1, evidence=2, usage=2, data=1, controls=1, fit=1); max signal = 4; max weighted sum = 32.

Range guarantee: `pulse ∈ [0, 100]` for all valid `Pilot` values (REQ-001 AC1–AC4).  
Monotonicity guarantee: increasing any signal value cannot decrease pulse (REQ-001 AC5), because every weight is positive.

### `triage(input, { today })` — REQ-002 through REQ-005

Calls `normalize(input)` first, then `computePulse`, then evaluates rules in order. `today` is an ISO date string passed by the caller — the function never reads the clock (REQ-006 AC4, REQ-008).

**Triage rule evaluation order (REQ-002 AC1):**

| Priority | Verdict   | Condition |
|----------|-----------|-----------|
| 1        | Bury      | `evidence <= 1` AND `usage <= 1` AND (`months >= 9` OR `fit <= 1`) |
| 2        | Exorcise  | `risk === "high"` AND `controls <= 1` |
| 3        | Embalm    | `fit <= 1` OR (`spend === "over"` AND `evidence < 2` AND `usage < 2`) |
| 4        | Unleash   | `evidence >= 3` AND `usage >= 3` AND `controls >= 2` AND `owner >= 2` AND `data >= 2` |
| 5        | Resurrect | `evidence >= 2` OR `usage >= 2` |
| 6        | Séance    | (catch-all) |

**Resurrect — two weakest signals (REQ-003 AC3):**

Sort the six `[signalName, score]` pairs by score ascending, then by fixed tie-break index ascending (`owner=0, evidence=1, usage=2, data=3, controls=4, fit=5`). Take the first two names.

**Human-review flag (REQ-005):**

```
humanReview = (risk === "moderate" || risk === "high") || (verdict === "Unleash" || verdict === "Bury")
```

**Séance next-step date:**

```js
// Use UTC math to avoid daylight-saving shift bugs.
// If today is not a valid YYYY-MM-DD string, say "30 days from admission" instead.
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
let judgeByStr;
if (typeof today === "string" && ISO_DATE.test(today) && !isNaN(Date.parse(today))) {
  const judgeBy = new Date(today);
  judgeBy.setUTCDate(judgeBy.getUTCDate() + 30);
  judgeByStr = judgeBy.toISOString().slice(0, 10);
} else {
  judgeByStr = "30 days from admission";
}
// nextStep string includes judgeByStr
```

---

## Storage Functions (Detail)

`js/storage.js` owns all `localStorage` access. It exports three functions (REQ-028).

```js
const STORAGE_KEY = "pilotmorgue_v1";

export function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;           // key does not exist — first visit
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];   // corrupt — treat as empty
    // Drop entries missing required fields; normalize the rest
    return parsed.filter(isValidStoredPilot).map(normalizeStoredPilot);
  } catch {
    return [];
  }
}

export function save(pilots) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pilots));
  } catch {
    _errorHandler?.();
  }
}

let _errorHandler = null;
export function setSaveErrorHandler(fn) { _errorHandler = fn; }
```

`load()` returns `null` when the key is absent (first visit), `[]` on parse errors or when every entry is invalid, and the filtered-and-normalized array otherwise. The UI uses `null` to distinguish first visit (seed samples) from an intentionally empty list (after "Clear the yard"). `setSaveErrorHandler` keeps `storage.js` free of DOM imports.

---

## Correctness Properties

These seven properties map directly to the property-based tests in `test/engine.test.js` (REQ-007 through REQ-013). Each test uses **fast-check** as the generator library and **node:test** as the runner.

### Property 1: Output Completeness

**Validates: Requirements 7.1, 7.2, 7.3, 7.4**

**Formal statement:** For all valid pilot inputs `i`, `triage(i, { today })` returns exactly one verdict from the known set, at least two reasons, and exactly one next step.

**fast-check strategy:**

```js
fc.record({
  name:     fc.string({ minLength: 1 }),
  months:   fc.integer({ min: 0, max: 60 }),
  risk:     fc.constantFrom("low", "moderate", "high"),
  spend:    fc.constantFrom("under", "on", "over"),
  owner:    fc.integer({ min: 0, max: 4 }),
  evidence: fc.integer({ min: 0, max: 4 }),
  usage:    fc.integer({ min: 0, max: 4 }),
  data:     fc.integer({ min: 0, max: 4 }),
  controls: fc.integer({ min: 0, max: 4 }),
  fit:      fc.integer({ min: 0, max: 4 }),
})
```

Assertions: `result.verdict` is in the six-verdict set; `result.reasons.length >= 2`; `result.nextStep` is a non-empty string.

### Property 2: Determinism

**Validates: Requirements 8.1, 8.2**

**Formal statement:** For all valid pilot inputs `i` and fixed date `d`, calling `triage(i, { today: d })` twice returns identical verdict, pulse, and humanReview values.

**fast-check strategy:** Same generator as P1, plus `fc.constant("2026-11-01")` for `today`.

Assertions: `r1.verdict === r2.verdict`; `r1.pulse === r2.pulse`; `r1.humanReview === r2.humanReview`.

### Property 3: Pulse Range and Monotonicity

**Validates: Requirements 9.1, 9.2**

**Formal statement:**
- (Range) For all valid pilot inputs `i`, `triage(i, ...).pulse ∈ [0, 100]`.
- (Monotonicity) For all valid `i` and any signal `s`, if `i′` is `i` with `s` incremented by 1 (capped at 4), then `triage(i′, ...).pulse >= triage(i, ...).pulse`.

**Maps to:** REQ-009

**fast-check strategy for monotonicity:** Generate a valid pilot, then chain to pick one signal name. Build `i′` by incrementing that signal by 1, clamped to 4. Assert new pulse is `>=` original.

### Property 4: High Risk Controls Constraint

**Validates: Requirements 10.1, 10.2**

**Formal statement:** For all pilot inputs with `risk = "high"` and `controls <= 1`, the verdict is never `"Unleash"` and never `"Resurrect"`.

**fast-check strategy:**

```js
fc.record({ ...validPilotArb, risk: fc.constant("high"), controls: fc.integer({ min: 0, max: 1 }) })
```

Assertion: `result.verdict !== "Unleash" && result.verdict !== "Resurrect"`.

Explanation: `risk = "high"` with `controls <= 1` triggers Exorcise (rule 2) before Unleash (rule 4) or Resurrect (rule 5) can match. Bury (rule 1) may also fire first.

### Property 5: Human-Review Flag Correctness

**Validates: Requirements 11.1, 11.2, 11.3, 11.4**

**Formal statement:** For all valid pilot inputs `i`, `result.humanReview === true` if and only if `risk ∈ {"moderate","high"}` OR `verdict ∈ {"Unleash","Bury"}`.

**fast-check strategy:** Same generator as P1.

Assertions:
- `risk === "moderate" || risk === "high"` → `humanReview === true`
- `verdict === "Unleash" || verdict === "Bury"` → `humanReview === true`
- `risk === "low" && verdict !== "Unleash" && verdict !== "Bury"` → `humanReview === false`

### Property 6: Unleash Stability

**Validates: Requirements 12.1, 12.2**

**Formal statement:** For all pilot inputs `i` such that `triage(i, ...).verdict === "Unleash"`, and for all `i′` derived from `i` by increasing `evidence` and/or `usage` (each capped at 4), `triage(i′, ...).verdict === "Unleash"`.

**fast-check strategy:** Generate pilots that already satisfy all Unleash conditions (`evidence >= 3`, `usage >= 3`, `controls >= 2`, `owner >= 2`, `data >= 2`) across all valid values of `risk`, `spend`, `months`, and `fit`. Chain to generate `newEvidence >= evidence` and `newUsage >= usage`, each capped at 4. Assert the modified pilot's verdict is still `"Unleash"`.

### Property 7: Fault Tolerance

**Validates: Requirements 13.1, 13.2**

**Formal statement:** For all arbitrary inputs (including null, undefined, negative numbers, strings, arrays, objects with wrong types), `triage(input, { today: "2026-11-01" })` does not throw.

**fast-check strategy:** Use `fc.oneof` for each field combining valid values, `null`, `undefined`, out-of-range integers, strings, and arrays. Also test `fc.constant(null)` and `fc.constant(undefined)` as the entire input, and explicitly test Symbol values, BigInt values, objects whose getters or valueOf throw, a missing `today` argument, and a missing options argument. Wrap the call in `try/catch`; assert the catch block is never reached.

---

## Testing Strategy

### Unit Testing Approach

Tests live in two files:

- `test/engine.test.js` — the seven property-based tests covering all seven required properties (REQ-007 through REQ-013).
- `test/data.test.js` — storage tests using a fake `localStorage` including one that throws; asserts the six samples yield six different verdicts; asserts no user-facing string contains "ROI" or "savings".

Each test is registered with `node:test`'s `test()` function and uses `fc.assert(fc.property(...))` from fast-check.

fast-check runs 100 generated examples per property by default. For P7 (fault tolerance) and P1 (completeness) the count can be raised to 1000 via `{ numRuns: 1000 }` to increase confidence.

No separate unit tests are written for individual helper functions — the property tests provide stronger guarantees than hand-written examples.

### Property-Based Testing Approach

**Property Test Library:** fast-check (v3.x, dev dependency)

All seven properties are described in the Correctness Properties section above with their generator strategies. Tests run via `npm test` (`node --test test/engine.test.js`).

The test file imports only `js/engine.js`. It has no DOM dependency and no network access. It can run in CI with no browser.

### Integration Testing Approach

No automated integration tests are defined for this static-site project. Manual testing covers:
- Form submission and graveyard update
- localStorage persistence across page reloads
- Print view layout
- Keyboard navigation and focus management
- Reduced-motion behavior

---

## UI Architecture (Detail)

### Graveyard Grid

The graveyard is a CSS Grid container (`#graveyard`) holding one tombstone card per `StoredPilot`. The grid uses `auto-fill` with no fixed widths wider than 360 px (REQ-024).

```css
#graveyard {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 1.5rem;
  padding: 1rem;
}
```

`ui.js` calls `triage(storedPilot.pilot, { today: storedPilot.admittedOn })` at render time and passes the result to the card renderer. The result is never cached in `StoredPilot`; recomputing on each render ensures the judge-by date is always relative to admission and never drifts.

### Tombstone Card Structure

Each card is a `<button>` element (REQ-025 AC1). Clicking it opens the Autopsy Panel.

```html
<button
  class="tombstone verdict-bury"
  aria-label="Pilot: Tombstone Transcriber — Verdict: Bury — Stop it"
  data-id="<uuid>"
>
  <span class="tombstone__badge sample-badge" aria-label="Sample data">Sample</span>
  <!-- shown only for sample pilots -->

  <span class="tombstone__review-flag" aria-label="Flagged for human review">⚑</span>
  <!-- shown only when humanReview === true -->

  <span class="tombstone__name">Tombstone Transcriber</span>
  <span class="tombstone__verdict">Bury — Stop it</span>

  <span class="tombstone__pulse-number" aria-label="Pulse: 12">12</span>

  <svg class="tombstone__heartbeat" aria-hidden="true">
    <polyline class="heartbeat-line" points="..." />
  </svg>
</button>
```

Verdict display is always `"SpookyName — Plain meaning"` (e.g., `"Bury — Stop it"`). Color is never the only cue (REQ-017 AC3).

### Heartbeat SVG (REQ-018)

Each non-Bury tombstone renders an animated SVG `<polyline>` encoding pulse:

- **Amplitude:** `4 + (pulse / 100) * 20` px (range 4–24 px)
- **Animation duration:** `2.5 - (pulse / 100) * 1.8` seconds (range ~0.7–2.5 s); higher pulse → faster
- Animation is a CSS `@keyframes` on `stroke-dashoffset` looping indefinitely
- **Bury verdict:** `<polyline points="0,12 200,12" />` — flat horizontal line, no animation class (REQ-018 AC2)
- Under `prefers-reduced-motion: reduce`: animation class not applied; static polyline at computed amplitude (REQ-018 AC4, REQ-026)

Amplitude and duration are set as inline CSS custom properties by `ui.js`:

```js
svg.style.setProperty("--hb-amplitude", amplitude);
svg.style.setProperty("--hb-duration", `${duration}s`);
```

### Entry Animation (REQ-019)

```css
@keyframes tombstone-rise {
  from { transform: translateY(40px); opacity: 0; }
  to   { transform: translateY(0);    opacity: 1; }
}
.tombstone { animation: tombstone-rise 0.4s ease-out both; }

@media (prefers-reduced-motion: reduce) {
  .tombstone { animation: none; }
}
```

On first page load, all cards animate in one after another using an `animation-delay` staggered by index. Newly admitted cards also animate in. There is no `.no-entry-anim` class.

### Autopsy Panel (REQ-020)

Implemented as a native `<dialog>` element. Native `<dialog>` handles Escape-key close (REQ-020 AC4) and keyboard trap automatically.

```html
<dialog id="autopsy-panel" role="dialog" aria-labelledby="autopsy-pilot-name" aria-modal="true">
  <h2 id="autopsy-pilot-name"><!-- set via textContent --></h2>
  <!-- all inputs and triage result fields populated via textContent -->
  <!-- labeled meter per signal score -->
  <button id="autopsy-close" aria-label="Close">✕</button>
</dialog>
```

Focus management: `ui.js` stores the triggering tombstone `<button>` before calling `dialog.showModal()`. On `dialog.close` (any cause), focus returns to that element (REQ-025 AC4).

All text inserted into the panel uses `element.textContent = value` — never `innerHTML` (REQ-029).

### Admit Form (REQ-014, REQ-016)

Lives inside a second `<dialog>`. Contains all fields from REQ-014 (name, months, risk, spend, and six range sliders for signals 0–4, each showing current score and plain meaning: 0 = none, 1 = weak, 2 = partial, 3 = good, 4 = strong). On submit, `triage()` is run and the result is rendered (REQ-015).

### One-Page Brief (REQ-023)

Hidden in normal view; visible on screen via "Show the brief" and printed via `@media print`. Rendered as `<table id="print-brief">` by `ui.js`. Columns: Pilot, Verdict (spooky name and plain meaning), Pulse, Human review, Next step. Sample rows include `"(Sample)"` appended via `textContent` in the name cell. The printed output also includes the current date, the disclaimer, and the footer sentence. Layout fits one page for up to 12 pilots.

```css
#print-brief { display: none; }

@media print {
  #graveyard, #controls, header nav, dialog { display: none !important; }
  #print-brief { display: table; width: 100%; font-size: 10pt; }
}
```

---

## Accessibility Design

### Focus Management for Dialogs (REQ-016, REQ-025)

| Event | Action |
|-------|--------|
| Dialog opens (`showModal()`) | Browser moves focus to first focusable element inside |
| Dialog closes (Escape or close button) | `ui.js` calls `triggerElement.focus()` to return focus |
| Tab / Shift-Tab inside open dialog | Native `showModal()` keyboard trap — no custom JS needed |

### Tombstone Cards as `<button>` Elements

Each tombstone is a `<button>` with `aria-label` including pilot name and verdict:

```html
<button aria-label="Pilot: Specter Scheduler — Verdict: Séance — Prove it first" ...>
```

### Autopsy Dialog Semantics

```html
<dialog role="dialog" aria-labelledby="autopsy-pilot-name" aria-modal="true">
  <h2 id="autopsy-pilot-name">Specter Scheduler</h2>
```

`aria-modal="true"` signals assistive technology that content behind the dialog is inert. `aria-labelledby` points to the pilot name heading so the dialog is announced meaningfully.

### Reduced Motion (REQ-026)

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.001ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001ms !important;
  }
}
```

This single rule freezes all animations in one place: tombstone entry, heartbeat SVG, and CSS transitions.

### Minimum 360 px Layout (REQ-024)

No element has a fixed width wider than 360 px. Dialogs use `max-width: calc(100vw - 2rem)` and `width: min(480px, 100%)`. The print brief uses `width: 100%`. No `overflow: hidden` on `<body>` at narrow widths.

---

## Sample Pilot Data

Six fictional sample pilots ship in `js/samples.js`, one per verdict (REQ-022). Each has `isSample: true`, a stable string ID, and an `admittedOn` date. Names are short, funny, and spooky — no "ROI" and no real brand names.

| # | Name | months | risk | spend | owner | evidence | usage | data | controls | fit | Expected Verdict |
|---|------|--------|------|-------|-------|----------|-------|------|----------|-----|-----------------|
| 1 | Tombstone Transcriber | 18 | low | under | 1 | 1 | 0 | 2 | 2 | 1 | **Bury** |
| 2 | Phantom Compliance Bot | 6 | high | on | 2 | 2 | 2 | 2 | 1 | 2 | **Exorcise** |
| 3 | Grave Budget Tracker | 4 | low | over | 1 | 1 | 1 | 2 | 2 | 2 | **Embalm** |
| 4 | Specter Scheduler | 5 | low | on | 1 | 1 | 1 | 1 | 2 | 2 | **Séance** |
| 5 | Invoice Whisperer | 7 | low | on | 2 | 2 | 1 | 1 | 2 | 2 | **Resurrect** |
| 6 | Midnight Momentum | 10 | low | on | 3 | 3 | 3 | 3 | 2 | 3 | **Unleash** |

**Verification walkthrough:**

1. **Tombstone Transcriber** → `evidence=1 ≤ 1`, `usage=0 ≤ 1`, `months=18 ≥ 9` → **Bury** ✓
2. **Phantom Compliance Bot** → Bury? No (`evidence=2 > 1`). `risk=high`, `controls=1 ≤ 1` → **Exorcise** ✓
3. **Grave Budget Tracker** → Bury? `evidence=1 ≤ 1`, `usage=1 ≤ 1`, but `months=4 < 9` and `fit=2 > 1` → no. Exorcise? No (`risk=low`). Embalm? `spend=over`, `evidence=1 < 2`, `usage=1 < 2` → **Embalm** ✓
4. **Specter Scheduler** → Bury? `months=5 < 9` and `fit=2 > 1` → no. Exorcise? No (`risk=low`). Embalm? `fit=2 > 1` → no; `spend=on` → no. Unleash? `evidence=1 < 3` → no. Resurrect? `evidence=1 < 2` and `usage=1 < 2` → no. → **Séance** ✓
5. **Invoice Whisperer** → Bury? No (`evidence=2 > 1`). Exorcise? No. Embalm? `fit=2 > 1` → no. Unleash? `usage=1 < 3` → no. Resurrect? `evidence=2 ≥ 2` → **Resurrect** ✓
6. **Midnight Momentum** → Bury? No (`evidence=3 > 1`). Exorcise? No (`risk=low`). Embalm? `fit=3 > 1` → no. Unleash? `evidence=3 ≥ 3`, `usage=3 ≥ 3`, `controls=2 ≥ 2`, `owner=3 ≥ 2`, `data=3 ≥ 2` → **Unleash** ✓

---

## Error Handling

| Scenario | Response |
|----------|----------|
| `localStorage.getItem` throws | `load()` catches, returns `[]`; app bootstraps with samples (REQ-028 AC2) |
| `localStorage.setItem` throws | `save()` catches, calls registered handler which shows non-blocking toast: "Could not save — data is safe this session but won't persist." (REQ-028 AC3) |
| `triage` called with junk input | `normalize()` sanitizes all fields; engine returns a valid `TriageResult` without throwing (REQ-013) |
| Form submitted with empty name | Inline error shown via `textContent`; form not submitted (REQ-015 AC1) |
| Form submitted with out-of-range months | Inline error; not submitted (REQ-015 AC2) |

---

## Dependencies

| Dependency | Version | Use |
|------------|---------|-----|
| fast-check | ^3.x | Property-based test generators (dev only) |
| node:test  | built-in (Node 22) | Test runner (dev only) |

No runtime dependencies. No build step. No bundler. The browser loads all JS as native ES modules via `<script type="module">` in `index.html`.


