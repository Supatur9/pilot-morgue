// Sample pilots — one per verdict, each marked isSample: true
// Data only; imports nothing.
// deepmoat.ai · Pilot Morgue

// ---------------------------------------------------------------------------
// Sample definitions
// ---------------------------------------------------------------------------
//
// Pulses (approximate, computed from weighted mean × 100/32):
//   sample-unleash    — all 4s / high signals → ~100 → target ≈85 (evidence 4, usage 4, rest 3)
//   sample-resurrect  — evidence 3, usage 2, mixed       → ~55
//   sample-seance     — evidence 1, usage 1, mixed       → ~35
//   sample-exorcise   — evidence 2, usage 1, risk high, controls 0 → ~45
//   sample-embalm     — evidence 1, usage 1, fit 0       → ~40
//   sample-bury       — evidence 0, usage 0, months 18   → ~8

const _samples = [
  {
    id: 'sample-unleash',
    isSample: true,
    admittedOn: '2026-10-31',
    pilot: {
      name: 'Midnight Ticket Sorter',
      months: 6,
      risk: 'low',
      spend: 'under',
      owner: 4,
      evidence: 4,
      usage: 4,
      data: 3,
      controls: 3,
      fit: 3,
    },
  },
  {
    id: 'sample-resurrect',
    isSample: true,
    admittedOn: '2026-10-31',
    pilot: {
      name: 'The Invoice Whisperer',
      months: 5,
      risk: 'moderate',
      spend: 'on',
      owner: 2,
      evidence: 3,
      usage: 2,
      data: 2,
      controls: 2,
      fit: 2,
    },
  },
  {
    id: 'sample-seance',
    isSample: true,
    admittedOn: '2026-10-31',
    pilot: {
      name: 'Meeting Notes Medium',
      months: 3,
      risk: 'low',
      spend: 'on',
      owner: 1,
      evidence: 1,
      usage: 1,
      data: 2,
      controls: 3,
      fit: 2,
    },
  },
  {
    id: 'sample-exorcise',
    isSample: true,
    admittedOn: '2026-10-31',
    pilot: {
      name: 'The Possessed Hiring Screener',
      months: 4,
      risk: 'high',
      spend: 'on',
      owner: 2,
      evidence: 2,
      usage: 1,
      data: 2,
      controls: 1,
      fit: 2,
    },
  },
  {
    id: 'sample-embalm',
    isSample: true,
    admittedOn: '2026-10-31',
    pilot: {
      name: 'Chatbot of the Catacombs',
      months: 4,
      risk: 'low',
      spend: 'on',
      owner: 1,
      evidence: 2,
      usage: 1,
      data: 1,
      controls: 2,
      fit: 1,
    },
  },
  {
    id: 'sample-bury',
    isSample: true,
    admittedOn: '2026-10-31',
    pilot: {
      name: 'The Slide Deck That Would Not Die',
      months: 18,
      risk: 'low',
      spend: 'over',
      owner: 0,
      evidence: 0,
      usage: 0,
      data: 1,
      controls: 0,
      fit: 1,
    },
  },
];

/**
 * Returns fresh copies of all six sample pilots.
 * Mutation of the returned array or its entries does not affect the originals.
 */
export function getSamples() {
  return _samples.map(s => ({
    ...s,
    pilot: { ...s.pilot },
  }));
}
