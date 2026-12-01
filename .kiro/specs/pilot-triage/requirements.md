# Requirements Document

## Introduction

Pilot Morgue is a static, single-page web application by deepmoat.ai that triages zombie AI pilots — projects that never die and never ship. A leadership team enters one record per pilot and receives a triage verdict, a pulse score, human-readable reasons, and a concrete next step. The application runs entirely in the browser with no server, no network calls, and no external dependencies at runtime. All six verdicts are always present in the app as sample data so users understand the system before entering real pilots.

## Glossary

- **Triage_Engine**: The pure ES module (`engine.js`) that accepts a plain pilot object and returns a plain triage result. It has no DOM access and no side effects other than computation.
- **Interface_Layer**: The HTML/CSS/JS layer that renders the UI, reads from and writes to `localStorage`, and calls the Triage_Engine. It never executes triage logic directly.
- **Pilot**: One record describing a single AI initiative under review. Contains a name, months in pilot, risk exposure, spend vs plan, and six signal scores.
- **Signal**: One of six scored dimensions of a pilot: `owner`, `evidence`, `usage`, `data`, `controls`, `fit`. Each is an integer 0–4.
- **Pulse**: A weighted composite score 0–100 derived from the six signals. `evidence` and `usage` each count double weight.
- **Verdict**: The single triage outcome assigned to a pilot by the first matching triage rule. One of: Bury, Exorcise, Embalm, Séance, Resurrect, Unleash.
- **Reasons**: At least two plain-language statements generated for each pilot, each referencing one or more input values.
- **Next_Step**: One concrete action sentence generated for each pilot based on its verdict.
- **Human_Review_Flag**: A boolean attached to each triage result. True when risk is moderate or high, or when the verdict is Unleash or Bury.
- **Tombstone_Card**: A card in the graveyard grid that represents one pilot. Its color encodes the verdict. It includes the pilot name, pulse heartbeat line, verdict label, and human-review indicator.
- **Heartbeat_Line**: An animated SVG polyline on each Tombstone_Card that encodes pulse via amplitude and speed. The Bury verdict always renders a flatline.
- **Admit_Form**: The form used to add or edit a pilot record. Rendered inside a native `<dialog>` element.
- **Autopsy_Panel**: The detail view for a single pilot. Shows all inputs, the full triage result (pulse, verdict, reasons, next step, human-review flag), and a labeled meter per signal score.
- **Sample_Pilot**: One of six fictional pilot records shipped with the app, one per verdict. Carries a visible "Sample" badge and cannot be permanently deleted without user confirmation.
- **One_Page_Brief**: A print-optimized table of all pilots showing Pilot, Verdict (spooky name and plain meaning), Pulse, Human review, and Next step, plus the current date, the disclaimer, and the footer. Fits one page for up to 12 pilots.
- **localStorage_Store**: The single `localStorage` key under which all pilot records (samples and user-created) are persisted. Access is always wrapped in `try/catch`.

---

## Requirements

### REQ-001: Pulse Calculation

**User Story:** As a leadership team member, I want each pilot to have a numeric pulse score, so that I can compare pilot health at a glance without reading every signal.

#### Acceptance Criteria

1. THE Triage_Engine SHALL compute Pulse as the weighted mean of the six signals, where `evidence` and `usage` each carry weight 2 and all other signals carry weight 1, mapping the result to the range 0–100.
2. WHEN all six signals are 0, THE Triage_Engine SHALL return a Pulse of 0.
3. WHEN all six signals are 4, THE Triage_Engine SHALL return a Pulse of 100.
4. THE Triage_Engine SHALL return a Pulse that is an integer within the closed interval [0, 100].
5. WHEN a signal value increases and all other inputs remain constant, THE Triage_Engine SHALL return a Pulse that is greater than or equal to the previous Pulse.

---

### REQ-002: Verdict Assignment — Triage Rules

**User Story:** As a leadership team member, I want each pilot to receive exactly one verdict, so that I always have a clear starting point for a decision.

#### Acceptance Criteria

1. THE Triage_Engine SHALL evaluate the six triage rules in the order: Bury, Exorcise, Embalm, Unleash, Resurrect, Séance, and SHALL assign the verdict of the first rule whose conditions are satisfied.
2. WHEN `evidence <= 1` and `usage <= 1` and (`months >= 9` or `fit <= 1`), THE Triage_Engine SHALL assign verdict Bury.
3. WHEN `risk = high` and `controls <= 1` and the Bury rule did not match, THE Triage_Engine SHALL assign verdict Exorcise.
4. WHEN (`fit <= 1`) or (`spend = over` and `evidence < 2` and `usage < 2`), and neither Bury nor Exorcise matched, THE Triage_Engine SHALL assign verdict Embalm.
5. WHEN `evidence >= 3` and `usage >= 3` and `controls >= 2` and `owner >= 2` and `data >= 2`, and no earlier rule matched, THE Triage_Engine SHALL assign verdict Unleash.
6. WHEN (`evidence >= 2` or `usage >= 2`) and no earlier rule matched, THE Triage_Engine SHALL assign verdict Resurrect.
7. WHEN no earlier rule matched, THE Triage_Engine SHALL assign verdict Séance.
8. THE Triage_Engine SHALL assign exactly one verdict per pilot record.

---

### REQ-003: Reasons

**User Story:** As a leadership team member, I want each verdict to include specific reasons, so that I can explain the triage outcome to stakeholders without interpreting raw scores.

#### Acceptance Criteria

1. THE Triage_Engine SHALL produce at least two reasons for every pilot record.
2. WHEN generating reasons, THE Triage_Engine SHALL reference at least one input value (signal score, risk level, months, or spend) in each reason.
3. WHEN verdict is Resurrect, THE Triage_Engine SHALL identify the two signals with the lowest scores and name them in a reason.
4. THE Triage_Engine SHALL express reasons as plain declarative sentences without ROI claims, savings figures, or specific performance results.

---

### REQ-004: Next Step

**User Story:** As a leadership team member, I want each triage result to include one concrete next step, so that the team knows what to do immediately after the review meeting.

#### Acceptance Criteria

1. THE Triage_Engine SHALL produce exactly one Next_Step per pilot record.
2. WHEN verdict is Séance, THE Triage_Engine SHALL include in the Next_Step one measurable test to run and the judge-by date (today + 30 days, computed with UTC math); if `today` is not a valid YYYY-MM-DD string, the Next_Step SHALL say "30 days from admission" in place of a date.
3. THE Triage_Engine SHALL express the Next_Step as a single actionable sentence.
4. THE Triage_Engine SHALL NOT present the Next_Step as a final decision; the Next_Step SHALL be framed as a starting point for a human decision.

---

### REQ-005: Human-Review Flag

**User Story:** As a leadership team member, I want certain pilots flagged for human review, so that high-stakes outcomes receive deliberate attention before action is taken.

#### Acceptance Criteria

1. WHEN `risk = moderate` or `risk = high`, THE Triage_Engine SHALL set Human_Review_Flag to true.
2. WHEN verdict is Unleash or verdict is Bury, THE Triage_Engine SHALL set Human_Review_Flag to true.
3. WHEN `risk = low` and verdict is not Unleash and verdict is not Bury, THE Triage_Engine SHALL set Human_Review_Flag to false.
4. THE Triage_Engine SHALL set Human_Review_Flag on every triage result without exception.

---

### REQ-006: Triage Engine Module Boundary

**User Story:** As a developer, I want the triage engine isolated from the DOM, so that the core logic can be tested independently and ported without rewriting business rules.

#### Acceptance Criteria

1. THE Triage_Engine SHALL be implemented as a single ES module that exports a pure function accepting a plain pilot object and returning a plain result object.
2. THE Triage_Engine SHALL NOT import from the Interface_Layer or reference any browser global (`window`, `document`, `localStorage`, `fetch`, or `navigator`).
3. THE Interface_Layer SHALL import and call the Triage_Engine; THE Triage_Engine SHALL NOT import the Interface_Layer.
4. WHEN the Triage_Engine function is called with the same input, THE Triage_Engine SHALL return an identical result on every call (determinism).

---

### REQ-007: Property-Based Test — Output Completeness

**User Story:** As a developer, I want automated proof that every valid input produces a complete result, so that no pilot record can silently produce a broken triage output.

#### Acceptance Criteria

1. THE Test_Suite SHALL include a property-based test using fast-check that generates arbitrary valid pilot inputs (name as non-empty string, months 0–60, risk one of low/moderate/high, spend one of under/on/over, each signal an integer 0–4).
2. WHEN the property-based test generates a valid pilot input, THE Triage_Engine SHALL return exactly one verdict from the set {Bury, Exorcise, Embalm, Séance, Resurrect, Unleash}.
3. WHEN the property-based test generates a valid pilot input, THE Triage_Engine SHALL return at least two reasons.
4. WHEN the property-based test generates a valid pilot input, THE Triage_Engine SHALL return exactly one Next_Step.

---

### REQ-008: Property-Based Test — Determinism

**User Story:** As a developer, I want automated proof that the triage engine is deterministic, so that two users entering the same pilot data always see the same verdict.

#### Acceptance Criteria

1. THE Test_Suite SHALL include a property-based test that calls the Triage_Engine twice with the same generated input.
2. WHEN the Triage_Engine is called twice with identical input, THE Test_Suite SHALL assert that both calls return the same verdict, the same pulse, and the same Human_Review_Flag value.

---

### REQ-009: Property-Based Test — Pulse Monotonicity and Range

**User Story:** As a developer, I want automated proof that pulse behaves correctly, so that users can trust the heartbeat visualization as a reliable signal.

#### Acceptance Criteria

1. THE Test_Suite SHALL include a property-based test that verifies Pulse is always within [0, 100] for any valid input.
2. THE Test_Suite SHALL include a property-based test that generates a valid pilot, increments one signal by 1 (capped at 4), and asserts that the resulting Pulse is greater than or equal to the original Pulse.

---

### REQ-010: Property-Based Test — High Risk Controls Constraint

**User Story:** As a developer, I want automated proof that high-risk pilots with weak controls cannot receive positive verdicts, so that the governance rule is never bypassed.

#### Acceptance Criteria

1. THE Test_Suite SHALL include a property-based test generating pilots with `risk = high` and `controls <= 1`.
2. WHEN `risk = high` and `controls <= 1`, THE Test_Suite SHALL assert that the verdict is never Unleash and never Resurrect.

---

### REQ-011: Property-Based Test — Human-Review Flag Correctness

**User Story:** As a developer, I want automated proof that the human-review flag fires under exactly the right conditions, so that no high-stakes verdict escapes manual scrutiny.

#### Acceptance Criteria

1. THE Test_Suite SHALL include a property-based test generating arbitrary valid pilot inputs.
2. WHEN risk is moderate or high, THE Test_Suite SHALL assert that Human_Review_Flag is true.
3. WHEN verdict is Unleash or Bury, THE Test_Suite SHALL assert that Human_Review_Flag is true.
4. WHEN risk is low and verdict is not Unleash and verdict is not Bury, THE Test_Suite SHALL assert that Human_Review_Flag is false.

---

### REQ-012: Property-Based Test — Unleash Stability

**User Story:** As a developer, I want automated proof that a pilot already earning Unleash cannot be downgraded by increasing evidence or usage, so that the scale verdict is stable.

#### Acceptance Criteria

1. THE Test_Suite SHALL include a property-based test that finds inputs producing the Unleash verdict across all valid values of risk, spend, months, and fit, then generates a variant with `evidence` and/or `usage` increased (each capped at 4).
2. WHEN the modified input is triaged, THE Test_Suite SHALL assert that the verdict remains Unleash.

---

### REQ-013: Property-Based Test — Fault Tolerance

**User Story:** As a developer, I want automated proof that the triage engine never crashes on bad input, so that a user typing garbage into the form cannot break the application.

#### Acceptance Criteria

1. THE Test_Suite SHALL include a property-based test generating arbitrary inputs including null, undefined, negative numbers, strings where numbers are expected, values outside defined ranges, Symbol values, BigInt values, objects whose getters or valueOf throw, a missing or invalid `today` argument, and a missing options argument.
2. WHEN the Triage_Engine receives junk or out-of-range input, THE Triage_Engine SHALL return a valid normal result and SHALL NOT throw an uncaught exception and SHALL NOT return an error object.

---

### REQ-014: Admit Form — Input Fields

**User Story:** As a leadership team member, I want a form to enter all pilot data, so that I can record each pilot completely without leaving the application.

#### Acceptance Criteria

1. THE Admit_Form SHALL include a text field for pilot name.
2. THE Admit_Form SHALL include a numeric input for months in pilot accepting values 0–60.
3. THE Admit_Form SHALL include a select control for risk exposure with options: low, moderate, high.
4. THE Admit_Form SHALL include a select control for spend vs plan with options: under, on, over.
5. THE Admit_Form SHALL include six range sliders for the signals `owner`, `evidence`, `usage`, `data`, `controls`, and `fit`, each accepting integer values 0–4 and displaying the current score alongside a plain meaning (0 = none, 1 = weak, 2 = partial, 3 = good, 4 = strong).
6. THE Admit_Form SHALL label each signal with its full name so that users understand what each control represents.

---

### REQ-015: Admit Form — Validation

**User Story:** As a leadership team member, I want the form to prevent invalid submissions, so that the triage engine always receives well-formed data.

#### Acceptance Criteria

1. WHEN the user submits the Admit_Form with an empty name field, THE Interface_Layer SHALL display an inline validation error and SHALL NOT submit the record.
2. WHEN the user submits the Admit_Form with a months value outside 0–60, THE Interface_Layer SHALL display an inline validation error and SHALL NOT submit the record.
3. WHEN the user submits the Admit_Form with a signal value outside 0–4, THE Interface_Layer SHALL display an inline validation error and SHALL NOT submit the record.
4. WHEN the Admit_Form passes all validation checks, THE Interface_Layer SHALL pass the record to the Triage_Engine and display the resulting Tombstone_Card in the graveyard.

---

### REQ-016: Admit Form — Dialog Container

**User Story:** As a leadership team member, I want the form to appear in a focused dialog, so that adding a pilot does not navigate away from the graveyard view.

#### Acceptance Criteria

1. THE Interface_Layer SHALL render the Admit_Form inside a native `<dialog>` element.
2. WHEN the Admit_Form dialog is open and the user presses the Escape key, THE Interface_Layer SHALL close the dialog without saving changes.
3. WHEN the Admit_Form dialog is open, THE Interface_Layer SHALL trap keyboard focus within the dialog until it is closed.
4. WHEN the Admit_Form dialog closes after a successful submission, THE Interface_Layer SHALL return keyboard focus to the element that triggered the dialog.

---

### REQ-017: Graveyard — Tombstone Cards

**User Story:** As a leadership team member, I want to see all pilots as cards in a graveyard grid, so that I can read the status of the entire portfolio at a glance.

#### Acceptance Criteria

1. THE Interface_Layer SHALL render one Tombstone_Card per pilot record in a responsive grid.
2. THE Interface_Layer SHALL apply a distinct background or border color to each Tombstone_Card based on its verdict, using a consistent color-to-verdict mapping across all pilots.
3. THE Interface_Layer SHALL display the pilot name and the verdict label (spooky name and plain meaning together, e.g., "Bury — Stop it") on each Tombstone_Card.
4. WHEN a Tombstone_Card represents a Sample_Pilot, THE Interface_Layer SHALL display a visible "Sample" badge on that card.
5. WHEN Human_Review_Flag is true, THE Interface_Layer SHALL display a visible human-review indicator on the Tombstone_Card.

---

### REQ-018: Graveyard — Heartbeat Animation

**User Story:** As a leadership team member, I want each tombstone to show a heartbeat line that reflects the pilot's pulse, so that I can read pilot health without opening the detail panel.

#### Acceptance Criteria

1. THE Interface_Layer SHALL render a Heartbeat_Line on every Tombstone_Card that is not assigned the Bury verdict.
2. WHEN verdict is Bury, THE Interface_Layer SHALL render a flatline (zero amplitude, no animation) regardless of the Pulse value.
3. WHEN Pulse is higher, THE Interface_Layer SHALL render the Heartbeat_Line with greater amplitude and faster animation speed than a card with lower Pulse.
4. WHILE `prefers-reduced-motion` is active, THE Interface_Layer SHALL freeze all Heartbeat_Line animations and SHALL display a static representation of the pulse instead.

---

### REQ-019: Graveyard — Entry Animation

**User Story:** As a leadership team member, I want tombstone cards to rise into view when added, so that the transition feels consistent with the graveyard theme.

#### Acceptance Criteria

1. WHEN Tombstone_Cards are rendered on the first page load, THE Interface_Layer SHALL animate them rising into their final positions one after another in sequence.
2. WHEN a new Tombstone_Card is admitted to the graveyard, THE Interface_Layer SHALL animate it rising into its final position.
3. WHILE `prefers-reduced-motion` is active, THE Interface_Layer SHALL skip the entry animation and render the card in its final position immediately.

---

### REQ-020: Autopsy Panel

**User Story:** As a leadership team member, I want to open a detail view for any pilot, so that I can read the full triage reasoning before making a decision.

#### Acceptance Criteria

1. WHEN the user activates a Tombstone_Card, THE Interface_Layer SHALL open the Autopsy_Panel for that pilot.
2. THE Autopsy_Panel SHALL display all pilot inputs: name, months, risk, spend, and all six signal scores.
3. THE Autopsy_Panel SHALL display the full triage result: Pulse, verdict (spooky name and plain meaning), all reasons, Next_Step, and Human_Review_Flag status, with a labeled meter for each of the six signal scores.
4. WHEN the Autopsy_Panel is open and the user presses the Escape key, THE Interface_Layer SHALL close the panel.

---

### REQ-021: Yard Toolbar

**User Story:** As a leadership team member, I want quick actions for managing the graveyard, so that I can populate, clear, or print the pilot portfolio in one click.

#### Acceptance Criteria

1. THE Interface_Layer SHALL display a toolbar with exactly four buttons: "Admit a pilot", "Load samples", "Clear the yard", and "Show the brief".
2. WHEN the user activates "Admit a pilot", THE Interface_Layer SHALL open the Admit_Form dialog.
3. WHEN the user activates "Load samples", THE Interface_Layer SHALL add any of the six Sample_Pilot records that are not already present in the localStorage_Store, leaving user pilots untouched.
4. WHEN the user activates "Clear the yard", THE Interface_Layer SHALL ask the user to confirm using a native dialog, and on confirmation SHALL remove every pilot record from the localStorage_Store and from the graveyard display, leaving an empty list that persists on reload.
5. WHEN the user activates "Show the brief", THE Interface_Layer SHALL display the one-page brief on screen with a Print button; activating Print SHALL print the brief. Printing from anywhere in the app SHALL print the brief.

---

### REQ-022: Six Sample Pilots

**User Story:** As a new user, I want to see a fully populated graveyard on first load, so that I understand all six verdicts before entering any real pilot data.

#### Acceptance Criteria

1. THE Interface_Layer SHALL ship with six Sample_Pilot records, one producing each verdict: Bury, Exorcise, Embalm, Séance, Resurrect, Unleash. Each sample SHALL be a fictional pilot with a short, funny, spooky name that contains no "ROI" and no real brand name (e.g., "Invoice Whisperer").
2. WHEN the localStorage_Store key does not exist (first visit), THE Interface_Layer SHALL load the six Sample_Pilot records into the store and display them. After "Clear the yard" the store key exists with an empty list and samples SHALL NOT be reloaded on subsequent page loads.
3. THE Interface_Layer SHALL display a visible "Sample" badge on every Tombstone_Card and Autopsy_Panel entry that represents a Sample_Pilot.
4. THE Triage_Engine SHALL produce the expected verdict for each Sample_Pilot when triaged, confirming the sample data is consistent with the triage rules.

---

### REQ-023: One-Page Brief — Print View

**User Story:** As a leadership team member, I want to print a one-page summary of all pilots, so that I can share the portfolio status in a meeting without a screen.

#### Acceptance Criteria

1. WHILE `@media print` is active, THE Interface_Layer SHALL render a table of all pilots showing: Pilot (name), Verdict (spooky name and plain meaning), Pulse, Human review flag, and Next_Step. The printed output SHALL also include the current date, the disclaimer that verdicts are starting points for a human decision, and the footer sentence. The layout SHALL fit one page for up to 12 pilots at standard paper size.
2. WHILE `@media print` is active, THE Interface_Layer SHALL hide all interactive controls, animations, and decorative UI elements.
3. WHILE `@media print` is active, THE Interface_Layer SHALL apply print-safe typography and layout so the table fits on one page at standard paper size.
4. WHILE `@media print` is active, THE Interface_Layer SHALL display each Sample_Pilot row with a visible "Sample" label.

---

### REQ-024: Accessibility — Viewport and Layout

**User Story:** As a user on a mobile device, I want the application to be usable on a 360 px screen, so that I can triage pilots from a phone during a meeting.

#### Acceptance Criteria

1. THE Interface_Layer SHALL render a usable layout at viewport widths from 360 px upward with no horizontal overflow and no clipped interactive controls.
2. THE Interface_Layer SHALL use relative sizing units so that text scales with the user's browser font size settings.

---

### REQ-025: Accessibility — Keyboard Navigation and Focus

**User Story:** As a keyboard-only user, I want visible focus styles and logical tab order, so that I can operate every part of the application without a mouse.

#### Acceptance Criteria

1. THE Interface_Layer SHALL apply a visible focus style to every interactive element (buttons, inputs, selects, card activators, links) when focused via keyboard.
2. THE Interface_Layer SHALL maintain a logical tab order that matches the visual reading order.
3. WHEN a dialog or panel opens, THE Interface_Layer SHALL move keyboard focus to the first interactive element inside it.
4. WHEN a dialog or panel closes, THE Interface_Layer SHALL return keyboard focus to the element that triggered it.

---

### REQ-026: Accessibility — Reduced Motion

**User Story:** As a user with vestibular sensitivity, I want animations disabled when I have set prefers-reduced-motion, so that the application does not cause discomfort.

#### Acceptance Criteria

1. WHILE `prefers-reduced-motion: reduce` is active, THE Interface_Layer SHALL disable or freeze all CSS transitions and animations, including Heartbeat_Line animation and Tombstone_Card entry animation.
2. WHILE `prefers-reduced-motion: reduce` is active, THE Interface_Layer SHALL display a static visual representation in place of each animation.

---

### REQ-027: Privacy — No Network Calls

**User Story:** As a user handling sensitive portfolio information, I want the application to make no network calls, so that pilot data never leaves my device.

#### Acceptance Criteria

1. THE Interface_Layer SHALL NOT make any HTTP requests, WebSocket connections, or calls to `fetch`, `XMLHttpRequest`, or any browser networking API.
2. THE Triage_Engine SHALL NOT make any network calls.
3. THE Interface_Layer SHALL load no resources from external origins: no CDN scripts, no web fonts, no analytics, no images from other hosts.

---

### REQ-028: Privacy — Local Persistence

**User Story:** As a user who returns to the application, I want my pilots saved between sessions, so that I do not need to re-enter data each time.

#### Acceptance Criteria

1. THE Interface_Layer SHALL persist all pilot records to `localStorage` under a single key after every admit, load or clear operation.
2. THE Interface_Layer SHALL wrap every `localStorage` read and write in a `try/catch` block.
3. WHEN a `localStorage` write fails, THE Interface_Layer SHALL display a non-blocking warning to the user and SHALL continue operating with the in-memory state.
4. WHEN the page loads, THE Interface_Layer SHALL read from `localStorage` and restore all previously saved pilot records.

---

### REQ-029: Privacy — DOM Text Escaping

**User Story:** As a user who may enter special characters in pilot names, I want those characters to render correctly and safely, so that the application is not vulnerable to script injection.

#### Acceptance Criteria

1. THE Interface_Layer SHALL escape all user-supplied text before inserting it into the DOM.
2. THE Interface_Layer SHALL NOT use `innerHTML` to insert any string that originates from user input or from `localStorage`.
3. WHEN a pilot name contains characters such as `<`, `>`, `"`, or `&`, THE Interface_Layer SHALL render those characters as visible text, not as HTML markup.

---

### REQ-030: Disclaimer — Verdicts Are Starting Points

**User Story:** As a user reading triage results, I want a visible disclaimer that verdicts are not final decisions, so that the application cannot be misread as an autonomous decision-maker.

#### Acceptance Criteria

1. THE Interface_Layer SHALL display a disclaimer visible in the main view stating that verdicts are starting points for a human decision, not conclusions.
2. THE Interface_Layer SHALL NOT display any claim of ROI, cost savings, or specific performance results anywhere in the UI or generated text.
3. THE Interface_Layer SHALL display the exact footer text: "Pilot Morgue is an open-source demo by deepmoat.ai, an AI decision intelligence firm. Built for Kiroween 2026."
