---
inclusion: always
---

# Tech: Pilot Morgue

## Stack

- Static site: HTML, CSS, ES modules only
- No build step, no bundler, no transpiler
- No runtime dependencies
- One dev dependency: **fast-check** (property-based testing)
- Node 22; tests run with `node:test` via `npm test`

## Module boundaries

The triage engine is a **pure ES module with no DOM access**. It takes plain objects in and returns plain objects out. The interface layer imports the engine; the engine never imports the interface. This boundary must be maintained in all code.

## Property-based tests (fast-check + node:test)

Tests must prove:

1. Every valid input produces exactly one known verdict, at least two reasons, and a next step.
2. Same input always produces the same verdict (determinism).
3. Pulse stays in range 0–100 and never falls when a signal value increases.
4. High risk with `controls <= 1` never produces Unleash (Scale) or Resurrect (Improve).
5. The human-review flag fires exactly when: risk is moderate or high, or verdict is Unleash or Bury.
6. Raising `evidence` and/or `usage` on a pilot whose verdict is Unleash always leaves the verdict Unleash.
7. Junk or out-of-range input never throws an uncaught exception.

## Privacy rules

- Nothing leaves the device: no network calls of any kind, no AI calls, no API keys.
- The page loads no outside resources: no CDN, web fonts, analytics, or images from other hosts.
- Persistence: `localStorage` only, always wrapped in `try/catch`. Samples and user pilots are stored together under one `localStorage` key.
- All user-supplied text must be escaped before it reaches the DOM. No `innerHTML` with raw user input.

## Accessibility rules

- Minimum viewport: 360 px (phone width); layout must be usable from 360 px up.
- Respect `prefers-reduced-motion`: disable or freeze all animations when set.
- Keyboard focus must be visibly styled on every interactive element.
- The one-page brief (pilot table) must print cleanly (`@media print`).
