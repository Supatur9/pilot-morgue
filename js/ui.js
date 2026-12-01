// js/ui.js — interface bootstrap, toolbar, yard rendering
// deepmoat.ai · Pilot Morgue

import { triage, SIGNALS } from './engine.js';
import { load, save, setSaveErrorHandler } from './storage.js';
import { getSamples } from './samples.js';
import { createStone, renderLegend } from './stones.js';
import { openAutopsy } from './autopsy.js';
import { setupForm } from './form.js';
import { renderBrief } from './brief.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Return today's local date as YYYY-MM-DD. */
function today() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** True when the user has prefers-reduced-motion. */
function reducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (_) {
    return false;
  }
}

/** Safe crypto.randomUUID fallback. */
function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

// ---------------------------------------------------------------------------
// In-memory state
// ---------------------------------------------------------------------------

let state = []; // Array of StoredPilot

// ---------------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------------

let _toastTimer = null;

function showToast(msg) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  if (_toastTimer !== null) {
    clearTimeout(_toastTimer);
    _toastTimer = null;
  }
  toast.textContent = msg;
  toast.classList.add('show');
  _toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    toast.textContent = '';
    _toastTimer = null;
  }, 4000);
}

// ---------------------------------------------------------------------------
// Dialog helpers
// ---------------------------------------------------------------------------

/**
 * Wire up a dialog's [data-close] buttons and backdrop click.
 * When the dialog closes, return focus to returnFocusTo if provided.
 *
 * @param {HTMLDialogElement} dialog
 * @param {{ returnFocusTo?: Element }} [opts]
 */
function wireDialogClose(dialog, opts = {}) {
  const { returnFocusTo } = opts;

  // [data-close] buttons
  dialog.querySelectorAll('[data-close]').forEach(btn => {
    // Avoid double-binding by checking a data attribute
    if (btn.dataset.closeBound) return;
    btn.dataset.closeBound = '1';
    btn.addEventListener('click', () => {
      dialog.close();
    });
  });

  // Backdrop click
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      dialog.close();
    }
  });

  // Return focus on close
  if (returnFocusTo) {
    function handleClose() {
      dialog.removeEventListener('close', handleClose);
      if (document.contains(returnFocusTo)) {
        returnFocusTo.focus();
      }
    }
    dialog.addEventListener('close', handleClose);
  }
}

// ---------------------------------------------------------------------------
// Render helpers
// ---------------------------------------------------------------------------

function yardStatus(text) {
  const el = document.getElementById('yard-status');
  if (el) el.textContent = text;
}

/** Compute triage results for all current state entries. */
function allResults() {
  return state.map(s => triage(s.pilot, { today: s.admittedOn }));
}

/**
 * Full rebuild of #graveyard.
 * Use on boot and after bulk operations (clear, load-samples).
 */
function render() {
  const yard = document.getElementById('graveyard');
  const emptyNote = document.getElementById('empty-note');
  const legendEl = document.getElementById('legend');
  if (!yard) return;

  // Clear
  while (yard.firstChild) yard.removeChild(yard.firstChild);

  const results = allResults();

  if (state.length === 0) {
    if (emptyNote) emptyNote.removeAttribute('hidden');
    if (legendEl) renderLegend(legendEl, []);
    yardStatus('The yard is empty.');
    return;
  }

  if (emptyNote) emptyNote.setAttribute('hidden', '');

  for (let i = 0; i < state.length; i++) {
    const li = createStone(state[i], results[i], i, openStone);
    yard.appendChild(li);
  }

  if (legendEl) renderLegend(legendEl, results);
  yardStatus(`${state.length} pilot${state.length === 1 ? '' : 's'} in the yard.`);
}

/**
 * Append a single new stone to the yard (after admit or load-samples for one stone).
 * Also refreshes the legend and status.
 */
function appendStone(stored, result, index) {
  const yard = document.getElementById('graveyard');
  const emptyNote = document.getElementById('empty-note');
  const legendEl = document.getElementById('legend');
  if (!yard) return;

  if (emptyNote) emptyNote.setAttribute('hidden', '');

  const li = createStone(stored, result, index, openStone);
  yard.appendChild(li);

  // Scroll into view
  if (reducedMotion()) {
    li.scrollIntoView();
  } else {
    li.scrollIntoView({ behavior: 'smooth' });
  }

  // Focus the stone button
  const btn = li.querySelector('button.stone');
  if (btn) btn.focus();

  if (legendEl) renderLegend(legendEl, allResults());
  yardStatus(`${state.length} pilot${state.length === 1 ? '' : 's'} in the yard.`);
}

// ---------------------------------------------------------------------------
// Open stone → autopsy
// ---------------------------------------------------------------------------

function openStone(id, btnEl) {
  const stored = state.find(s => s.id === id);
  if (!stored) return;
  const result = triage(stored.pilot, { today: stored.admittedOn });
  const dialog = document.getElementById('autopsy');
  if (!dialog) return;
  openAutopsy(dialog, stored, result, btnEl);
}

// ---------------------------------------------------------------------------
// Admit dialog
// ---------------------------------------------------------------------------

function setupAdmitDialog() {
  const dialog   = document.getElementById('admit');
  const form     = document.getElementById('admit-form');
  const sliders  = document.getElementById('sliders');
  const errorEl  = document.getElementById('admit-error');
  const btnAdmit = document.getElementById('btn-admit');

  if (!dialog || !form || !sliders || !errorEl || !btnAdmit) return;

  setupForm({
    form,
    slidersHost: sliders,
    errorEl,
    onAdmit: (pilot) => {
      const stored = {
        id: newId(),
        isSample: false,
        admittedOn: today(),
        pilot,
      };
      state.push(stored);
      save(state);
      dialog.close();

      const result = triage(stored.pilot, { today: stored.admittedOn });
      // Focus the new stone after the dialog's close handler has returned focus
      // to btnAdmit, so we can then move it forward to the new stone.
      const idx = state.length - 1;
      setTimeout(() => {
        appendStone(stored, result, idx);
      }, 0);
    },
  });

  // Wire close buttons
  wireDialogClose(dialog, { returnFocusTo: btnAdmit });

  // Open: focus the name field
  btnAdmit.addEventListener('click', () => {
    // Re-wire with current returnFocusTo each time (button doesn't change but be safe)
    dialog.showModal();
    const nameField = form.querySelector('[name="name"]');
    if (nameField) nameField.focus();
  });
}

// ---------------------------------------------------------------------------
// Load samples
// ---------------------------------------------------------------------------

function setupLoadSamples() {
  const btn = document.getElementById('btn-samples');
  if (!btn) return;

  btn.addEventListener('click', () => {
    const samples = getSamples();
    const existingIds = new Set(state.map(s => s.id));
    const toAdd = samples.filter(s => !existingIds.has(s.id));

    if (toAdd.length === 0) {
      showToast('All six samples are already here.');
      return;
    }

    // Stamp admittedOn so judge-by dates are never in the past
    const todayStr = today();
    toAdd.forEach(s => { s.admittedOn = todayStr; });

    state.push(...toAdd);
    save(state);
    render();
    showToast('Samples are in the yard.');
  });
}

// ---------------------------------------------------------------------------
// Clear dialog
// ---------------------------------------------------------------------------

function setupClearDialog() {
  const dialog     = document.getElementById('confirm-clear');
  const btnClear   = document.getElementById('btn-clear');
  const btnYes     = document.getElementById('confirm-clear-yes');

  if (!dialog || !btnClear || !btnYes) return;

  wireDialogClose(dialog, { returnFocusTo: btnClear });

  btnClear.addEventListener('click', () => {
    if (state.length === 0) {
      showToast('The yard is already empty.');
      return;
    }
    dialog.showModal();
    // Focus the confirm button
    btnYes.focus();
  });

  btnYes.addEventListener('click', () => {
    state = [];
    save([]);
    dialog.close();
    render();
    yardStatus('The yard is clear.');
  });
}

// ---------------------------------------------------------------------------
// Brief dialog
// ---------------------------------------------------------------------------

function setupBriefDialog() {
  const dialog   = document.getElementById('brief');
  const btnBrief = document.getElementById('btn-brief');
  const btnPrint = document.getElementById('btn-print');

  if (!dialog || !btnBrief) return;

  wireDialogClose(dialog, { returnFocusTo: btnBrief });

  btnBrief.addEventListener('click', () => {
    renderBrief(state, today());
    dialog.showModal();
    // Focus the dialog itself so the reader sees the top of the brief first.
    // Tab still reaches Print and Close because they are in the natural tab order.
    dialog.scrollTop = 0;
    dialog.focus();
  });

  if (btnPrint) {
    btnPrint.addEventListener('click', () => {
      renderBrief(state, today());
      window.print();
    });
  }

  // Also render on beforeprint so Ctrl+P works
  window.addEventListener('beforeprint', () => {
    renderBrief(state, today());
  });
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
  // Register save-error handler (non-blocking toast)
  setSaveErrorHandler(() => {
    showToast('Could not save in this browser. Your yard will last until you close this tab.');
  });

  // Load or seed
  const stored = load();
  if (stored === null) {
    // First visit: seed with samples; stamp today so judge-by dates are current
    const todayStr = today();
    state = getSamples().map(s => ({ ...s, admittedOn: todayStr }));
    save(state);
  } else {
    state = stored;
  }

  // Initial render
  render();

  // Wire up all dialogs and toolbar buttons
  setupAdmitDialog();
  setupLoadSamples();
  setupClearDialog();
  setupBriefDialog();

  // Wire [data-close] on the autopsy dialog (openAutopsy handles focus return per-open)
  const autopsyDialog = document.getElementById('autopsy');
  if (autopsyDialog) {
    autopsyDialog.querySelectorAll('[data-close]').forEach(btn => {
      if (btn.dataset.closeBound) return;
      btn.dataset.closeBound = '1';
      btn.addEventListener('click', () => autopsyDialog.close());
    });
    autopsyDialog.addEventListener('click', (e) => {
      if (e.target === autopsyDialog) autopsyDialog.close();
    });
  }
});
