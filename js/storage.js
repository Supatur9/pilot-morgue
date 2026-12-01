// localStorage persistence — no DOM access
// deepmoat.ai · Pilot Morgue

import { normalize } from './engine.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const STORAGE_KEY = 'pilotmorgue_v1';

// ---------------------------------------------------------------------------
// Internal state
// ---------------------------------------------------------------------------

let _saveErrorHandler = null;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidISODate(s) {
  if (typeof s !== 'string' || !ISO_DATE_RE.test(s)) return false;
  try {
    const year = parseInt(s.slice(0, 4), 10);
    if (year > 9000) return false;
    return new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
  } catch (_) {
    return false;
  }
}

/** Return true if entry has a non-empty string id and is a plain object. */
function isValidEntry(entry) {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return false;
  let id;
  try { id = entry.id; } catch (_) { return false; }
  return typeof id === 'string' && id.trim().length > 0;
}

/** Rebuild one stored entry into the canonical shape. */
function rebuildEntry(entry) {
  let id, isSample, admittedOn, pilotRaw;
  try { id = entry.id; } catch (_) { id = ''; }
  try { isSample = Boolean(entry.isSample); } catch (_) { isSample = false; }
  try { admittedOn = isValidISODate(entry.admittedOn) ? entry.admittedOn : ''; } catch (_) { admittedOn = ''; }
  try { pilotRaw = entry.pilot; } catch (_) { pilotRaw = undefined; }
  return {
    id: String(id),
    isSample,
    admittedOn,
    pilot: normalize(pilotRaw),
  };
}

/** Safely access globalThis.localStorage, returning null if unavailable. */
function getStorage() {
  try {
    // Access the property first — it may throw in some environments
    const ls = globalThis.localStorage;
    if (ls == null) return null;
    return ls;
  } catch (_) {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Register a callback invoked when save() fails.
 * @param {Function} fn
 */
export function setSaveErrorHandler(fn) {
  _saveErrorHandler = typeof fn === 'function' ? fn : null;
}

/**
 * Load pilots from localStorage.
 * - Returns null when the key is absent (first visit).
 * - Returns [] when the value is unreadable or not an array.
 * - Drops entries that are not objects with a non-empty string id.
 * - Rebuilds valid entries through normalize().
 */
export function load() {
  const ls = getStorage();
  if (ls === null) return null;

  let raw;
  try {
    raw = ls.getItem(STORAGE_KEY);
  } catch (_) {
    return [];
  }

  if (raw === null || raw === undefined) return null;

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (_) {
    return [];
  }

  if (!Array.isArray(parsed)) return [];

  const result = [];
  for (const entry of parsed) {
    try {
      if (!isValidEntry(entry)) continue;
      result.push(rebuildEntry(entry));
    } catch (_) {
      // Drop malformed entry silently
    }
  }
  return result;
}

/**
 * Save pilots array to localStorage.
 * @param {Array} pilots
 * @returns {boolean} true on success, false on failure (and fires registered handler).
 */
export function save(pilots) {
  const ls = getStorage();
  if (ls === null) {
    try { if (_saveErrorHandler) _saveErrorHandler(new Error('localStorage unavailable')); } catch (_) {}
    return false;
  }

  try {
    ls.setItem(STORAGE_KEY, JSON.stringify(pilots));
    return true;
  } catch (err) {
    try { if (_saveErrorHandler) _saveErrorHandler(err); } catch (_) {}
    return false;
  }
}
