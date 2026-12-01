// test/static.test.js — Task 9 static checks
// deepmoat.ai · Pilot Morgue

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, extname } from 'node:path';

// Collect all source files under the repo root
const ROOT = new URL('..', import.meta.url).pathname.replace(/\/$/, '');

function collectFiles(dir, exts) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
      results.push(...collectFiles(join(dir, entry.name), exts));
    } else if (entry.isFile() && exts.includes(extname(entry.name))) {
      results.push(join(dir, entry.name));
    }
  }
  return results;
}

const HTML_FILES = collectFiles(ROOT, ['.html']);
const CSS_FILES  = collectFiles(ROOT, ['.css']);
const JS_FILES   = collectFiles(ROOT, ['.js']).filter(f => !f.includes('/node_modules/'));

const ALL_SOURCE = [...HTML_FILES, ...CSS_FILES, ...JS_FILES];

// Allowed external https URLs: SVG namespace and deepmoat.ai
const ALLOWED_URL_PATTERN = /^https?:\/\//;
const ALLOWED_URLS = [
  'http://www.w3.org/2000/svg',
  'https://deepmoat.ai',
];

test('No disallowed external URLs in source files', () => {
  const urlRe = /https?:\/\/[^\s"'\)>]+/g;
  const violations = [];

  for (const file of ALL_SOURCE) {
    const src = readFileSync(file, 'utf8');
    let m;
    urlRe.lastIndex = 0;
    while ((m = urlRe.exec(src)) !== null) {
      const url = m[0].replace(/[,;>)\'"\.]+$/, ''); // strip trailing punctuation
      const allowed = ALLOWED_URLS.some(a => url.startsWith(a));
      if (!allowed) {
        violations.push(`${file}: ${url}`);
      }
    }
  }

  assert.deepEqual(violations, [], `Disallowed URLs found:\n${violations.join('\n')}`);
});

test('No innerHTML assignments in JS files', () => {
  const inHTMLRe = /\.innerHTML\s*=/;
  const violations = [];

  for (const file of JS_FILES) {
    const src = readFileSync(file, 'utf8');
    if (inHTMLRe.test(src)) {
      violations.push(file);
    }
  }

  assert.deepEqual(violations, [], `innerHTML assignments found in:\n${violations.join('\n')}`);
});

test('index.html contains exact footer sentence', () => {
  const indexHtml = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const expected = 'Pilot Morgue is an open-source demo by deepmoat.ai, an AI decision intelligence firm. Built for Kiroween 2026.';
  assert.ok(
    indexHtml.includes(expected),
    `index.html does not contain the exact footer sentence: "${expected}"`
  );
});
