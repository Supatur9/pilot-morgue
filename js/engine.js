// Triage engine — pure module, no DOM access, no clock reads
// deepmoat.ai · Pilot Morgue

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Six signals in fixed triage order with weights. */
export const SIGNALS = [
  { key: "owner",    label: "Named business owner",  weight: 1 },
  { key: "evidence", label: "Evidence of value",      weight: 2 },
  { key: "usage",    label: "Real usage",             weight: 2 },
  { key: "data",     label: "Data readiness",         weight: 1 },
  { key: "controls", label: "Controls in place",      weight: 1 },
  { key: "fit",      label: "Strategic fit",          weight: 1 },
];

/**
 * Verdicts in brief order: Unleash first, Bury last.
 * id matches the spooky name used as the canonical identifier throughout.
 */
export const VERDICTS = [
  { id: "Unleash",   spooky: "Unleash",   plain: "Scale it"          },
  { id: "Resurrect", spooky: "Resurrect", plain: "Improve it"        },
  { id: "Séance",    spooky: "Séance",    plain: "Prove it first"    },
  { id: "Exorcise",  spooky: "Exorcise",  plain: "Govern it first"   },
  { id: "Embalm",    spooky: "Embalm",    plain: "Pause it"          },
  { id: "Bury",      spooky: "Bury",      plain: "Stop it"           },
];

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

const SAFE_DEFAULT = Object.freeze({
  name: "Unnamed pilot",
  months: 0,
  risk: "high",
  spend: "over",
  owner: 0,
  evidence: 0,
  usage: 0,
  data: 0,
  controls: 0,
  fit: 0,
});

/** Safely read a property from an object, returning undefined if the getter throws. */
function safeGet(obj, key) {
  try {
    return obj[key];
  } catch (_) {
    return undefined;
  }
}

/** Clamp n to [lo, hi]. */
function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

/** Parse a signal value: Number → round → clamp [0,4]. NaN → 0. */
function parseSignal(raw) {
  const n = Number(raw);
  if (!isFinite(n)) return 0;
  return clamp(Math.round(n), 0, 4);
}

/** Parse months: Number → round → clamp [0,60]. NaN → 0. */
function parseMonths(raw) {
  const n = Number(raw);
  if (!isFinite(n)) return 0;
  return clamp(Math.round(n), 0, 60);
}

/** Parse a risk string; unknown → "high". */
function parseRisk(raw) {
  if (raw === "low" || raw === "moderate" || raw === "high") return raw;
  return "high";
}

/** Parse a spend string; unknown → "over". */
function parseSpend(raw) {
  if (raw === "under" || raw === "on" || raw === "over") return raw;
  return "over";
}

/** Human-readable label for a signal key, e.g. "evidence" → "Evidence of value". */
function sigLabel(key) {
  const sig = SIGNALS.find(s => s.key === key);
  return sig ? sig.label : key;
}

/** Lowercase version of sigLabel for mid-sentence use. */
function sigLabelLower(key) {
  return sigLabel(key).toLowerCase();
}

// ---------------------------------------------------------------------------
// normalize
// ---------------------------------------------------------------------------

/**
 * Accept any value. Return a valid, in-range Pilot object.
 * Never throws.
 */
export function normalize(input) {
  // Treat null/undefined/non-object primitives as empty objects
  let src;
  try {
    src = (input === null || input === undefined) ? {} : input;
    if (typeof src !== "object" && typeof src !== "function") src = {};
  } catch (_) {
    src = {};
  }

  // Parse each field independently so one bad getter doesn't lose the rest.
  // safeGet already absorbs throwing getters; wrap the parse too.

  let name = "Unnamed pilot";
  try {
    const rawName = safeGet(src, "name");
    if (typeof rawName === "string") {
      const trimmed = rawName.trim().slice(0, 80);
      if (trimmed.length > 0) name = trimmed;
    }
  } catch (_) { /* keep default */ }

  let months = SAFE_DEFAULT.months;
  try { months = parseMonths(safeGet(src, "months")); } catch (_) { /* keep default */ }

  let risk = SAFE_DEFAULT.risk;
  try { risk = parseRisk(safeGet(src, "risk")); } catch (_) { /* keep default */ }

  let spend = SAFE_DEFAULT.spend;
  try { spend = parseSpend(safeGet(src, "spend")); } catch (_) { /* keep default */ }

  let owner = SAFE_DEFAULT.owner;
  try { owner = parseSignal(safeGet(src, "owner")); } catch (_) { /* keep default */ }

  let evidence = SAFE_DEFAULT.evidence;
  try { evidence = parseSignal(safeGet(src, "evidence")); } catch (_) { /* keep default */ }

  let usage = SAFE_DEFAULT.usage;
  try { usage = parseSignal(safeGet(src, "usage")); } catch (_) { /* keep default */ }

  let data = SAFE_DEFAULT.data;
  try { data = parseSignal(safeGet(src, "data")); } catch (_) { /* keep default */ }

  let controls = SAFE_DEFAULT.controls;
  try { controls = parseSignal(safeGet(src, "controls")); } catch (_) { /* keep default */ }

  let fit = SAFE_DEFAULT.fit;
  try { fit = parseSignal(safeGet(src, "fit")); } catch (_) { /* keep default */ }

  return { name, months, risk, spend, owner, evidence, usage, data, controls, fit };
}

// ---------------------------------------------------------------------------
// computePulse
// ---------------------------------------------------------------------------

/**
 * Weighted mean of the six signals scaled to 0–100.
 * pulse = round(100 × (owner + 2·evidence + 2·usage + data + controls + fit) / 32)
 */
export function computePulse(pilot) {
  const { owner, evidence, usage, data, controls, fit } = pilot;
  const weighted = owner + 2 * evidence + 2 * usage + data + controls + fit;
  return clamp(Math.round((100 * weighted) / 32), 0, 100);
}

// ---------------------------------------------------------------------------
// triage
// ---------------------------------------------------------------------------

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Return true only if `s` is a real calendar date and year is at most 9000. */
function isValidDate(s) {
  if (typeof s !== "string" || !ISO_DATE.test(s)) return false;
  try {
    const year = parseInt(s.slice(0, 4), 10);
    if (year > 9000) return false;
    // Round-trip: re-serialising must give back the same string (rejects 2026-02-31 etc.)
    return new Date(s + "T00:00:00Z").toISOString().slice(0, 10) === s;
  } catch (_) {
    return false;
  }
}

/**
 * Triage a pilot.
 *
 * @param {*} input - Any value; passed to normalize().
 * @param {{ today?: string }} [options] - today: ISO date string (YYYY-MM-DD) for Séance date math.
 * @returns {TriageResult}
 */
export function triage(input, options) {
  // Extract today safely from options
  let today;
  try {
    if (options !== null && options !== undefined && typeof options === "object") {
      today = safeGet(options, "today");
    }
  } catch (_) {
    today = undefined;
  }

  const pilot = normalize(input);
  const pulse = computePulse(pilot);

  const { name, months, risk, spend, owner, evidence, usage, data, controls, fit } = pilot;

  // Compute two weakest signals (always present) —
  // sort ascending by score, tie-break by fixed index order
  const signalScores = SIGNALS.map((s, i) => ({ key: s.key, score: pilot[s.key], idx: i }));
  const sorted = [...signalScores].sort((a, b) => a.score - b.score || a.idx - b.idx);
  const weakest = [sorted[0].key, sorted[1].key];

  // -------------------------------------------------------------------------
  // Rule evaluation — first match wins
  // -------------------------------------------------------------------------

  // Rule 1: Bury — Stop it
  if (evidence <= 1 && usage <= 1 && (months >= 9 || fit <= 1)) {
    const reasons = [];
    reasons.push(
      `Evidence of value is ${evidence} of 4 and real usage is ${usage} of 4.`
    );
    if (months >= 9 && fit <= 1) {
      reasons.push(
        `It has been in pilot for ${months} months and strategic fit is ${fit} of 4.`
      );
    } else if (months >= 9) {
      reasons.push(`It has been in pilot for ${months} months.`);
    } else {
      // fit <= 1 fired
      reasons.push(`Strategic fit is ${fit} of 4.`);
    }
    return {
      verdict: "Bury",
      spooky: "Bury",
      plain: "Stop it",
      pulse,
      reasons,
      nextStep: "Have a person confirm this pilot should stop before taking any action.",
      humanReview: true,
      weakest,
      pilot,
    };
  }

  // Rule 2: Exorcise — Govern it first
  if (risk === "high" && controls <= 1) {
    const reasons = [];
    reasons.push(`Risk exposure is high and controls in place is ${controls} of 4.`);
    reasons.push(
      evidence <= 1
        ? `Evidence of value is ${evidence} of 4.`
        : `Real usage is ${usage} of 4 and evidence of value is ${evidence} of 4.`
    );
    return {
      verdict: "Exorcise",
      spooky: "Exorcise",
      plain: "Govern it first",
      pulse,
      reasons,
      nextStep: "Put governance controls in place before this pilot goes further.",
      humanReview: true, // risk is high
      weakest,
      pilot,
    };
  }

  // Rule 3: Embalm — Pause it
  if (fit <= 1 || (spend === "over" && evidence < 2 && usage < 2)) {
    const reasons = [];
    const firedFit = fit <= 1;
    const firedSpend = spend === "over" && evidence < 2 && usage < 2;

    if (firedFit && firedSpend) {
      reasons.push(`Strategic fit is ${fit} of 4.`);
      reasons.push(
        `Spend is over plan while evidence of value is ${evidence} of 4 and real usage is ${usage} of 4.`
      );
    } else if (firedFit) {
      reasons.push(`Strategic fit is ${fit} of 4.`);
      reasons.push(`Evidence of value is ${evidence} of 4 and real usage is ${usage} of 4.`);
    } else {
      // firedSpend
      reasons.push(
        `Spend is over plan while evidence of value is ${evidence} of 4 and real usage is ${usage} of 4.`
      );
      reasons.push(`Strategic fit is ${fit} of 4 and months in pilot is ${months}.`);
    }

    const humanReview = risk === "moderate" || risk === "high";
    return {
      verdict: "Embalm",
      spooky: "Embalm",
      plain: "Pause it",
      pulse,
      reasons,
      nextStep: "Pause the pilot and revisit it when strategic fit or value evidence improves.",
      humanReview,
      weakest,
      pilot,
    };
  }

  // Rule 4: Unleash — Scale it
  if (evidence >= 3 && usage >= 3 && controls >= 2 && owner >= 2 && data >= 2) {
    const reasons = [];
    reasons.push(
      `Evidence of value is ${evidence} of 4 and real usage is ${usage} of 4.`
    );
    reasons.push(
      `Controls in place is ${controls} of 4, named business owner is ${owner} of 4, and data readiness is ${data} of 4.`
    );
    const humanReview = true; // verdict is Unleash
    return {
      verdict: "Unleash",
      spooky: "Unleash",
      plain: "Scale it",
      pulse,
      reasons,
      nextStep: "Have a person review the evidence, then plan a step-by-step rollout with the business owner.",
      humanReview,
      weakest,
      pilot,
    };
  }

  // Rule 5: Resurrect — Improve it
  if (evidence >= 2 || usage >= 2) {
    // Name the two weakest signals in the reason
    const w0label = sigLabel(weakest[0]);
    const w1label = sigLabel(weakest[1]);
    const w0score = pilot[weakest[0]];
    const w1score = pilot[weakest[1]];

    const reasons = [];
    if (evidence >= 2 && usage >= 2) {
      reasons.push(
        `Evidence of value is ${evidence} of 4 and real usage is ${usage} of 4.`
      );
    } else if (evidence >= 2) {
      reasons.push(
        `Evidence of value is ${evidence} of 4, but real usage is only ${usage} of 4.`
      );
    } else {
      reasons.push(
        `Real usage is ${usage} of 4, but evidence of value is only ${evidence} of 4.`
      );
    }
    reasons.push(
      `The two weakest signals are ${w0label.toLowerCase()} (${w0score} of 4) and ${w1label.toLowerCase()} (${w1score} of 4).`
    );

    const humanReview = risk === "moderate" || risk === "high";
    return {
      verdict: "Resurrect",
      spooky: "Resurrect",
      plain: "Improve it",
      pulse,
      reasons,
      nextStep: `Strengthen ${sigLabelLower(weakest[0])} (${w0score} of 4) and ${sigLabelLower(weakest[1])} (${w1score} of 4) first, then review the pilot again.`,
      humanReview,
      weakest,
      pilot,
    };
  }

  // Rule 6: Séance — Prove it first (catch-all)
  {
    // Determine judge-by date using round-trip validation
    let judgeByStr;
    const isFallback = !isValidDate(today);
    if (!isFallback) {
      const judgeBy = new Date(today + "T00:00:00Z");
      judgeBy.setUTCDate(judgeBy.getUTCDate() + 30);
      judgeByStr = judgeBy.toISOString().slice(0, 10);
    } else {
      judgeByStr = null; // signals fallback text below
    }

    // Identify the weaker of evidence or usage for the measurable test
    const weakerKey = evidence <= usage ? "evidence" : "usage";
    const weakerScore = pilot[weakerKey];
    const weakerLabel = sigLabel(weakerKey).toLowerCase();

    const reasons = [];
    reasons.push(
      `Evidence of value is ${evidence} of 4 and real usage is ${usage} of 4.`
    );
    reasons.push(
      `Named business owner is ${owner} of 4 and data readiness is ${data} of 4.`
    );

    const judgeClause = judgeByStr
      ? `and judge it by ${judgeByStr}.`
      : `and judge it 30 days from admission.`;

    const nextStep =
      `Pick one number that would show ${weakerLabel} (now ${weakerScore} of 4), ` +
      `agree the target before you start, ${judgeClause}`;

    const humanReview = risk === "moderate" || risk === "high";
    return {
      verdict: "Séance",
      spooky: "Séance",
      plain: "Prove it first",
      pulse,
      reasons,
      nextStep,
      humanReview,
      weakest,
      pilot,
    };
  }
}
