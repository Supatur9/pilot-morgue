/**
 * brief.test.js — Tests for js/brief.js
 * Uses node:test + fast-check.
 * deepmoat.ai · Pilot Morgue
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { triage, VERDICTS } from '../js/engine.js';
import { getSamples } from '../js/samples.js';
import { sortForBrief } from '../js/brief.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Verdict display order: Unleash first, Bury last (matches VERDICTS array). */
const VERDICT_ORDER = VERDICTS.map(v => v.id);

/** Build a minimal valid StoredPilot from a pilot plain object. */
function makeStored(pilot, overrides = {}) {
  return {
    id: overrides.id ?? 'test-' + Math.random().toString(36).slice(2),
    isSample: overrides.isSample ?? false,
    admittedOn: overrides.admittedOn ?? '2026-10-31',
    pilot,
  };
}

/** Fast-check arbitrary for a valid signal value (0–4). */
const fcSignal = fc.integer({ min: 0, max: 4 });

/** Fast-check arbitrary for a valid pilot object (all fields in range). */
const fcValidPilot = fc.record({
  name:     fc.string({ minLength: 1, maxLength: 80 }),
  months:   fc.integer({ min: 0, max: 60 }),
  risk:     fc.oneof(fc.constant('low'), fc.constant('moderate'), fc.constant('high')),
  spend:    fc.oneof(fc.constant('under'), fc.constant('on'), fc.constant('over')),
  owner:    fcSignal,
  evidence: fcSignal,
  usage:    fcSignal,
  data:     fcSignal,
  controls: fcSignal,
  fit:      fcSignal,
});

/** Fast-check arbitrary for a StoredPilot wrapping a valid pilot. */
const fcStoredPilot = fcValidPilot.map(pilot => makeStored(pilot));

// ---------------------------------------------------------------------------
// sortForBrief: sorts the six samples in verdict order
// ---------------------------------------------------------------------------

test('sortForBrief: six samples come out in verdict order (Unleash → Bury)', () => {
  const samples = getSamples();
  const sorted = sortForBrief(samples);

  assert.strictEqual(sorted.length, 6, 'must keep all six samples');

  // Compute the verdict index for each sorted entry
  const sortedIndices = sorted.map(stored => {
    const r = triage(stored.pilot, { today: stored.admittedOn });
    return VERDICT_ORDER.indexOf(r.verdict);
  });

  for (let i = 1; i < sortedIndices.length; i++) {
    assert.ok(
      sortedIndices[i] >= sortedIndices[i - 1],
      `Position ${i}: verdict index ${sortedIndices[i]} should be >= ${sortedIndices[i - 1]}`
    );
  }
});

test('sortForBrief: six samples each produce a known verdict and appear exactly once', () => {
  const samples = getSamples();
  const sorted = sortForBrief(samples);

  const verdictCounts = {};
  for (const stored of sorted) {
    const r = triage(stored.pilot, { today: stored.admittedOn });
    verdictCounts[r.verdict] = (verdictCounts[r.verdict] ?? 0) + 1;
  }

  for (const v of VERDICTS) {
    assert.strictEqual(verdictCounts[v.id], 1, `Verdict ${v.id} should appear exactly once`);
  }
});

// ---------------------------------------------------------------------------
// sortForBrief: keeps every pilot (no drops)
// ---------------------------------------------------------------------------

test('sortForBrief: returns all entries, never drops any', () => {
  const samples = getSamples();
  const sorted = sortForBrief(samples);
  assert.strictEqual(sorted.length, samples.length);

  // Confirm every original id is present in the output
  const outputIds = new Set(sorted.map(s => s.id));
  for (const s of samples) {
    assert.ok(outputIds.has(s.id), `Missing id: ${s.id}`);
  }
});

// ---------------------------------------------------------------------------
// sortForBrief: does not mutate the input array
// ---------------------------------------------------------------------------

test('sortForBrief: does not mutate the input array', () => {
  const samples = getSamples();
  const originalIds = samples.map(s => s.id);
  const originalFirst = samples[0].id;

  sortForBrief(samples);

  // The input array must still have the same entries in the same order
  assert.strictEqual(samples.length, originalIds.length);
  for (let i = 0; i < originalIds.length; i++) {
    assert.strictEqual(samples[i].id, originalIds[i],
      `Input[${i}] changed from ${originalIds[i]} to ${samples[i].id}`);
  }
  assert.strictEqual(samples[0].id, originalFirst);
});

// ---------------------------------------------------------------------------
// sortForBrief: within same verdict, highest pulse comes first
// ---------------------------------------------------------------------------

test('sortForBrief: within same verdict, pilots are ordered by pulse descending', () => {
  // Create three pilots that all get Séance (evidence=1,usage=1 and no other rule fires)
  const p1 = makeStored({ name: 'A', months: 2, risk: 'low', spend: 'on',
                           owner: 2, evidence: 1, usage: 1, data: 3, controls: 3, fit: 2 });
  const p2 = makeStored({ name: 'B', months: 2, risk: 'low', spend: 'on',
                           owner: 1, evidence: 1, usage: 1, data: 1, controls: 1, fit: 2 });
  const p3 = makeStored({ name: 'C', months: 2, risk: 'low', spend: 'on',
                           owner: 3, evidence: 1, usage: 1, data: 3, controls: 3, fit: 2 });

  // Confirm all three produce Séance
  for (const p of [p1, p2, p3]) {
    const r = triage(p.pilot, { today: p.admittedOn });
    assert.strictEqual(r.verdict, 'Séance',
      `Expected Séance for ${p.pilot.name}, got ${r.verdict}`);
  }

  const sorted = sortForBrief([p1, p2, p3]);
  const pulses = sorted.map(s => triage(s.pilot, { today: s.admittedOn }).pulse);

  for (let i = 1; i < pulses.length; i++) {
    assert.ok(pulses[i] <= pulses[i - 1],
      `Pulse at position ${i} (${pulses[i]}) should be <= position ${i - 1} (${pulses[i - 1]})`);
  }
});

// ---------------------------------------------------------------------------
// sortForBrief: empty list returns empty array
// ---------------------------------------------------------------------------

test('sortForBrief: empty list returns empty array', () => {
  const result = sortForBrief([]);
  assert.ok(Array.isArray(result));
  assert.strictEqual(result.length, 0);
});

// ---------------------------------------------------------------------------
// sortForBrief: non-array input returns empty array (robustness)
// ---------------------------------------------------------------------------

test('sortForBrief: non-array input returns empty array', () => {
  for (const bad of [null, undefined, 42, 'hello', {}]) {
    const result = sortForBrief(bad);
    assert.ok(Array.isArray(result), `Expected array for input ${String(bad)}`);
    assert.strictEqual(result.length, 0);
  }
});

// ---------------------------------------------------------------------------
// Property: sortForBrief never throws for lists of normalized pilots
// ---------------------------------------------------------------------------

test('P-brief-1: sortForBrief never throws for any list of valid StoredPilot records', () => {
  fc.assert(
    fc.property(
      fc.array(fcStoredPilot, { minLength: 0, maxLength: 20 }),
      (pilots) => {
        let threw = false;
        let result;
        try {
          result = sortForBrief(pilots);
        } catch (_) {
          threw = true;
        }
        assert.ok(!threw, 'sortForBrief must not throw');
        assert.ok(Array.isArray(result), 'must return an array');
        assert.strictEqual(result.length, pilots.length, 'must keep every entry');
        return true;
      }
    ),
    { numRuns: 500 }
  );
});

// ---------------------------------------------------------------------------
// Property: sortForBrief output is in non-decreasing verdict order
// ---------------------------------------------------------------------------

test('P-brief-2: sortForBrief output is always in non-decreasing verdict order', () => {
  fc.assert(
    fc.property(
      fc.array(fcStoredPilot, { minLength: 0, maxLength: 20 }),
      (pilots) => {
        const sorted = sortForBrief(pilots);
        const indices = sorted.map(stored => {
          const r = triage(stored.pilot, { today: stored.admittedOn });
          const idx = VERDICT_ORDER.indexOf(r.verdict);
          return idx === -1 ? VERDICT_ORDER.length : idx;
        });
        for (let i = 1; i < indices.length; i++) {
          assert.ok(indices[i] >= indices[i - 1],
            `Verdict order violated at position ${i}`);
        }
        return true;
      }
    ),
    { numRuns: 500 }
  );
});

// ---------------------------------------------------------------------------
// Property: sortForBrief does not mutate the input array (property-based)
// ---------------------------------------------------------------------------

test('P-brief-3: sortForBrief never mutates the input array', () => {
  fc.assert(
    fc.property(
      fc.array(fcStoredPilot, { minLength: 0, maxLength: 15 }),
      (pilots) => {
        const originalIds = pilots.map(p => p.id);
        sortForBrief(pilots);
        assert.strictEqual(pilots.length, originalIds.length, 'length must not change');
        for (let i = 0; i < originalIds.length; i++) {
          assert.strictEqual(pilots[i].id, originalIds[i],
            `Entry at index ${i} moved`);
        }
        return true;
      }
    ),
    { numRuns: 300 }
  );
});
