#!/usr/bin/env node
/**
 * brand-check.mjs — deepmoat.ai brand / tech policy checker
 *
 * Checks: index.html, README.md, js/*.js, css/*.css (whichever exist).
 * Prints each problem as   file:line: message   to stderr.
 * Exits 1 if any problems found, 0 otherwise.
 */

import { readFileSync, readdirSync, existsSync } from 'fs';
import { join } from 'path';

// ---------------------------------------------------------------------------
// Collect files to check
// ---------------------------------------------------------------------------
const root = process.cwd();

function glob(dir, ext) {
  if (!existsSync(join(root, dir))) return [];
  return readdirSync(join(root, dir))
    .filter(f => f.endsWith(ext))
    .map(f => join(dir, f));
}

const FILES = [
  'index.html',
  'README.md',
  ...glob('js', '.js'),
  ...glob('css', '.css'),
].filter(f => existsSync(join(root, f)));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const problems = [];

function report(file, lineNo, message) {
  problems.push(`${file}:${lineNo}: ${message}`);
}

function checkFile(relPath) {
  const absPath = join(root, relPath);
  const src = readFileSync(absPath, 'utf8');
  const lines = src.split('\n');
  const isReadme = relPath === 'README.md';
  const isStorageJs = relPath === 'js/storage.js';
  const isHtml = relPath === 'index.html';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNo = i + 1;

    // ------------------------------------------------------------------
    // 1. Company name: must be "deepmoat.ai" (all lowercase, with .ai)
    //    Exceptions:
    //      - GitHub / package name contexts  (github.com/deepmoat, "name": "deepmoat")
    //      - The one allowed https://deepmoat.ai link
    //      - SVG namespace URLs
    // ------------------------------------------------------------------

    // Strip allowed contexts before testing for bad casing / missing ".ai"
    // We work on a sanitised copy of the line so we don't double-report.
    let sanitised = line
      // Allow https://deepmoat.ai (the one permitted external link)
      .replace(/https?:\/\/deepmoat\.ai\b/gi, '')
      // Allow GitHub URLs containing deepmoat
      .replace(/github\.com\/deepmoat[^\s"']*/gi, '')
      // Allow package "name" fields: "name": "deepmoat..." or 'deepmoat...'
      .replace(/"name"\s*:\s*"deepmoat[^"]*"/gi, '')
      .replace(/'name'\s*:\s*'deepmoat[^']*'/gi, '');

    // Bad capitalisation: DeepMoat, Deepmoat, DEEPMOAT, Deep Moat, deep moat, etc.
    // Catches any run of letters that case-insensitively spells "deepmoat"
    // but is NOT already the correct "deepmoat" (which still needs .ai check below).
    const badCaps = /(?<![a-z])(?:Deep\s*Moat|DEEPMOAT|Deepmoat|DeepMoat|DEEP\s*MOAT|deep\s+moat)/g;
    let m;
    while ((m = badCaps.exec(sanitised)) !== null) {
      report(relPath, lineNo, `company name must be "deepmoat.ai" — found "${m[0].trim()}"`);
    }

    // "deepmoat" not followed by ".ai" (case-insensitive base, since we already
    // caught bad caps above; here we look for the lowercase form without .ai)
    // Skip README.md plain-text links and GitHub/package name contexts (already stripped).
    const missingDotAi = /\bdeepmoat(?!\.ai\b)(?![-_/])/gi;
    while ((m = missingDotAi.exec(sanitised)) !== null) {
      report(relPath, lineNo, `company name must be "deepmoat.ai" — "deepmoat" found without ".ai"`);
    }

    // ------------------------------------------------------------------
    // 2. Claims words in user-facing text
    // ------------------------------------------------------------------
    const claimsPatterns = [
      { re: /\bROI\b/g,                         label: 'claim word "ROI"' },
      { re: /\breturn on investment\b/gi,        label: 'claim phrase "return on investment"' },
      { re: /\bsavings\b/gi,                     label: 'claim word "savings"' },
      { re: /\bsaves you\b/gi,                   label: 'claim phrase "saves you"' },
      { re: /\bsave money\b/gi,                  label: 'claim phrase "save money"' },
      { re: /\bguaranteed\b/gi,                  label: 'claim word "guaranteed"' },
      { re: /\bproven results\b/gi,              label: 'claim phrase "proven results"' },
      { re: /\bcost reduction\b/gi,              label: 'claim phrase "cost reduction"' },
    ];
    for (const { re, label } of claimsPatterns) {
      if (re.test(line)) {
        report(relPath, lineNo, `${label} — remove marketing claims`);
      }
    }

    // ------------------------------------------------------------------
    // 3. Dangerous DOM sinks
    // ------------------------------------------------------------------
    const domSinks = [
      { re: /\binnerHTML\s*=/g,          label: 'innerHTML assignment — use textContent or safe DOM methods' },
      { re: /\bouterHTML\s*=/g,          label: 'outerHTML assignment — use safe DOM methods' },
      { re: /\binsertAdjacentHTML\s*\(/g, label: 'insertAdjacentHTML — use safe DOM methods' },
      { re: /\bdocument\.write\s*\(/g,   label: 'document.write — forbidden' },
      { re: /\beval\s*\(/g,              label: 'eval( — forbidden' },
    ];
    for (const { re, label } of domSinks) {
      if (re.test(line)) {
        report(relPath, lineNo, label);
      }
    }

    // ------------------------------------------------------------------
    // 4. Outside resources / network calls
    //    Allow:
    //      - SVG namespace: http://www.w3.org/...
    //      - The one permitted deepmoat.ai link (already handled in company-name section,
    //        but we need to allow it here too)
    //      - Plain-text links in README.md (not src= / href= / @import / url( / fetch etc.)
    // ------------------------------------------------------------------

    // Build a sanitised copy for network checks:
    // remove SVG namespace URLs and the one allowed deepmoat.ai link
    let netLine = line
      .replace(/https?:\/\/www\.w3\.org\/[^\s"')>]*/g, '')  // SVG / XML namespaces
      .replace(/https?:\/\/deepmoat\.ai\b[^\s"')>]*/g, ''); // allowed deepmoat.ai link

    // In README.md, plain-text URLs (not inside src=, href=, @import, url(), fetch etc.)
    // are allowed. We strip bare http(s):// tokens that are NOT preceded by one of the
    // forbidden attribute/call patterns.
    if (isReadme) {
      // Remove URLs that are bare (preceded only by whitespace, (, [, <, or start of line)
      netLine = netLine.replace(/(?<=^|[\s(<[])https?:\/\/\S+/g, '');
    }

    // Now check for forbidden patterns in the sanitised line
    const networkPatterns = [
      {
        re: /(?:src|href)\s*=\s*["']?(https?:|\/\/)/gi,
        label: 'external src/href — no outside resources allowed',
      },
      {
        re: /@import\s+(?:url\s*\()?["']?(https?:|\/\/)/gi,
        label: '@import of external resource — no outside resources allowed',
      },
      {
        re: /url\s*\(\s*["']?(https?:|\/\/)/gi,
        label: 'url() pointing to external resource — no outside resources allowed',
      },
      {
        re: /\bfetch\s*\(/g,
        label: 'fetch( — no network calls allowed',
      },
      {
        re: /\bXMLHttpRequest\b/g,
        label: 'XMLHttpRequest — no network calls allowed',
      },
      {
        re: /\bWebSocket\s*\(/g,
        label: 'WebSocket — no network calls allowed',
      },
      {
        re: /\bnavigator\.sendBeacon\s*\(/g,
        label: 'sendBeacon — no network calls allowed',
      },
      {
        re: /\bnew\s+EventSource\s*\(/g,
        label: 'EventSource — no network calls allowed',
      },
    ];
    for (const { re, label } of networkPatterns) {
      if (re.test(netLine)) {
        report(relPath, lineNo, label);
      }
    }

    // ------------------------------------------------------------------
    // 5. localStorage outside js/storage.js
    // ------------------------------------------------------------------
    if (!isStorageJs && /\blocalStorage\b/.test(line)) {
      report(relPath, lineNo, 'localStorage used outside js/storage.js — move to js/storage.js');
    }
  }

  // ------------------------------------------------------------------
  // 6. Footer sentence check (only index.html, only if <footer> present)
  // ------------------------------------------------------------------
  if (isHtml) {
    const FOOTER_SENTENCE =
      'Pilot Morgue is an open-source demo by deepmoat.ai, an AI decision intelligence firm. Built for Kiroween 2026.';

    if (/<footer[\s>]/i.test(src)) {
      if (!src.includes(FOOTER_SENTENCE)) {
        report(
          relPath,
          '(footer)',
          `footer element exists but does not contain the required sentence: "${FOOTER_SENTENCE}"`
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Run checks
// ---------------------------------------------------------------------------
for (const f of FILES) {
  checkFile(f);
}

if (problems.length > 0) {
  for (const p of problems) {
    process.stderr.write(p + '\n');
  }
  process.exit(1);
}

process.exit(0);
