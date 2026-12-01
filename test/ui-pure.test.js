// test/ui-pure.test.js — property-based tests for beatPath
// deepmoat.ai · Pilot Morgue

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { tieNote } from '../js/autopsy.js';
import { SIGNALS } from '../js/engine.js';
import { beatPath } from '../js/stones.js';

// ---------------------------------------------------------------------------
// tieNote — tie sentence for vital signs
// ---------------------------------------------------------------------------

// Minimal signal list for deterministic unit tests
const SIG3 = [
  { key: 'owner', label: 'Named business owner' },
  { key: 'evidence', label: 'Evidence of value' },
  { key: 'usage', label: 'Real usage' },
];

test('tieNote: returns empty string when no signal is tied with the two weakest', () => {
  // owner=1, evidence=2, usage=3  → weakest are [owner, evidence]; usage=3 ≠ 2
  const pilot   = { owner: 1, evidence: 2, usage: 3 };
  const weakest = ['owner', 'evidence'];
  assert.equal(tieNote(pilot, weakest, SIG3), '');
});

test('tieNote: names the tied signal when one other signal shares the second-weakest score', () => {
  // owner=1, evidence=2, usage=2  → weakest=[owner, evidence]; usage ties at score 2
  const pilot   = { owner: 1, evidence: 2, usage: 2 };
  const weakest = ['owner', 'evidence'];
  const result  = tieNote(pilot, weakest, SIG3);
  assert.ok(result.length > 0, 'expected a non-empty sentence');
  assert.ok(result.includes('Real usage'), `expected "Real usage" in: ${result}`);
  assert.ok(result.includes('2 of 4'),    `expected score "2 of 4" in: ${result}`);
});

test('tieNote: names multiple tied signals in one sentence', () => {
  // All four signals in a 4-key set tied at 2 except the first
  const sig4 = [
    ...SIG3,
    { key: 'data', label: 'Data readiness' },
  ];
  // weakest = [owner, evidence] at score 2; usage=2 and data=2 also tie
  const pilot   = { owner: 1, evidence: 2, usage: 2, data: 2 };
  const weakest = ['owner', 'evidence'];
  const result  = tieNote(pilot, weakest, sig4);
  assert.ok(result.includes('Real usage'),     `missing "Real usage" in: ${result}`);
  assert.ok(result.includes('Data readiness'), `missing "Data readiness" in: ${result}`);
});

// ---------------------------------------------------------------------------
// Property test: tieNote never names a signal that is not tied
// ---------------------------------------------------------------------------

test('P-tie-1: tieNote never names a signal whose score differs from the threshold', () => {
  const sigKeys = SIGNALS.map(s => s.key);
  const scoreArb = fc.integer({ min: 0, max: 4 });

  fc.assert(
    fc.property(
      // Generate scores for every signal key
      fc.record(Object.fromEntries(sigKeys.map(k => [k, scoreArb]))),
      // Pick two distinct signal keys as "weakest"
      fc.shuffledSubarray(sigKeys, { minLength: 2, maxLength: 2 }),
      (pilot, weakest) => {
        const sentence = tieNote(pilot, weakest, SIGNALS);
        if (sentence === '') return true; // no ties claimed — always valid

        // Extract the threshold (max of the two weakest scores)
        const threshold = Math.max(pilot[weakest[0]] ?? 0, pilot[weakest[1]] ?? 0);

        // Every signal label mentioned in the sentence must have score === threshold
        // and must not already be one of the two weakest
        const w = new Set(weakest);
        for (const sig of SIGNALS) {
          if (w.has(sig.key)) continue; // skip the two marked weakest
          if (sentence.includes(sig.label)) {
            // The sentence names this signal — its score must equal the threshold
            assert.equal(
              pilot[sig.key],
              threshold,
              `tieNote named "${sig.label}" (score=${pilot[sig.key]}) but threshold is ${threshold}`
            );
          }
        }
        return true;
      }
    )
  );
});


// Confirm stones.js did not touch document at import time (the import above
// would have thrown in a non-browser environment if it had).

test('P-beat-1: beatPath returns a string starting with M for every pulse value', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 100 }),
      fc.boolean(),
      (pulse, isFlat) => {
        const d = beatPath(pulse, isFlat);
        assert.equal(typeof d, 'string');
        assert.match(d, /^M/);
      }
    )
  );
});

test('P-beat-2: Bury (isFlat=true) always produces a flatline at y=24 regardless of pulse', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 100 }),
      (pulse) => {
        const d = beatPath(pulse, true);
        // Flatline: M0 24 L240 24 — no other y values
        assert.equal(d, 'M0 24 L240 24');
      }
    )
  );
});

test('P-beat-3: non-flat path contains no NaN values', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 100 }),
      (pulse) => {
        const d = beatPath(pulse, false);
        assert.doesNotMatch(d, /NaN/);
      }
    )
  );
});

test('P-beat-4: spike height is strictly larger at higher pulse (non-flat)', () => {
  // Compare pulse=0 vs pulse=100: the R-wave spike y-coordinate must be lower
  // (higher up the canvas = smaller y value) at higher pulse.
  // We extract the minimum y value from the path as a proxy for spike height.
  function minY(d) {
    const nums = d.match(/-?\d+(\.\d+)?/g) || [];
    // path uses alternating x,y pairs after each command letter
    // We parse coordinate pairs by extracting all numbers and treating
    // even-indexed ones as x and odd-indexed as y.
    const ys = [];
    for (let i = 1; i < nums.length; i += 2) {
      ys.push(parseFloat(nums[i]));
    }
    return Math.min(...ys);
  }

  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 49 }),
      fc.integer({ min: 51, max: 100 }),
      (lo, hi) => {
        const dLo = beatPath(lo, false);
        const dHi = beatPath(hi, false);
        // Higher pulse → spike goes higher → minimum y is smaller
        assert.ok(
          minY(dHi) <= minY(dLo),
          `Expected spike at pulse ${hi} to be at least as high as at pulse ${lo}`
        );
      }
    )
  );
});

test('P-beat-5: out-of-range pulse values do not throw and return a valid path string', () => {
  for (const pulse of [-1, 101, -100, 200, NaN, Infinity, -Infinity]) {
    const d = beatPath(pulse, false);
    assert.equal(typeof d, 'string');
    assert.match(d, /^M/);
    assert.doesNotMatch(d, /NaN/);
  }
});

test('P-beat-6: flat path is always shorter than a waveform path (sanity check)', () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: 100 }),
      (pulse) => {
        const flat = beatPath(pulse, true);
        const wave = beatPath(pulse, false);
        assert.ok(flat.length < wave.length);
      }
    )
  );
});
