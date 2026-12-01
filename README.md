# Pilot Morgue

Triage zombie AI pilots that never die and never ship.

**Category:** Costume Contest, Kiroween 2026

---

## What it does

Pilot Morgue helps a leadership team decide what to do with each AI pilot in their portfolio. Each pilot gets a pulse score (0–100) and a verdict.

### Verdicts

| Spooky name | Plain meaning   |
|-------------|-----------------|
| Unleash     | Scale it        |
| Resurrect   | Improve it      |
| Séance      | Prove it first  |
| Exorcise    | Govern it first |
| Embalm      | Pause it        |
| Bury        | Stop it         |

### Triage rules (first match wins)

1. **Bury — Stop it**: evidence ≤ 1 and usage ≤ 1 and (months ≥ 9 or fit ≤ 1)
2. **Exorcise — Govern it first**: risk = high and controls ≤ 1
3. **Embalm — Pause it**: fit ≤ 1, or spend = over with evidence < 2 and usage < 2
4. **Unleash — Scale it**: evidence ≥ 3 and usage ≥ 3 and controls ≥ 2 and owner ≥ 2 and data ≥ 2
5. **Resurrect — Improve it**: evidence ≥ 2 or usage ≥ 2
6. **Séance — Prove it first**: everything else

### Pulse formula

Pulse is a weighted mean of six signals (each scored 0–4). Evidence and usage count double; the other four count once. The result is normalized to 0–100.

```
pulse = round(
  (owner + evidence*2 + usage*2 + data + controls + fit) / 10 * 25
)
```

### Human-review flag

A pilot is flagged for human review if risk is moderate or high, or if the verdict is Unleash or Bury.

---

## Run it

No build step. Serve the folder and open it in a browser.

```bash
python3 -m http.server 4173
```

Then open http://localhost:4173.

---

## Test it

```bash
npm install
npm test
```

Tests use fast-check for property-based testing on node:test. They cover determinism, pulse range, verdict coverage, the human-review flag, and junk-input safety.

---

## Privacy

Everything runs in your browser. Pilots are kept in this browser's local storage only. No network calls, no AI calls, no accounts.

---

## How Kiro was used

The product rules, tech constraints, and brand guidelines live in `.kiro/steering/`. The full feature spec — requirements, design decisions, and correctness properties — lives in `.kiro/specs/pilot-triage/`. Automation hooks (including a brand-check that flags forbidden words) live in `.kiro/hooks/`. A full writeup of the build is in `KIRO-WRITEUP.md`.

---

## Sample pilots

The six sample pilots that ship with the app are fictional. They exist to demonstrate each verdict. None of the data is real.

---

## License

MIT — see `LICENSE`.

---

> Pilot Morgue is an open-source demo by deepmoat.ai, an AI decision intelligence firm. Built for Kiroween 2026.
