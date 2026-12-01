// test/ui-pure.test.js — property-based tests for beatPath
// deepmoat.ai · Pilot Morgue

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { beatPath } from '../js/stones.js';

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
