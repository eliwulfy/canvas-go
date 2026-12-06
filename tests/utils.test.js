import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uniqueName } from '../utils/files.js';
import { gradeStats, neededAverage } from '../utils/grades.js';
import { lum, toHsl, hsl } from '../utils/color.js';

test('uniqueName numbers duplicates and never collides with an existing "(2)" name', () => {
  const used = new Set();
  const names = ['x.pdf', 'x.pdf', 'x (2).pdf', 'X.PDF', 'notes', 'notes', '.gitignore', '.gitignore']
    .map((n) => uniqueName(n, used));
  assert.deepEqual(names, ['x.pdf', 'x (2).pdf', 'x (2) (2).pdf', 'X (3).PDF', 'notes', 'notes (2)', '.gitignore', '.gitignore (2)']);
  assert.equal(new Set(names.map((n) => n.toLowerCase())).size, names.length);
});

test('gradeStats: average, median, highest and trend', () => {
  const g = (...values) => values.map((value) => ({ value }));
  const s = gradeStats(g(10, 12, 14, 16, 18, 20), 20);
  assert.equal(s.avg, 15);
  assert.equal(s.median, 15);
  assert.equal(s.high, 20);
  assert.equal(s.n, 2);
  assert.equal(s.trend, 19 - 15);   // last two vs the two before
  assert.equal(gradeStats(g(7), 20).trend, null);
  assert.equal(gradeStats(g(4, 10, 6), 10).median, 6);
});

test('colour helpers', () => {
  assert.equal(lum([255, 255, 255]), 1);
  assert.equal(lum([0, 0, 0]), 0);
  assert.deepEqual(toHsl([255, 0, 0]), [0, 1, 0.5]);
  assert.deepEqual(toHsl([128, 128, 128]), [0, 0, 128 / 255]);
  const [h, s, l] = toHsl([0, 0, 255]);
  assert.equal(hsl(h, s, l), 'hsla(240, 100%, 50%, 1)');
});

test('neededAverage: points, weights, excused/omitted items and nothing left', () => {
  const a = (points_possible, score, extra = {}) => ({ points_possible, submission: score === undefined ? undefined : { score, ...extra.sub }, ...extra.a });
  const unweighted = [{ assignments: [a(10, 5), a(10, null), a(10, 10, { sub: { excused: true } }), a(5, null, { a: { omit_from_final_grade: true } })] }];
  assert.deepEqual(neededAverage(unweighted, false, 0.5), { need: 0.5, left: 1, current: 0.25 });
  const weighted = [{ group_weight: 40, assignments: [a(10, 8)] }, { group_weight: 60, assignments: [a(20)] }, { group_weight: 0, assignments: [] }];
  const r = neededAverage(weighted, true, 0.7);
  assert.ok(Math.abs(r.need - 38 / 60) < 1e-9);
  assert.equal(r.left, 1);
  assert.equal(neededAverage([{ assignments: [a(10, 7)] }], false, 0.5), null);
});
