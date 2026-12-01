---
inclusion: always
---

# Product: Pilot Morgue

**What it is:** Pilot Morgue, by deepmoat.ai, triages zombie AI pilots that never die and never ship, so a leadership team can decide what to do with each one.

**Who it is for:** Leadership teams managing a portfolio of AI pilots.

## Inputs (one record per pilot)

- Name (text)
- Months in pilot: 0–60
- Risk exposure: low | moderate | high
- Spend vs plan: under | on | over
- Six signals, each scored 0–4:
  1. Named business owner (`owner`)
  2. Evidence of value (`evidence`)
  3. Real usage (`usage`)
  4. Data readiness (`data`)
  5. Controls in place (`controls`)
  6. Strategic fit (`fit`)

## Outputs (one record per pilot)

- **Pulse** 0–100: weighted mean of the six signals; `evidence` and `usage` count double
- **Verdict**: exactly one (see below)
- **Reasons**: at least two, each quoting the inputs
- **Next step**: exactly one
- **Human-review flag**: see rule below

## Verdicts

| Spooky name | Plain meaning |
|-------------|---------------|
| Bury        | Stop it       |
| Exorcise    | Govern it first |
| Embalm      | Pause it      |
| Séance      | Prove it first |
| Resurrect   | Improve it    |
| Unleash     | Scale it      |

## Triage Rules (first match wins)

1. **Stop → Bury**: `evidence <= 1` and `usage <= 1` and (`months >= 9` or `fit <= 1`)
2. **Govern → Exorcise**: `risk = high` and `controls <= 1`
3. **Pause → Embalm**: `fit <= 1`, or `spend = over` with `evidence < 2` and `usage < 2`
4. **Scale → Unleash**: `evidence >= 3` and `usage >= 3` and `controls >= 2` and `owner >= 2` and `data >= 2`
5. **Improve → Resurrect**: `evidence >= 2` or `usage >= 2`; name the two weakest signals to fix first
6. **Prove → Séance**: everything else; set one measurable test and a date to judge it

## Human-Review Flag

Flag a pilot for human review if **any** of the following are true:
- Risk is not low (i.e. moderate or high)
- Verdict is Unleash (Scale) or Bury (Stop)

## What Pilot Morgue Must Never Claim

- ROI, savings, or specific results
- That a verdict is a final decision; verdicts are starting points for a human decision
