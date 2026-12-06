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
