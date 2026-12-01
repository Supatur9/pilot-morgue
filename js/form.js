// js/form.js — Admit form setup (slider rows + validation)
// deepmoat.ai · Pilot Morgue

import { SIGNALS } from './engine.js';

// Plain meanings for each numeric score
const SCORE_MEANINGS = ['none', 'weak', 'partial', 'good', 'strong'];

/**
 * Set up the admit form with slider rows and validation.
 *
 * @param {object} opts
 * @param {HTMLFormElement}  opts.form        The <form> element
 * @param {HTMLElement}      opts.slidersHost  The container for slider rows
 * @param {HTMLElement}      opts.errorEl      The <p> element for inline errors
 * @param {function}         opts.onAdmit      Called with the pilot plain object on success
 */
export function setupForm({ form, slidersHost, errorEl, onAdmit }) {
  // ---- Build slider rows ----
  for (const sig of SIGNALS) {
    const row = document.createElement('div');
    row.className = 'slider-row';

    const descId = `slider-desc-${sig.key}`;
    const inputId = `slider-${sig.key}`;

    // Label
    const label = document.createElement('label');
    label.setAttribute('for', inputId);
    label.textContent = sig.label;
    row.appendChild(label);

    // Range input
    const input = document.createElement('input');
    input.type = 'range';
    input.id = inputId;
    input.name = sig.key;
    input.min = '0';
    input.max = '4';
    input.step = '1';
    input.value = '2';
    input.setAttribute('aria-describedby', descId);
    row.appendChild(input);

    // Value readout "2 of 4"
    const valSpan = document.createElement('span');
    valSpan.className = 'slider-val';
    valSpan.textContent = '2 of 4';
    row.appendChild(valSpan);

    // Plain meaning
    const descSpan = document.createElement('span');
    descSpan.className = 'slider-desc';
    descSpan.id = descId;
    descSpan.textContent = SCORE_MEANINGS[2]; // initial value = 2 → 'partial'
    row.appendChild(descSpan);

    // Update on input
    input.addEventListener('input', () => {
      const v = Number(input.value);
      valSpan.textContent = `${v} of 4`;
      descSpan.textContent = SCORE_MEANINGS[v] ?? '';
    });

    slidersHost.appendChild(row);
  }

  // ---- Helpers ----
  function showError(msg) {
    errorEl.textContent = msg;
  }

  function clearError() {
    errorEl.textContent = '';
  }

  function refreshSliderTexts() {
    for (const sig of SIGNALS) {
      const input = form.querySelector(`[name="${sig.key}"]`);
      const valSpan = input && input.parentElement
        ? input.parentElement.querySelector('.slider-val')
        : null;
      const descSpan = input && input.parentElement
        ? input.parentElement.querySelector('.slider-desc')
        : null;
      if (input && valSpan && descSpan) {
        const v = Number(input.value);
        valSpan.textContent = `${v} of 4`;
        descSpan.textContent = SCORE_MEANINGS[v] ?? '';
      }
    }
  }

  // ---- Validation helpers ----
  const nameInput   = form.querySelector('[name="name"]');
  const monthsInput = form.querySelector('[name="months"]');

  function clearFieldError(field) {
    if (field) field.removeAttribute('aria-invalid');
  }

  if (nameInput) {
    nameInput.addEventListener('input', () => clearFieldError(nameInput));
  }
  if (monthsInput) {
    monthsInput.addEventListener('input', () => clearFieldError(monthsInput));
  }

  // ---- Submit handler ----
  form.addEventListener('submit', (e) => {
    try {
      e.preventDefault();
      clearError();

      // Validate name
      const rawName = nameInput ? nameInput.value : '';
      const name = rawName.trim();
      if (!name) {
        showError('Give the pilot a name.');
        if (nameInput) {
          nameInput.setAttribute('aria-invalid', 'true');
          nameInput.focus();
        }
        return;
      }
      clearFieldError(nameInput);

      // Validate months
      const rawMonths = monthsInput ? monthsInput.value : '';
      const monthsNum = Number(rawMonths);
      const isWholeNumber = rawMonths.trim() !== '' &&
        isFinite(monthsNum) &&
        Math.floor(monthsNum) === monthsNum;
      if (!isWholeNumber || monthsNum < 0 || monthsNum > 60) {
        showError('Months must be a whole number from 0 to 60.');
        if (monthsInput) {
          monthsInput.setAttribute('aria-invalid', 'true');
          monthsInput.focus();
        }
        return;
      }
      clearFieldError(monthsInput);

      // Collect signal values
      const signalValues = {};
      for (const sig of SIGNALS) {
        const el = form.querySelector(`[name="${sig.key}"]`);
        signalValues[sig.key] = el ? Number(el.value) : 2;
      }

      // Collect risk and spend
      const riskEl  = form.querySelector('[name="risk"]');
      const spendEl = form.querySelector('[name="spend"]');
      const risk  = riskEl  ? riskEl.value  : 'moderate';
      const spend = spendEl ? spendEl.value : 'on';

      // Build the pilot object
      const pilot = {
        name,
        months: monthsNum,
        risk,
        spend,
        owner:    signalValues.owner,
        evidence: signalValues.evidence,
        usage:    signalValues.usage,
        data:     signalValues.data,
        controls: signalValues.controls,
        fit:      signalValues.fit,
      };

      // Call back and reset
      onAdmit(pilot);
      form.reset();
      refreshSliderTexts();
    } catch (_) {
      // Never throws
    }
  });
}
