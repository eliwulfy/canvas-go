import { t, num, currentLanguage } from '@/utils/i18n';
import css from './style.css?raw';
import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { canvasGet, courseIdFromPath, followTheme } from '@/utils/canvas';
import { gradeStats } from '@/utils/grades';

// Chart + statistics (average, median, highest, trend) above a course's grades page.
// Only on /courses/:id/grades with the standard grades table (#grades_summary).
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_idle',
  async main() {
    const courseId = courseIdFromPath();
    const table = document.getElementById('grades_summary');
    if (!courseId || !table || !/\/courses\/\d+\/grades/.test(location.pathname)) return;
    const settings = await getSettings();
    if (!settings.gradeChart) return;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
    followTheme();
    // Immediately show a box with a loading icon where the chart goes, same height: the page doesn't
    // jump when the data arrives.
    const loading = document.createElement('div');
    loading.id = 'sct-grade-chart-loading';
    loading.setAttribute('role', 'status');
    loading.innerHTML = '<span class="gc-spinner" aria-hidden="true"></span><span></span>';
    loading.lastChild.textContent = t('gc_loading');
    table.before(loading);
    const grades = await fetchGrades(courseId, settings.gradeScale);
    loading.remove();
    if (grades.length) renderChart(table, grades, settings.gradeScale);
  },
});

const fmt = num;

async function fetchGrades(courseId, scale) {
  let assignments;
  try {
    assignments = await canvasGet(`/api/v1/courses/${courseId}/assignments?per_page=100&include[]=submission&include[]=score_statistics&order_by=due_at`);
  } catch (e) { return []; }
  return assignments
    .filter((a) => a.submission && typeof a.submission.score === 'number' && !a.submission.excused && a.points_possible > 0)
    .map((a) => {
      const st = a.score_statistics;
      const toScale = (v) => (v / a.points_possible) * scale;
      return {
        name: a.name,
        url: a.html_url,
        score: a.submission.score,
        max: a.points_possible,
        value: toScale(a.submission.score),
        classAvg: st && typeof st.mean === 'number' ? toScale(st.mean) : null,
        classRaw: st ? st.mean : null,
        classHigh: st ? st.max : null,
        classLow: st ? st.min : null,
        due: new Date(a.due_at || a.submission.graded_at || a.created_at),
      };
    })
    .sort((a, b) => a.due - b.due);
}

function renderChart(table, grades, scale) {
  const s = gradeStats(grades, scale);
  const wrap = document.createElement('div');
  wrap.id = 'sct-grade-chart';
  wrap.innerHTML =
    '<div class="gc-head"><span class="gc-title"></span><span class="gc-legend">' +
      '<b style="color:var(--gc-brand)">▬</b><span data-t="gc_you"></span>' +
      '<b style="color:var(--gc-class)">- -</b><span data-t="gc_class"></span></span>' +
      '<label class="gc-scale"><span></span><select>' + [10, 20, 100].map((v) => `<option value="${v}">/${v}</option>`).join('') + '</select></label></div>' +
    '<div class="gc-stats">' +
      '<div class="gc-stat"><div class="gc-label" data-t="gc_average"></div><div class="gc-value" data-v="avg"></div></div>' +
      '<div class="gc-stat"><div class="gc-label" data-t="gc_median"></div><div class="gc-value" data-v="median"></div></div>' +
      '<div class="gc-stat"><div class="gc-label" data-t="gc_highest"></div><div class="gc-value gc-good" data-v="high"></div></div>' +
      '<div class="gc-stat"><div class="gc-label" data-v="trendLabel"></div><div class="gc-value" data-v="trend"></div></div>' +
    '</div>' +
    '<canvas></canvas><div class="gc-tip"></div>';
  wrap.querySelector('.gc-title').textContent = t('gc_title');
  // Same setting as "Show grades out of" in the menu; reload so "What do I need?" follows too.
  const scaleSelect = wrap.querySelector('.gc-scale select');
  wrap.querySelector('.gc-scale span').textContent = t('opt_gradeScale');
  scaleSelect.value = String(scale);
  scaleSelect.addEventListener('change', async () => {
    await browser.storage.local.set({ gradeScale: Number(scaleSelect.value) });
    location.reload();
  });
  wrap.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
  const setValue = (key, text, suffix) => {
    const el = wrap.querySelector(`[data-v="${key}"]`);
    el.textContent = text;
    if (suffix) { const sm = document.createElement('small'); sm.textContent = suffix; el.appendChild(sm); }
  };
  setValue('avg', fmt(s.avg, 2), '/' + scale);
  setValue('median', fmt(s.median, 2), '/' + scale);
  setValue('high', fmt(s.high));
  const trendEl = wrap.querySelector('[data-v="trend"]');
  const classVals = grades.filter((g) => g.classAvg !== null).map((g) => g.classAvg);
  if (s.trend === null && classVals.length) {
    // No trend yet (one grade): show the class average instead of a dash.
    setValue('trendLabel', t('gc_class'));
    setValue('trend', fmt(classVals.reduce((a, b) => a + b, 0) / classVals.length, 2), '/' + scale);
  } else if (s.trend === null) {
    setValue('trendLabel', t('gc_trend1'));
    trendEl.textContent = '–'; trendEl.classList.add('gc-muted');
  } else {
    setValue('trendLabel', s.n > 1 ? t('gc_trendN', [String(s.n)]) : t('gc_trend1'));
    trendEl.textContent = s.trend > 0.05 ? '▲ +' + fmt(s.trend) : s.trend < -0.05 ? '▼ ' + fmt(s.trend) : '▬ 0';
    trendEl.classList.add(s.trend > 0.05 ? 'gc-good' : s.trend < -0.05 ? 'gc-bad' : 'gc-muted');
  }
  (document.getElementById('sct-grade-needed') || table).before(wrap);   // chart above "What do I need?"

  const canvas = wrap.querySelector('canvas');
  const tip = wrap.querySelector('.gc-tip');
  const PAD = { left: 50, right: 110, top: 40 };
  let H, plotBottom;   // set in draw(): lower chart with straight labels when there are few grades

  function colors() {
    const cs = getComputedStyle(wrap);
    const v = (name) => cs.getPropertyValue(name).trim();
    return { grid: v('--gc-border'), muted: v('--gc-muted'), text: v('--gc-text'), strong: v('--gc-strong'), brand: v('--gc-brand'),
      good: v('--gc-good'), medium: v('--gc-medium'), bad: v('--gc-bad'), cls: v('--gc-class'), surface: v('--gc-tip-bg') };
  }

  function draw() {
    const W = wrap.clientWidth;
    if (!W) return;
    const n = grades.length;
    const avail = W - PAD.left - PAD.right;
    // Few grades: at most 140px apart, starting on the left (not one dot in the middle of an empty chart).
    const step = n > 1 ? Math.min(avail / (n - 1), 140) : 0;
    const flat = n === 1 || step >= 110;   // room for straight labels under each point
    plotBottom = PAD.top + (flat ? 150 : 190);
    H = plotBottom + (flat ? 48 : 150);
    canvas.style.height = H + 'px';
    const dpr = window.devicePixelRatio || 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    const C = colors();
    const font = getComputedStyle(document.body).fontFamily || 'sans-serif';
    const iW = W - PAD.left - PAD.right, iH = plotBottom - PAD.top;

    // Grid + scale (5 lines)
    ctx.strokeStyle = C.grid;
    ctx.fillStyle = C.muted;
    ctx.font = `11px ${font}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let j = 0; j <= 5; j++) {
      const y = PAD.top + iH - (j / 5) * iH;
      ctx.beginPath(); ctx.moveTo(PAD.left, y); ctx.lineTo(W - PAD.right, y); ctx.stroke();
      ctx.fillText(fmt((scale * j) / 5), PAD.left - 10, y);
    }

    grades.forEach((g, i) => {
      g.x = PAD.left + (n === 1 ? 40 : i * step);
      g.y = PAD.top + iH - (g.value / scale) * iH;
      g.classY = g.classAvg !== null ? PAD.top + iH - (g.classAvg / scale) * iH : null;
    });

    const line = (pts, color, width, dash) => {
      if (pts.length < 2) return;
      ctx.beginPath();
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.lineJoin = 'round';
      pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.stroke();
      ctx.setLineDash([]);
    };
    line(grades.filter((g) => g.classY !== null).map((g) => [g.x, g.classY]), C.cls, 1.5, [4, 4]);
    line(grades.map((g) => [g.x, g.y]), C.brand, 2.5, []);

    grades.forEach((g) => {
      const ratio = g.value / scale;
      if (g.classY !== null) {
        ctx.beginPath(); ctx.arc(g.x, g.classY, 3, 0, Math.PI * 2);
        ctx.fillStyle = C.cls; ctx.fill();
        if (flat) {   // few points: the class average gets its number too
          ctx.font = `10px ${font}`; ctx.textAlign = 'left'; ctx.fillStyle = C.muted;
          ctx.fillText(fmt(g.classAvg), g.x + 8, g.classY);
        }
      }
      ctx.beginPath(); ctx.arc(g.x, g.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = ratio >= 0.7 ? C.good : ratio >= 0.5 ? C.medium : C.bad;
      ctx.fill();
      ctx.strokeStyle = C.surface; ctx.lineWidth = 2; ctx.stroke();

      ctx.fillStyle = C.strong;
      ctx.font = `bold 11px ${font}`;
      ctx.textAlign = 'center';
      // Below the point when the class average sits just above it, so the two don't overlap.
      const under = g.classY !== null && g.classY < g.y && g.y - g.classY < 22;
      ctx.fillText(fmt(g.value), g.x, under ? g.y + 16 : g.y - 14);

      const date = g.due.toLocaleDateString(currentLanguage(), { day: '2-digit', month: 'short' });
      ctx.save();
      if (flat) {
        // Straight label, cut to the space between two points.
        ctx.translate(g.x, plotBottom + 18);
        ctx.textAlign = 'center';
        ctx.font = `11px ${font}`;
        const max = (n === 1 ? 200 : step) - 12;
        let name = g.name;
        while (name.length > 3 && ctx.measureText(name).width > max) name = name.slice(0, -2) + '…';
        if (name !== g.name) name = name.replace(/…+$/, '') + '…';
        // Centred under the point, but never past the left edge of the chart.
        const left = (w) => Math.max(-w / 2, 4 - g.x);
        ctx.textAlign = 'left';
        ctx.fillStyle = C.text;
        ctx.fillText(name, left(ctx.measureText(name).width), 0);
        ctx.fillStyle = C.muted;
        ctx.font = `10px ${font}`;
        ctx.fillText(date, left(ctx.measureText(date).width), 14);
      } else {
        ctx.translate(g.x, plotBottom + 18);
        ctx.rotate(Math.PI / 4);
        ctx.textAlign = 'left';
        ctx.fillStyle = C.text;
        ctx.font = `11px ${font}`;
        ctx.fillText(g.name.length > 35 ? g.name.slice(0, 33) + '…' : g.name, 0, 0);
        ctx.fillStyle = C.muted;
        ctx.font = `10px ${font}`;
        ctx.fillText(date, 0, 14);
      }
      ctx.restore();
    });
  }

  function hit(e) {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    for (const g of grades) {
      if (Math.hypot(x - g.x, y - g.y) < 12) return { g, cls: false, x, y };
      if (g.classY !== null && Math.hypot(x - g.x, y - g.classY) < 12) return { g, cls: true, x, y };
      if (y > plotBottom && x > g.x - 12 && x < g.x + 80) return { g, label: true, x, y };
    }
    return null;
  }

  function addLine(el, className, text) {
    const d = document.createElement('div');
    d.className = className;
    d.textContent = text;
    el.appendChild(d);
  }

  canvas.addEventListener('mousemove', (e) => {
    const h = hit(e);
    canvas.style.cursor = h ? 'pointer' : 'default';
    if (!h || h.label) { tip.style.display = 'none'; return; }
    const g = h.g;
    tip.textContent = '';
    addLine(tip, 'gc-tip-title', h.cls ? t('gc_class') : t('gc_you'));
    tip.firstChild.style.color = h.cls ? 'var(--gc-class)' : 'var(--gc-brand)';
    addLine(tip, 'gc-tip-sub', g.name);
    addLine(tip, 'gc-tip-val', fmt(h.cls ? g.classAvg : g.value, 2) + ' / ' + scale);
    addLine(tip, 'gc-tip-sub', t('gc_original', [fmt(h.cls ? g.classRaw : g.score, 2), fmt(g.max, 2)]));
    if (h.cls && g.classHigh !== null) {
      const extra = document.createElement('div');
      extra.className = 'gc-tip-extra';
      addLine(extra, 'gc-good', t('gc_classHigh', [fmt(g.classHigh, 2), fmt(g.max, 2)]));
      addLine(extra, 'gc-bad', t('gc_classLow', [fmt(g.classLow, 2), fmt(g.max, 2)]));
      tip.appendChild(extra);
    }
    tip.style.display = 'block';
    tip.style.left = (h.x > canvas.clientWidth / 2 ? h.x - tip.offsetWidth - 15 : h.x + 15) + 'px';
    tip.style.top = canvas.offsetTop + h.y + 12 + 'px';
  });
  canvas.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
  canvas.addEventListener('click', (e) => { const h = hit(e); if (h && h.g.url) location.assign(h.g.url); });

  draw();
  // Redraw when the width changes (window, sidebar collapse/expand).
  let lastW = wrap.clientWidth;
  new ResizeObserver(() => { if (wrap.clientWidth !== lastW) { lastW = wrap.clientWidth; draw(); } }).observe(wrap);
  // The canvas keeps the colors it was drawn with: redraw after an OS theme switch (followTheme runs first).
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
}
