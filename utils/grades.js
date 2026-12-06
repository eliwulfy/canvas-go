// Statistics for the grade chart. `grades` is sorted by date; each has `value` on the 0..scale scale.
export function gradeStats(grades, scale) {
  const values = grades.map((g) => g.value);
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const avg = values.reduce((s, v) => s + v, 0) / values.length;
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  // Trend: average of the last third compared to the third before it.
  let trend = null, n = 0;
  if (grades.length >= 2) {
    n = Math.max(1, Math.floor(grades.length / 3));
    const last = values.slice(-n), prev = values.slice(-2 * n, -n);
    trend = last.reduce((s, v) => s + v, 0) / n - prev.reduce((s, v) => s + v, 0) / prev.length;
  }
  return { avg, median, high: Math.max(...values), trend, n, scale };
}

// "What do I need?": the average (0..1) needed on every ungraded assignment to end the course at
// `target` (0..1), from Canvas assignment groups (with assignments + submission). Weighted courses
// use the group weights; groups without points are left out, as Canvas does.
// Returns null when nothing is left to grade, else { need, left, current }.
// shortcut: ignores drop rules (lowest/highest), add them if a course uses them.
export function neededAverage(groups, weighted, target) {
  let fixed = 0, open = 0, weights = 0, left = 0;
  for (const g of groups) {
    let earned = 0, graded = 0, ungraded = 0;
    for (const a of g.assignments || []) {
      const s = a.submission || {};
      if (a.omit_from_final_grade || !(a.points_possible > 0) || s.excused) continue;
      if (typeof s.score === 'number') { earned += s.score; graded += a.points_possible; }
      else { ungraded += a.points_possible; left++; }
    }
    const total = graded + ungraded;
    const w = weighted ? g.group_weight || 0 : total;
    if (!total || !w) continue;
    fixed += (w * earned) / total;
    open += (w * ungraded) / total;
    weights += w;
  }
  if (!weights || !open) return null;
  return { need: (target * weights - fixed) / open, left, current: fixed / weights };
}
