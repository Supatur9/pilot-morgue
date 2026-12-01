// js/stones.js — tombstone cards and legend
// deepmoat.ai · Pilot Morgue

import { VERDICTS } from './engine.js';

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Simple deterministic hash of a string → integer 0..range-1. */
function hashStr(str, range) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % range;
}

/** Map verdict id to CSS class, stripping accents (Séance → v-seance). */
function verdictClass(id) {
  return 'v-' + id.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// ---------------------------------------------------------------------------
// beatPath — exported for tests, used by both stones and autopsy
// ---------------------------------------------------------------------------

/**
 * Build the SVG path `d` attribute for a heartbeat waveform (or flatline).
 *
 * Three PQRST complexes across a 240×48 viewBox.
 * Spike height scales from ~6 (pulse 0) to ~22 (pulse 100).
 * Flatline: a straight M…L at y 24.
 *
 * @param {number} pulse  0–100
 * @param {boolean} isFlat  true → flatline regardless of pulse
 * @returns {string}
 */
export function beatPath(pulse, isFlat) {
  if (isFlat) {
    return 'M0 24 L240 24';
  }

  // Guard: non-finite pulse (NaN, Infinity, etc.) → clamp to 0
  const safePulse = (typeof pulse === 'number' && isFinite(pulse)) ? pulse : 0;
  const t = Math.max(0, Math.min(100, safePulse)) / 100;
  const spike = 6 + t * 16; // 6 at pulse 0, 22 at pulse 100
  const mid = 24;

  // Each complex fits in an 80px slot: flat lead-in, P bump, QRS spike, T wave
  function complex(x0) {
    // x positions within the 80px slot
    const pX = x0 + 14;
    const qX = x0 + 32;
    const rX = x0 + 40;
    const sX = x0 + 48;
    const tX = x0 + 62;
    const endX = x0 + 80;

    const pH = spike * 0.25;
    const tH = spike * 0.35;

    return (
      ` L${x0} ${mid}` +
      ` Q${pX - 4} ${mid} ${pX} ${mid - pH}` +
      ` Q${pX + 4} ${mid} ${qX} ${mid}` +
      ` L${qX} ${mid + spike * 0.4}` +
      ` L${rX} ${mid - spike}` +
      ` L${sX} ${mid + spike * 0.3}` +
      ` L${sX + 4} ${mid}` +
      ` Q${tX} ${mid} ${tX} ${mid - tH}` +
      ` Q${tX + 6} ${mid} ${endX} ${mid}`
    );
  }

  return `M0 ${mid}` + complex(0) + complex(80) + complex(160);
}

// ---------------------------------------------------------------------------
// createStone
// ---------------------------------------------------------------------------

/**
 * Build one <li class="plot"> containing a <button class="stone ..."> and
 * a <div class="mound">.
 *
 * @param {object} stored   StoredPilot — { id, isSample, admittedOn, pilot }
 * @param {object} result   TriageResult from triage()
 * @param {number} index    Card index for stagger delay
 * @param {function} onOpen Called with (id, buttonElement) on click
 * @returns {HTMLLIElement}
 */
export function createStone(stored, result, index, onOpen) {
  const { id, isSample } = stored;
  const { spooky, plain, pulse, humanReview } = result;
  const name = stored.pilot.name;

  const vClass = verdictClass(result.verdict);

  // Deterministic tilt and top-shape from id hash
  const tiltRaw = hashStr(id, 51) - 25;         // –25..25
  const tilt = (tiltRaw / 10).toFixed(1);        // –2.5..2.5 deg
  const topShape = ['top-round', 'top-point', 'top-shoulder'][hashStr(id + 'top', 3)];

  // Stagger delay capped at 1.2 s
  const delay = Math.min(index * 90, 1200);

  // Build aria-label
  let ariaLabel = `${name}. ${spooky}: ${plain}. Pulse ${pulse} of 100.`;
  if (humanReview) ariaLabel += ' Human review.';
  if (isSample)    ariaLabel += ' Sample pilot.';
  ariaLabel += ' Open the autopsy.';

  // ---- li.plot ----
  const li = document.createElement('li');
  li.className = 'plot';
  li.style.setProperty('--delay', `${delay}ms`);

  // ---- button.stone ----
  const btn = document.createElement('button');
  btn.className = `stone ${vClass} ${topShape}`;
  btn.setAttribute('data-id', id);
  btn.setAttribute('aria-label', ariaLabel);
  btn.setAttribute('type', 'button');
  btn.style.setProperty('--tilt', `${tilt}deg`);

  // Sample badge
  if (isSample) {
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = 'Sample';
    btn.appendChild(badge);
  }

  // Name
  const nameSpan = document.createElement('span');
  nameSpan.className = 'name';
  nameSpan.textContent = name;
  btn.appendChild(nameSpan);

  // Epitaph: spooky + plain
  const epitaph = document.createElement('span');
  epitaph.className = 'epitaph';
  const spookySpan = document.createElement('span');
  spookySpan.className = 'spooky';
  spookySpan.textContent = spooky;
  const plainSpan = document.createElement('span');
  plainSpan.className = 'plain';
  plainSpan.textContent = plain;
  epitaph.appendChild(spookySpan);
  epitaph.appendChild(plainSpan);
  btn.appendChild(epitaph);

  // Heartbeat SVG
  const isFlat = result.verdict === 'Bury';
  const beatSpeed = isFlat ? null : (3.2 - (pulse / 100) * 2.2).toFixed(2); // 3.2s→1.0s

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'beat');
  svg.setAttribute('viewBox', '0 0 240 48');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');

  const pathEl = document.createElementNS(NS, 'path');
  pathEl.setAttribute('class', isFlat ? 'trace flatline' : 'trace');
  pathEl.setAttribute('d', beatPath(pulse, isFlat));
  pathEl.setAttribute('pathLength', '100');
  if (!isFlat && beatSpeed !== null) {
    svg.style.setProperty('--beat-speed', `${beatSpeed}s`);
  }
  svg.appendChild(pathEl);
  btn.appendChild(svg);

  // Pulse label
  const pulseSpan = document.createElement('span');
  pulseSpan.className = 'pulse';
  pulseSpan.textContent = `Pulse ${pulse}`;
  btn.appendChild(pulseSpan);

  // Human review indicator
  if (humanReview) {
    const reviewSpan = document.createElement('span');
    reviewSpan.className = 'review';
    reviewSpan.textContent = 'Human review';
    btn.appendChild(reviewSpan);
  }

  btn.addEventListener('click', () => onOpen(id, btn));

  // ---- mound ----
  const mound = document.createElement('div');
  mound.className = 'mound';

  li.appendChild(btn);
  li.appendChild(mound);

  return li;
}

// ---------------------------------------------------------------------------
// renderLegend
// ---------------------------------------------------------------------------

/**
 * Populate a <ul> with one legend entry per verdict.
 *
 * @param {HTMLUListElement} ul
 * @param {object[]} results  Array of TriageResult objects (one per stone)
 */
export function renderLegend(ul, results) {
  // Count how many stones have each verdict
  const counts = {};
  for (const r of results) {
    counts[r.verdict] = (counts[r.verdict] || 0) + 1;
  }

  // Clear existing entries safely
  while (ul.firstChild) {
    ul.removeChild(ul.firstChild);
  }

  for (const v of VERDICTS) {
    const vClass = verdictClass(v.id);
    const count = counts[v.id] || 0;

    const li = document.createElement('li');
    li.className = vClass;

    const dot = document.createElement('span');
    dot.className = 'legend-dot';
    li.appendChild(dot);

    const spookySpan = document.createElement('span');
    spookySpan.className = 'legend-spooky';
    spookySpan.textContent = v.spooky;
    li.appendChild(spookySpan);

    const plainSpan = document.createElement('span');
    plainSpan.className = 'legend-plain';
    plainSpan.textContent = v.plain;
    li.appendChild(plainSpan);

    const countSpan = document.createElement('span');
    countSpan.className = 'legend-count';
    countSpan.textContent = String(count);
    li.appendChild(countSpan);

    ul.appendChild(li);
  }
}
