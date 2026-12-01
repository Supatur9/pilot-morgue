// js/brief.js — one-page brief rendering
// deepmoat.ai · Pilot Morgue

import { triage, VERDICTS } from './engine.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Verdict order for the brief: best first, worst last. */
const VERDICT_ORDER = VERDICTS.map(v => v.id);
// VERDICTS is: Unleash, Resurrect, Séance, Exorcise, Embalm, Bury

/** Exact footer sentence required by brand rules. */
const FOOTER_TEXT =
  'Pilot Morgue is an open-source demo by deepmoat.ai, an AI decision intelligence firm. Built for Kiroween 2026.';

/** Disclaimer sentence. */
const DISCLAIMER_TEXT = 'Verdicts are starting points for a human decision.';

// ---------------------------------------------------------------------------
// sortForBrief
// ---------------------------------------------------------------------------

/**
 * Sort a list of StoredPilot records for the brief:
 * - Primary key: verdict order (Unleash first, Bury last)
 * - Secondary key: pulse descending (highest first within same verdict)
 *
 * Does not mutate the input array. Returns a new array; entries are not cloned.
 *
 * @param {Array} list - Array of StoredPilot records
 * @returns {Array} Sorted copy
 */
export function sortForBrief(list) {
  if (!Array.isArray(list)) return [];

  return list.slice().sort((a, b) => {
    // Compute triage results for both entries
    const ra = triage(a.pilot, { today: a.admittedOn });
    const rb = triage(b.pilot, { today: b.admittedOn });

    const ia = VERDICT_ORDER.indexOf(ra.verdict);
    const ib = VERDICT_ORDER.indexOf(rb.verdict);

    // Unknown verdicts sort to the end
    const oa = ia === -1 ? VERDICT_ORDER.length : ia;
    const ob = ib === -1 ? VERDICT_ORDER.length : ib;

    if (oa !== ob) return oa - ob;
    // Same verdict: higher pulse first
    return rb.pulse - ra.pulse;
  });
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Build a complete brief DOM tree as a DocumentFragment.
 * Uses only createElement and textContent.
 *
 * @param {Array}  list    - Array of StoredPilot records
 * @param {string} dateISO - Display date string (YYYY-MM-DD)
 * @param {boolean} includeFoot - Include the footer paragraph
 * @returns {DocumentFragment}
 */
function buildBriefFragment(list, dateISO, includeFoot) {
  const frag = document.createDocumentFragment();

  // --- summary line ---
  const isArray = Array.isArray(list);
  const pilots = isArray ? list : [];
  const n = pilots.length;
  const needsReview = pilots.filter(stored => {
    const r = triage(stored.pilot, { today: stored.admittedOn });
    return r.humanReview;
  }).length;

  const pDate = document.createElement('p');
  pDate.className = 'brief-date';
  pDate.textContent =
    'As of ' + dateISO + '. ' + n + ' pilot' + (n === 1 ? '' : 's') +
    ', ' + needsReview + ' need' + (needsReview === 1 ? 's' : '') + ' human review.';
  frag.appendChild(pDate);

  if (n === 0) {
    // Empty yard
    const pEmpty = document.createElement('p');
    pEmpty.textContent = 'The yard is empty.';
    frag.appendChild(pEmpty);
  } else {
    // --- wrapper for horizontal scroll on phones ---
    const wrapper = document.createElement('div');
    wrapper.className = 'brief-table-wrapper';

    // --- table ---
    const table = document.createElement('table');
    table.className = 'brief-table';

    // caption
    const caption = document.createElement('caption');
    caption.textContent = 'Pilot Morgue one-page brief';
    table.appendChild(caption);

    // colgroup — give the next-step column a wider width hint
    const colgroup = document.createElement('colgroup');
    const colNames = ['brief-col-pilot', 'brief-col-verdict', 'brief-col-pulse',
                      'brief-col-review', 'brief-col-nextstep'];
    for (const cls of colNames) {
      const col = document.createElement('col');
      col.className = cls;
      colgroup.appendChild(col);
    }
    table.appendChild(colgroup);

    // thead
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    for (const label of ['Pilot', 'Verdict', 'Pulse', 'Human review', 'Next step']) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = label;
      headerRow.appendChild(th);
    }
    thead.appendChild(headerRow);
    table.appendChild(thead);

    // tbody
    const tbody = document.createElement('tbody');
    const sorted = sortForBrief(pilots);

    for (const stored of sorted) {
      const r = triage(stored.pilot, { today: stored.admittedOn });
      const row = document.createElement('tr');

      // Pilot (th scope=row)
      const thPilot = document.createElement('th');
      thPilot.scope = 'row';
      thPilot.textContent = stored.isSample
        ? stored.pilot.name + ' (Sample)'
        : stored.pilot.name;
      row.appendChild(thPilot);

      // Verdict — spooky: plain in a colored span
      const tdVerdict = document.createElement('td');
      const verdictSpan = document.createElement('span');
      verdictSpan.className = 'verdict verdict-' + r.verdict.toLowerCase()
        .replace('é', 'e'); // "séance" → "seance" for CSS class
      verdictSpan.textContent = r.spooky + ': ' + r.plain;
      tdVerdict.appendChild(verdictSpan);
      row.appendChild(tdVerdict);

      // Pulse
      const tdPulse = document.createElement('td');
      tdPulse.textContent = String(r.pulse);
      row.appendChild(tdPulse);

      // Human review
      const tdReview = document.createElement('td');
      tdReview.textContent = r.humanReview ? 'Yes' : 'No';
      row.appendChild(tdReview);

      // Next step
      const tdNext = document.createElement('td');
      tdNext.textContent = r.nextStep;
      row.appendChild(tdNext);

      tbody.appendChild(row);
    }
    table.appendChild(tbody);

    wrapper.appendChild(table);
    frag.appendChild(wrapper);
  }

  // --- disclaimer ---
  const pNote = document.createElement('p');
  pNote.className = 'brief-note';
  pNote.textContent = DISCLAIMER_TEXT;
  frag.appendChild(pNote);

  // --- footer (print-brief only) ---
  if (includeFoot) {
    const pFoot = document.createElement('p');
    pFoot.className = 'brief-foot';
    pFoot.textContent = FOOTER_TEXT;
    frag.appendChild(pFoot);
  }

  return frag;
}

// ---------------------------------------------------------------------------
// renderBrief
// ---------------------------------------------------------------------------

/**
 * Fill #brief-body and #print-brief with the one-page brief.
 * Safe to call when either element is absent.
 *
 * #brief-body — screen view inside the dialog; no footer paragraph.
 * #print-brief — printed version; includes footer paragraph.
 *
 * @param {Array}  list    - Array of StoredPilot records
 * @param {string} dateISO - Current date as YYYY-MM-DD
 */
export function renderBrief(list, dateISO) {
  const briefBody   = document.getElementById('brief-body');
  const printBrief  = document.getElementById('print-brief');

  if (briefBody) {
    briefBody.textContent = '';
    briefBody.appendChild(buildBriefFragment(list, dateISO, false));
  }

  if (printBrief) {
    printBrief.textContent = '';
    printBrief.appendChild(buildBriefFragment(list, dateISO, true));
  }
}
