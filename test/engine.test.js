/**
 * engine.test.js — Property-based and example tests for the triage engine.
 * Uses node:test + fast-check 4.
 * deepmoat.ai · Pilot Morgue
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fc from '../node_modules/fast-check/lib/fast-check.js';
import { triage, normalize, computePulse, VERDICTS, SIGNALS } from '../js/engine.js';

// ---------------------------------------------------------------------------
// Shared constants
// ---------------------------------------------------------------------------

const VERDICT_IDS = new Set(VERDICTS.map(v => v.id));
const RUNS = 1000;
const FIXED_TODAY = "2026-11-01";

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

/** A signal value in [0,4]. */
const signalArb = fc.integer({ min: 0, max: 4 });

/** A valid pilot object (all fields in spec range). */
const validPilotArb = fc.record({
  name:     fc.string({ minLength: 1, maxLength: 80 }),
  months:   fc.integer({ min: 0, max: 60 }),
  risk:     fc.constantFrom("low", "moderate", "high"),
  spend:    fc.constantFrom("under", "on", "over"),
  owner:    signalArb,
  evidence: signalArb,
  usage:    signalArb,
  data:     signalArb,
  controls: signalArb,
  fit:      signalArb,
});

// ---------------------------------------------------------------------------
// P1 — Output Completeness
// ---------------------------------------------------------------------------

test('P1: every valid input produces a known verdict, ≥2 reasons, and a non-empty nextStep', () => {
  fc.assert(
    fc.property(validPilotArb, (pilot) => {
      const result = triage(pilot, { today: FIXED_TODAY });
      assert.ok(VERDICT_IDS.has(result.verdict), `Unknown verdict: ${result.verdict}`);
      assert.ok(Array.isArray(result.reasons), 'reasons must be an array');
      assert.ok(result.reasons.length >= 2, `Expected ≥2 reasons, got ${result.reasons.length}`);
      for (const r of result.reasons) {
        assert.strictEqual(typeof r, 'string', 'each reason must be a string');
        assert.ok(r.length > 0, 'reason must be non-empty');
      }
      assert.strictEqual(typeof result.nextStep, 'string');
      assert.ok(result.nextStep.length > 0, 'nextStep must be non-empty');
    }),
    { numRuns: RUNS }
  );
});

// ---------------------------------------------------------------------------
// P2 — Determinism
// ---------------------------------------------------------------------------

test('P2: same input always produces the same verdict, pulse, and humanReview', () => {
  fc.assert(
    fc.property(validPilotArb, (pilot) => {
      const r1 = triage(pilot, { today: FIXED_TODAY });
      const r2 = triage(pilot, { today: FIXED_TODAY });
      assert.strictEqual(r1.verdict, r2.verdict);
      assert.strictEqual(r1.pulse,   r2.pulse);
      assert.strictEqual(r1.humanReview, r2.humanReview);
    }),
    { numRuns: RUNS }
  );
});

// ---------------------------------------------------------------------------
// P3 — Pulse Range and Monotonicity
// ---------------------------------------------------------------------------

test('P3: pulse is always in [0,100] and never falls when a signal increases', () => {
  // Range
  fc.assert(
    fc.property(validPilotArb, (pilot) => {
      const { pulse } = triage(pilot, { today: FIXED_TODAY });
      assert.ok(pulse >= 0 && pulse <= 100, `Pulse out of range: ${pulse}`);
    }),
    { numRuns: RUNS }
  );

  // Monotonicity: pick a signal key and increment it by 1 (capped at 4)
  const signalKeys = SIGNALS.map(s => s.key);
  fc.assert(
    fc.property(
      validPilotArb,
      fc.constantFrom(...signalKeys),
      (pilot, key) => {
        const original = triage(pilot, { today: FIXED_TODAY }).pulse;
        const modified = { ...pilot, [key]: Math.min(4, pilot[key] + 1) };
        const raised   = triage(modified, { today: FIXED_TODAY }).pulse;
        assert.ok(raised >= original, `Pulse fell from ${original} to ${raised} when ${key} increased`);
      }
    ),
    { numRuns: RUNS }
  );
});

// ---------------------------------------------------------------------------
// P4 — High Risk Controls Constraint
// ---------------------------------------------------------------------------

test('P4: risk=high and controls≤1 never yields Unleash or Resurrect', () => {
  const highControlsArb = fc.record({
    name:     fc.string({ minLength: 1, maxLength: 80 }),
    months:   fc.integer({ min: 0, max: 60 }),
    risk:     fc.constant("high"),
    spend:    fc.constantFrom("under", "on", "over"),
    owner:    signalArb,
    evidence: signalArb,
    usage:    signalArb,
    data:     signalArb,
    controls: fc.integer({ min: 0, max: 1 }),
    fit:      signalArb,
  });

  fc.assert(
    fc.property(highControlsArb, (pilot) => {
      const { verdict } = triage(pilot, { today: FIXED_TODAY });
      assert.notStrictEqual(verdict, 'Unleash',   `Got Unleash with high risk + controls=${pilot.controls}`);
      assert.notStrictEqual(verdict, 'Resurrect', `Got Resurrect with high risk + controls=${pilot.controls}`);
    }),
    { numRuns: RUNS }
  );
});

// ---------------------------------------------------------------------------
// P5 — Human-Review Flag Correctness
// ---------------------------------------------------------------------------

test('P5: humanReview is true iff risk is moderate/high or verdict is Unleash/Bury', () => {
  fc.assert(
    fc.property(validPilotArb, (pilot) => {
      const result = triage(pilot, { today: FIXED_TODAY });
      const { verdict, humanReview } = result;
      const { risk } = pilot;

      if (risk === 'moderate' || risk === 'high') {
        assert.strictEqual(humanReview, true, `Expected humanReview=true for risk=${risk}`);
      }
      if (verdict === 'Unleash' || verdict === 'Bury') {
        assert.strictEqual(humanReview, true, `Expected humanReview=true for verdict=${verdict}`);
      }
      if (risk === 'low' && verdict !== 'Unleash' && verdict !== 'Bury') {
        assert.strictEqual(humanReview, false,
          `Expected humanReview=false for risk=low, verdict=${verdict}`);
      }
    }),
    { numRuns: RUNS }
  );
});

// ---------------------------------------------------------------------------
// P6 — Unleash Stability
// ---------------------------------------------------------------------------

test('P6: raising evidence and/or usage on an Unleash pilot keeps verdict Unleash', () => {
  // Generate pilots that satisfy all Unleash pre-conditions (evidence≥3, usage≥3,
  // controls≥2, owner≥2, data≥2) across all risk / spend / months / fit values.
  // Rule 1 cannot fire (evidence≥3 > 1) so Bury is excluded.
  // Rule 2 cannot fire (controls≥2 > 1) so Exorcise is excluded.
  // Rule 3 cannot fire (evidence≥3 ≥ 2 so spend branch fails; fit is arbitrary).
  // We must exclude fit≤1 to prevent Rule 3 (Embalm) from firing.
  const unleashBaseArb = fc.record({
    name:     fc.string({ minLength: 1, maxLength: 80 }),
    months:   fc.integer({ min: 0, max: 60 }),
    risk:     fc.constantFrom("low", "moderate", "high"),
    spend:    fc.constantFrom("under", "on", "over"),
    owner:    fc.integer({ min: 2, max: 4 }),
    evidence: fc.integer({ min: 3, max: 4 }),
    usage:    fc.integer({ min: 3, max: 4 }),
    data:     fc.integer({ min: 2, max: 4 }),
    controls: fc.integer({ min: 2, max: 4 }),
    fit:      fc.integer({ min: 2, max: 4 }), // avoid Embalm (fit≤1)
  });

  fc.assert(
    fc.property(
      unleashBaseArb,
      fc.integer({ min: 0, max: 1 }), // how much to add to evidence
      fc.integer({ min: 0, max: 1 }), // how much to add to usage
      (pilot, addEv, addUs) => {
        // Confirm base is Unleash
        const base = triage(pilot, { today: FIXED_TODAY });
        fc.pre(base.verdict === 'Unleash');

        const modified = {
          ...pilot,
          evidence: Math.min(4, pilot.evidence + addEv),
          usage:    Math.min(4, pilot.usage    + addUs),
        };
        const raised = triage(modified, { today: FIXED_TODAY });
        assert.strictEqual(raised.verdict, 'Unleash',
          `Unleash became ${raised.verdict} after raising evidence/usage`);
      }
    ),
    { numRuns: RUNS }
  );
});

// ---------------------------------------------------------------------------
// P7 — Fault Tolerance
// ---------------------------------------------------------------------------

test('P7: junk or out-of-range inputs never throw', () => {
  // Per-field junk: combine valid values with nulls, undefineds, out-of-range ints,
  // random strings, and arrays.
  const junkFieldArb = fc.oneof(
    fc.integer({ min: -999, max: 999 }),
    fc.constant(null),
    fc.constant(undefined),
    fc.string(),
    fc.array(fc.integer()),
    fc.boolean(),
    fc.double(),
  );

  const junkPilotArb = fc.record({
    name:     junkFieldArb,
    months:   junkFieldArb,
    risk:     junkFieldArb,
    spend:    junkFieldArb,
    owner:    junkFieldArb,
    evidence: junkFieldArb,
    usage:    junkFieldArb,
    data:     junkFieldArb,
    controls: junkFieldArb,
    fit:      junkFieldArb,
  });

  const junkTodayArb = fc.oneof(
    fc.string(),
    fc.constant(null),
    fc.constant(undefined),
    fc.integer(),
    fc.boolean(),
  );

  fc.assert(
    fc.property(junkPilotArb, junkTodayArb, (pilot, junkToday) => {
      let result;
      let threw = false;
      try {
        result = triage(pilot, { today: junkToday });
      } catch (e) {
        threw = true;
      }
      assert.ok(!threw, `triage threw on junk input`);
      assert.ok(VERDICT_IDS.has(result.verdict), `Unexpected verdict: ${result.verdict}`);
    }),
    { numRuns: RUNS }
  );

  // Explicit: entire input is null or undefined
  for (const badInput of [null, undefined]) {
    let threw = false;
    try { triage(badInput, { today: FIXED_TODAY }); } catch (_) { threw = true; }
    assert.ok(!threw, `triage threw on input=${badInput}`);
  }

  // Explicit: Symbol, BigInt, function as entire input
  for (const badInput of [Symbol('x'), BigInt(42), () => {}]) {
    let threw = false;
    try { triage(badInput, { today: FIXED_TODAY }); } catch (_) { threw = true; }
    assert.ok(!threw, `triage threw on input=${String(badInput)}`);
  }

  // Explicit: arrays as entire input
  for (const badInput of [[], [1, 2, 3]]) {
    let threw = false;
    try { triage(badInput, { today: FIXED_TODAY }); } catch (_) { threw = true; }
    assert.ok(!threw, 'triage threw on array input');
  }

  // Explicit: NaN, Infinity as a signal value
  for (const badVal of [NaN, Infinity, -Infinity]) {
    let threw = false;
    try { triage({ evidence: badVal, usage: badVal }, { today: FIXED_TODAY }); } catch (_) { threw = true; }
    assert.ok(!threw, `triage threw on signal value ${badVal}`);
  }

  // Explicit: object whose getters throw
  const throwingGetter = new Proxy({}, {
    get(_target, prop) {
      if (prop === 'evidence') throw new Error('getter explosion');
      return undefined;
    }
  });
  {
    let threw = false;
    try { triage(throwingGetter, { today: FIXED_TODAY }); } catch (_) { threw = true; }
    assert.ok(!threw, 'triage threw when a getter throws');
  }

  // Explicit: valueOf throws
  const badValueOf = { valueOf() { throw new Error('valueOf bomb'); } };
  {
    let threw = false;
    try { triage({ evidence: badValueOf, usage: badValueOf }, { today: FIXED_TODAY }); } catch (_) { threw = true; }
    assert.ok(!threw, 'triage threw when valueOf throws');
  }

  // Explicit: toString throws
  const badToString = {
    toString() { throw new Error('toString bomb'); },
    valueOf() { throw new Error('valueOf bomb'); },
  };
  {
    let threw = false;
    try { triage({ name: badToString, risk: badToString }, { today: FIXED_TODAY }); } catch (_) { threw = true; }
    assert.ok(!threw, 'triage threw when toString throws');
  }

  // Explicit: Proxy whose traps throw
  const explodingProxy = new Proxy({}, {
    get() { throw new Error('proxy trap'); },
    has() { throw new Error('has trap'); },
  });
  {
    let threw = false;
    try { triage(explodingProxy, { today: FIXED_TODAY }); } catch (_) { threw = true; }
    assert.ok(!threw, 'triage threw on exploding Proxy');
  }

  // Explicit: circular object
  const circ = {};
  circ.self = circ;
  {
    let threw = false;
    try { triage(circ, { today: FIXED_TODAY }); } catch (_) { threw = true; }
    assert.ok(!threw, 'triage threw on circular object');
  }

  // Explicit: missing options argument
  {
    let threw = false;
    try { triage({ evidence: 2, usage: 2, fit: 2, controls: 2, owner: 2, data: 2 }); } catch (_) { threw = true; }
    assert.ok(!threw, 'triage threw with missing options');
  }

  // Explicit: null options
  {
    let threw = false;
    try { triage({ evidence: 2, usage: 2, fit: 2, controls: 2, owner: 2, data: 2 }, null); } catch (_) { threw = true; }
    assert.ok(!threw, 'triage threw with null options');
  }

  // Explicit: junk today values
  for (const junk of ['not-a-date', '2026-02-31', '99999-01-01', 9000, true, [], {}]) {
    let threw = false;
    try {
      triage({ evidence: 0, usage: 0 }, { today: junk });
    } catch (_) { threw = true; }
    assert.ok(!threw, `triage threw for today=${JSON.stringify(junk)}`);
  }
});

// ---------------------------------------------------------------------------
// Example tests: six-rule boundaries and rule-order priority
// ---------------------------------------------------------------------------

/** Minimal pilot with all signals at 0. */
function basePilot(overrides = {}) {
  return {
    name: 'Test Pilot',
    months: 0,
    risk: 'low',
    spend: 'under',
    owner: 0,
    evidence: 0,
    usage: 0,
    data: 0,
    controls: 0,
    fit: 0,
    ...overrides,
  };
}

// --- Rule 1: Bury ---

test('Rule 1 fires: evidence≤1, usage≤1, months≥9 → Bury', () => {
  const r = triage(basePilot({ evidence: 1, usage: 1, months: 9, fit: 2 }));
  assert.strictEqual(r.verdict, 'Bury');
  assert.strictEqual(r.humanReview, true);
});

test('Rule 1 fires: evidence≤1, usage≤1, fit≤1 (months<9) → Bury', () => {
  const r = triage(basePilot({ evidence: 0, usage: 0, months: 0, fit: 1 }));
  assert.strictEqual(r.verdict, 'Bury');
});

test('Rule 1 boundary: evidence=2 escapes Bury', () => {
  const r = triage(basePilot({ evidence: 2, usage: 0, months: 10, fit: 0 }));
  assert.notStrictEqual(r.verdict, 'Bury');
});

test('Rule 1 boundary: usage=2 escapes Bury', () => {
  const r = triage(basePilot({ evidence: 0, usage: 2, months: 10, fit: 0 }));
  assert.notStrictEqual(r.verdict, 'Bury');
});

// --- Rule 2: Exorcise ---

test('Rule 2 fires: risk=high, controls≤1 → Exorcise (when rule 1 does not fire)', () => {
  // Ensure rule 1 cannot fire: evidence=2 (>1)
  const r = triage(basePilot({ risk: 'high', controls: 1, evidence: 2, usage: 0, months: 0, fit: 2 }));
  assert.strictEqual(r.verdict, 'Exorcise');
  assert.strictEqual(r.humanReview, true);
});

test('Rule 2 boundary: controls=2 with risk=high escapes Exorcise', () => {
  const r = triage(basePilot({ risk: 'high', controls: 2, evidence: 2, usage: 2, fit: 2, owner: 2, data: 2 }));
  assert.notStrictEqual(r.verdict, 'Exorcise');
});

// --- Rule 3: Embalm ---

test('Rule 3 fires: fit≤1 (after rules 1 and 2 cleared) → Embalm', () => {
  // evidence=2 clears rule 1; risk=low, controls=2 clears rule 2
  const r = triage(basePilot({ fit: 1, risk: 'low', controls: 2, evidence: 2, usage: 2 }));
  assert.strictEqual(r.verdict, 'Embalm');
});

test('Rule 3 fires: spend=over, evidence<2, usage<2 → Embalm', () => {
  // fit=2 so the fit branch doesn't fire; evidence=1,usage=1; rule 1 needs months≥9 or fit≤1
  // Set months=0,fit=2 so rule 1 doesn't fire; risk=low controls=4 so rule 2 doesn't fire
  const r = triage(basePilot({ spend: 'over', evidence: 1, usage: 1, fit: 2, months: 0, risk: 'low', controls: 4 }));
  assert.strictEqual(r.verdict, 'Embalm');
});

// --- Rule 4: Unleash ---

test('Rule 4 fires: all Unleash conditions met → Unleash', () => {
  const r = triage(basePilot({
    evidence: 3, usage: 3, controls: 2, owner: 2, data: 2,
    fit: 2, risk: 'low', spend: 'under', months: 0,
  }));
  assert.strictEqual(r.verdict, 'Unleash');
  assert.strictEqual(r.humanReview, true);
  assert.ok(r.nextStep.includes('step-by-step rollout'));
});

test('Rule 4 boundary: evidence=2 blocks Unleash', () => {
  const r = triage(basePilot({ evidence: 2, usage: 3, controls: 2, owner: 2, data: 2, fit: 2 }));
  assert.notStrictEqual(r.verdict, 'Unleash');
});

// --- Rule 5: Resurrect ---

test('Rule 5 fires: evidence≥2, all higher rules cleared → Resurrect', () => {
  // No Bury (evidence=2>1 or usage OK), no Exorcise (risk=low), no Embalm (fit=2, spend=under)
  // No Unleash (usage=1<3)
  const r = triage(basePilot({ evidence: 2, usage: 1, fit: 2, risk: 'low', controls: 4, spend: 'under' }));
  assert.strictEqual(r.verdict, 'Resurrect');
});

test('Rule 5 fires: usage≥2, evidence=0 → Resurrect', () => {
  const r = triage(basePilot({ evidence: 0, usage: 2, fit: 2, risk: 'low', controls: 4, spend: 'under', months: 0 }));
  assert.strictEqual(r.verdict, 'Resurrect');
});

// --- Rule 6: Séance ---

test('Rule 6 fires: catch-all case → Séance', () => {
  // evidence=1,usage=1 means rules 5 fails; rule 1 needs months≥9 or fit≤1 — set fit=2,months=0
  // risk=low, controls=4 (no Exorcise), spend=under fit=2 (no Embalm)
  const r = triage(basePilot({ evidence: 1, usage: 1, fit: 2, risk: 'low', controls: 4, spend: 'under', months: 0 }));
  assert.strictEqual(r.verdict, 'Séance');
  assert.ok(r.nextStep.startsWith('Pick one number'), `nextStep: ${r.nextStep}`);
});

// --- Rule-order priority ---

test('Rule order: input matching rules 1 and 3 gives Bury (rule 1 wins)', () => {
  // evidence=0, usage=0, fit=0 → matches rule 1 (fit≤1) AND rule 3 (fit≤1)
  // months=0 so the months branch of rule 1 is off; fit=0 fires it
  const r = triage(basePilot({ evidence: 0, usage: 0, fit: 0, months: 0, risk: 'low', controls: 4 }));
  assert.strictEqual(r.verdict, 'Bury');
});

test('Rule order: input matching rules 2 and 3 gives Exorcise (rule 2 wins)', () => {
  // evidence=2 clears rule 1; risk=high, controls=0 → rule 2 fires
  // fit=0 would fire rule 3, but rule 2 matches first
  const r = triage(basePilot({ risk: 'high', controls: 0, evidence: 2, usage: 0, fit: 0, months: 0 }));
  assert.strictEqual(r.verdict, 'Exorcise');
});

test('Rule order: input matching rules 4 and 5 gives Unleash (rule 4 wins)', () => {
  // evidence=3, usage=3: satisfies both rule 4 (all conditions) and rule 5 (evidence≥2)
  const r = triage(basePilot({ evidence: 3, usage: 3, controls: 2, owner: 2, data: 2, fit: 2 }));
  assert.strictEqual(r.verdict, 'Unleash');
});

// --- Séance date math ---

test('Séance: today=2026-12-01 → judge-by date is 2026-12-31', () => {
  const r = triage(
    basePilot({ evidence: 1, usage: 1, fit: 2, risk: 'low', controls: 4, spend: 'under', months: 0 }),
    { today: '2026-12-01' }
  );
  assert.strictEqual(r.verdict, 'Séance');
  assert.ok(r.nextStep.includes('2026-12-31'), `Expected 2026-12-31 in nextStep: ${r.nextStep}`);
});

test('Séance fallback: invalid today → "30 days from admission"', () => {
  for (const bad of [undefined, null, 'not-a-date', '2026-02-31', '99999-01-01']) {
    const r = triage(
      basePilot({ evidence: 1, usage: 1, fit: 2, risk: 'low', controls: 4, spend: 'under', months: 0 }),
      { today: bad }
    );
    assert.strictEqual(r.verdict, 'Séance');
    assert.ok(r.nextStep.includes('30 days from admission'),
      `Expected fallback text for today=${JSON.stringify(bad)}, got: ${r.nextStep}`);
  }
});

test('Séance: invalid calendar date 2026-02-31 uses fallback', () => {
  const r = triage(
    basePilot({ evidence: 1, usage: 1, fit: 2, risk: 'low', controls: 4, spend: 'under', months: 0 }),
    { today: '2026-02-31' }
  );
  assert.strictEqual(r.verdict, 'Séance');
  assert.ok(r.nextStep.includes('30 days from admission'),
    `Expected fallback for 2026-02-31: ${r.nextStep}`);
});

test('Séance next step includes measurable-test template', () => {
  const r = triage(
    basePilot({ evidence: 1, usage: 1, fit: 2, risk: 'low', controls: 4, spend: 'under', months: 0 }),
    { today: '2026-11-01' }
  );
  assert.strictEqual(r.verdict, 'Séance');
  assert.ok(r.nextStep.startsWith('Pick one number that would show'),
    `Unexpected nextStep: ${r.nextStep}`);
  assert.ok(r.nextStep.includes('agree the target before you start'),
    `Missing agreement clause: ${r.nextStep}`);
});

// --- normalize: partial survival when one field getter throws ---

test('normalize: a throwing getter on one field does not lose other good fields', () => {
  const obj = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'evidence') throw new Error('evidence getter fails');
      if (prop === 'risk') return 'low';
      if (prop === 'fit') return 3;
      return undefined;
    }
  });
  const result = normalize(obj);
  // evidence should default to 0 (bad getter), other fields should parse normally
  assert.strictEqual(result.evidence, 0, 'evidence should default when getter throws');
  assert.strictEqual(result.risk, 'low', 'risk should survive if its getter is fine');
  assert.strictEqual(result.fit, 3, 'fit should survive if its getter is fine');
});

// --- VERDICTS order ---

test('VERDICTS array is in Unleash-first, Bury-last order', () => {
  const ids = VERDICTS.map(v => v.id);
  assert.deepStrictEqual(ids, ['Unleash', 'Resurrect', 'Séance', 'Exorcise', 'Embalm', 'Bury']);
});

// ---------------------------------------------------------------------------
// Rule 4: Unleash boundary — single-signal drops below threshold
// ---------------------------------------------------------------------------

// Base: low risk, under plan, all signals 4 → Unleash
const unleashBase = {
  name: 'Boundary Pilot',
  months: 2,
  risk: 'low',
  spend: 'under',
  owner: 4,
  evidence: 4,
  usage: 4,
  data: 4,
  controls: 4,
  fit: 4,
};

test('Unleash boundary: owner=1 blocks Unleash (owner<2)', () => {
  // Rule 4 requires owner>=2; dropping to 1 means the pilot falls through to Rule 5.
  const r = triage({ ...unleashBase, owner: 1 });
  assert.notStrictEqual(r.verdict, 'Unleash', `Expected not Unleash with owner=1, got ${r.verdict}`);
});

test('Unleash boundary: owner=2 keeps Unleash', () => {
  const r = triage({ ...unleashBase, owner: 2 });
  assert.strictEqual(r.verdict, 'Unleash', `Expected Unleash with owner=2, got ${r.verdict}`);
});

test('Unleash boundary: data=1 blocks Unleash (data<2)', () => {
  // Rule 4 requires data>=2; dropping to 1 falls through to Rule 5.
  const r = triage({ ...unleashBase, data: 1 });
  assert.notStrictEqual(r.verdict, 'Unleash', `Expected not Unleash with data=1, got ${r.verdict}`);
});

test('Unleash boundary: data=2 keeps Unleash', () => {
  const r = triage({ ...unleashBase, data: 2 });
  assert.strictEqual(r.verdict, 'Unleash', `Expected Unleash with data=2, got ${r.verdict}`);
});

test('Unleash boundary: controls=1 blocks Unleash (controls<2)', () => {
  // Rule 4 requires controls>=2; dropping to 1 triggers Rule 2 (risk=low, so no) then Rule 5.
  // risk=low so Rule 2 (Exorcise) does not fire; falls to Rule 5 since evidence/usage still >=2.
  const r = triage({ ...unleashBase, controls: 1 });
  assert.notStrictEqual(r.verdict, 'Unleash', `Expected not Unleash with controls=1, got ${r.verdict}`);
});

test('Unleash boundary: controls=2 keeps Unleash', () => {
  const r = triage({ ...unleashBase, controls: 2 });
  assert.strictEqual(r.verdict, 'Unleash', `Expected Unleash with controls=2, got ${r.verdict}`);
});
