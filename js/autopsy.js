// js/autopsy.js — autopsy dialog panel
// deepmoat.ai · Pilot Morgue

import { SIGNALS } from './engine.js';
import { beatPath } from './stones.js';

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Returns a plain sentence naming any signals tied with the two marked weakest,
 * or an empty string when there is no tie.
 *
 * Pure function: no DOM access, exported for testing.
 *
 * @param {Record<string,number>} pilot   - pilot object with signal scores
 * @param {string[]}              weakest - exactly two signal keys
 * @param {Array<{key:string,label:string}>} signals - full signal list
 * @returns {string}
 */
export function tieNote(pilot, weakest, signals) {
  if (!weakest || weakest.length < 2) return '';
  const w = new Set(weakest);
  // The threshold score is the higher of the two weakest scores
  // (ties must match the weakest score, i.e. equal to the lower boundary).
  // Engine picks the two lowest; a tie means another signal shares the same
  // score as the second-weakest (or both weakest share the same score and
  // another does too). We define "tied" as: score equals max(weakest scores)
  // and the signal is not already in weakest.
  const weakScores = weakest.map(k => pilot[k] ?? 0);
  const threshold  = Math.max(...weakScores);
  const tied = signals.filter(s => !w.has(s.key) && (pilot[s.key] ?? 0) === threshold);
  if (tied.length === 0) return '';
  const labels = tied.map(s => s.label);
  const names = labels.length > 1
    ? labels.slice(0, -1).join(', ') + ' and ' + labels[labels.length - 1]
    : labels[0];
  const score = threshold;
  const plural = tied.length === 1 ? 'is' : 'are';
  return `${names} ${plural} also scored ${score} of 4.`;
}

/** Map verdict id to CSS class, stripping accents (Séance → v-seance). */
function verdictClass(id) {
  return 'v-' + id.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Build an SVG beat element for use in the autopsy body. */
function buildBeatSvg(pulse, isFlat, size) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'beat beat-large');
  svg.setAttribute('viewBox', '0 0 240 48');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  if (size) {
    svg.setAttribute('width', String(size));
  }

  const pathEl = document.createElementNS(NS, 'path');
  pathEl.setAttribute('class', isFlat ? 'trace flatline' : 'trace');
  pathEl.setAttribute('d', beatPath(pulse, isFlat));
  pathEl.setAttribute('pathLength', '100');

  if (!isFlat) {
    const beatSpeed = (3.2 - (pulse / 100) * 2.2).toFixed(2);
    svg.style.setProperty('--beat-speed', `${beatSpeed}s`);
  }

  svg.appendChild(pathEl);
  return svg;
}

// ---------------------------------------------------------------------------
// openAutopsy
// ---------------------------------------------------------------------------

/**
 * Populate and open the autopsy dialog.
 *
 * @param {HTMLDialogElement} dialog       The <dialog> element
 * @param {object}            stored       StoredPilot { id, isSample, admittedOn, pilot }
 * @param {object}            result       TriageResult from triage()
 * @param {Element|null}      returnFocusTo Element to return focus to on close
 */
export function openAutopsy(dialog, stored, result, returnFocusTo) {
  const titleEl = dialog.querySelector('#autopsy-title');
  const bodyEl  = dialog.querySelector('#autopsy-body');

  // Safety check — these elements must exist
  if (!titleEl || !bodyEl) return;

  // Set title
  titleEl.textContent = stored.pilot.name;

  // Clear body safely
  while (bodyEl.firstChild) {
    bodyEl.removeChild(bodyEl.firstChild);
  }

  const { verdict, spooky, plain, pulse, reasons, nextStep, humanReview, weakest } = result;
  const { isSample, admittedOn } = stored;
  const pilot = stored.pilot;
  const isFlat = verdict === 'Bury';
  const vClass = verdictClass(verdict);

  // ---- Verdict line ----
  const verdictDiv = document.createElement('div');
  verdictDiv.className = `verdict-line ${vClass}`;

  const vSpooky = document.createElement('span');
  vSpooky.className = 'spooky';
  vSpooky.textContent = spooky;

  const vPlain = document.createElement('span');
  vPlain.className = 'plain';
  vPlain.textContent = plain;

  verdictDiv.appendChild(vSpooky);
  verdictDiv.appendChild(vPlain);
  bodyEl.appendChild(verdictDiv);

  // ---- Pulse line with beat SVG ----
  const pulsePara = document.createElement('p');
  pulsePara.className = 'pulse-line';
  pulsePara.textContent = `Pulse ${pulse} of 100`;
  pulsePara.appendChild(buildBeatSvg(pulse, isFlat, 160));
  bodyEl.appendChild(pulsePara);

  // ---- Human review line ----
  const reviewPara = document.createElement('p');
  reviewPara.className = 'review-line';
  if (humanReview) {
    reviewPara.textContent = 'A person must review this before anyone acts.';
  } else {
    reviewPara.textContent = 'Review is optional, but a person still decides.';
  }
  bodyEl.appendChild(reviewPara);

  // ---- Cause ----
  const causeH3 = document.createElement('h3');
  causeH3.textContent = 'Cause';
  bodyEl.appendChild(causeH3);

  const reasonsUl = document.createElement('ul');
  reasonsUl.className = 'reasons';
  for (const reason of reasons) {
    const li = document.createElement('li');
    li.textContent = reason;
    reasonsUl.appendChild(li);
  }
  bodyEl.appendChild(reasonsUl);

  // ---- Next step ----
  const nextH3 = document.createElement('h3');
  nextH3.textContent = 'Next step';
  bodyEl.appendChild(nextH3);

  const nextPara = document.createElement('p');
  nextPara.className = 'next-step';
  nextPara.textContent = nextStep;
  bodyEl.appendChild(nextPara);

  // ---- Vital signs ----
  const vitalsH3 = document.createElement('h3');
  vitalsH3.textContent = 'Vital signs';
  bodyEl.appendChild(vitalsH3);

  const weakestSet = new Set(weakest || []);

  for (const sig of SIGNALS) {
    const score = pilot[sig.key];
    const isWeak = weakestSet.has(sig.key);

    const row = document.createElement('div');
    row.className = isWeak ? 'meter-row weak' : 'meter-row';

    // Label
    const label = document.createElement('span');
    label.className = 'meter-label';
    label.textContent = isWeak ? `${sig.label} (weakest)` : sig.label;
    row.appendChild(label);

    // Notches (role=meter)
    const ariaLabelText = `${sig.label}: ${score} of 4`;
    const notches = document.createElement('span');
    notches.className = 'notches';
    notches.setAttribute('role', 'meter');
    notches.setAttribute('aria-valuemin', '0');
    notches.setAttribute('aria-valuemax', '4');
    notches.setAttribute('aria-valuenow', String(score));
    notches.setAttribute('aria-label', ariaLabelText);

    for (let i = 0; i < 4; i++) {
      const pip = document.createElement('i');
      if (i < score) pip.className = 'on';
      notches.appendChild(pip);
    }
    row.appendChild(notches);

    // Value
    const val = document.createElement('span');
    val.className = 'meter-value';
    val.textContent = `${score} of 4`;
    row.appendChild(val);

    bodyEl.appendChild(row);
  }

  // Tie note: when signals outside the two weakest share the same score
  const note = tieNote(pilot, weakest, SIGNALS);
  if (note) {
    const tieP = document.createElement('p');
    tieP.className = 'tie-note';
    tieP.textContent = note;
    bodyEl.appendChild(tieP);
  }

  // ---- File ----
  const fileH3 = document.createElement('h3');
  fileH3.textContent = 'File';
  bodyEl.appendChild(fileH3);

  const dl = document.createElement('dl');

  function addDlRow(term, detail) {
    const dt = document.createElement('dt');
    dt.textContent = term;
    const dd = document.createElement('dd');
    dd.textContent = detail;
    dl.appendChild(dt);
    dl.appendChild(dd);
  }

  addDlRow('Months in pilot', String(pilot.months));
  addDlRow('Risk exposure', pilot.risk);
  addDlRow('Spend vs plan', pilot.spend);
  addDlRow('Admitted on', admittedOn || '—');
  bodyEl.appendChild(dl);

  // ---- Sample note ----
  if (isSample) {
    const sampleNote = document.createElement('p');
    sampleNote.className = 'sample-note';
    sampleNote.textContent = 'Sample: a fictional pilot.';
    bodyEl.appendChild(sampleNote);
  }

  // ---- Human note ----
  const humanNote = document.createElement('p');
  humanNote.className = 'human-note';
  humanNote.textContent = 'This verdict is a starting point for a human decision.';
  bodyEl.appendChild(humanNote);

  // Add verdict class to dialog so meters and beat inherit --v
  // Remove any existing verdict class first
  dialog.classList.forEach(cls => {
    if (cls.startsWith('v-')) dialog.classList.remove(cls);
  });
  dialog.classList.add(vClass);

  // ---- Wire up close → return focus ----
  function handleClose() {
    dialog.removeEventListener('close', handleClose);
    if (returnFocusTo && document.contains(returnFocusTo)) {
      returnFocusTo.focus();
    }
  }
  dialog.addEventListener('close', handleClose);

  // Backdrop click closes the dialog
  function handleBackdropClick(e) {
    if (e.target === dialog) {
      dialog.close();
    }
  }
  dialog.addEventListener('click', handleBackdropClick);
  dialog.addEventListener('close', () => {
    dialog.removeEventListener('click', handleBackdropClick);
  }, { once: true });

  dialog.showModal();
}
