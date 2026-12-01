// js/ui.js — temporary bootstrap (task 7 replaces this)
// Renders the six sample pilots so the page shows content.
// deepmoat.ai · Pilot Morgue

import { triage } from './engine.js';
import { getSamples } from './samples.js';
import { createStone, renderLegend } from './stones.js';
import { openAutopsy } from './autopsy.js';

document.addEventListener('DOMContentLoaded', () => {
  const graveyard = document.getElementById('graveyard');
  const legendUl  = document.getElementById('legend');
  const dialog    = document.getElementById('autopsy');

  if (!graveyard || !dialog) return;

  const samples = getSamples();
  const results = samples.map(s => triage(s.pilot, { today: s.admittedOn }));

  // Render stones
  samples.forEach((stored, i) => {
    const result = results[i];
    const li = createStone(stored, result, i, (id, btn) => {
      const idx = samples.findIndex(s => s.id === id);
      if (idx !== -1) {
        openAutopsy(dialog, samples[idx], results[idx], btn);
      }
    });
    graveyard.appendChild(li);
  });

  // Render legend
  if (legendUl) {
    renderLegend(legendUl, results);
  }

  // Wire up close button
  const closeBtn = dialog.querySelector('[data-close]');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => dialog.close());
  }
});
