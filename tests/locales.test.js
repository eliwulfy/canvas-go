import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = (lang) => JSON.parse(readFileSync(new URL(`../public/_locales/${lang}/messages.json`, import.meta.url), 'utf8'));
const en = load('en'), nl = load('nl');
const placeholders = (s) => (s.match(/\$\d/g) || []).sort().join();

test('every English string has a Dutch translation and vice versa', () => {
  assert.deepEqual(Object.keys(nl).filter((k) => !en[k]), [], 'keys only in nl');
  assert.deepEqual(Object.keys(en).filter((k) => !nl[k]), [], 'keys missing in nl');
});

test('translations use the same $1, $2 ... placeholders as English', () => {
  const wrong = Object.keys(en).filter((k) => nl[k] && placeholders(en[k].message) !== placeholders(nl[k].message));
  assert.deepEqual(wrong, []);
});
