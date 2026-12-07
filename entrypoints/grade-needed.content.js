import { t, num } from '@/utils/i18n';
import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { canvasGet, courseIdFromPath } from '@/utils/canvas';
import { neededAverage } from '@/utils/grades';

// "What do I need?" on a course's grades page: the average needed on the ungraded assignments
// to reach a chosen total. Sits below the grade chart (which inserts itself before this box).
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_idle',
  async main() {
    const courseId = courseIdFromPath();
    const table = document.getElementById('grades_summary');
    if (!courseId || !table || !/\/courses\/\d+\/grades/.test(location.pathname)) return;
    const settings = await getSettings();
    if (!settings.gradeNeeded) return;

    let course, groups;
    try {
      [course, groups] = await Promise.all([
        canvasGet(`/api/v1/courses/${courseId}`),
        canvasGet(`/api/v1/courses/${courseId}/assignment_groups?include[]=assignments&include[]=submission&per_page=100`),
      ]);
    } catch (e) { return; }
    const scale = settings.gradeScale;
    const fmt = (v) => num(v * scale) + '/' + scale;

    const box = document.createElement('div');
    box.id = 'sct-grade-needed';
    box.innerHTML = '<h2></h2><label><span></span> <input type="number" min="0" step="0.5"> <span class="gn-scale"></span></label><p class="gn-result" role="status"></p><p class="gn-note"></p>';
    box.querySelector('h2').textContent = t('gn_title');
    box.querySelector('label span').textContent = t('gn_target');
    box.querySelector('.gn-note').textContent = t('gn_note');
    const input = box.querySelector('input');
    input.max = scale;
    box.querySelector('.gn-scale').textContent = '/ ' + scale;   // "5" alone does not say: 5 out of what
    input.value = scale / 2;
    const result = box.querySelector('.gn-result');
    const update = () => {
      if (Number(input.value) > scale) input.value = scale;   // a target above the maximum is never reachable
      const r = neededAverage(groups, course.apply_assignment_group_weights, Number(input.value) / scale);
      result.textContent = !r ? t('gn_none')
        : r.need <= 0 ? t('gn_safe', [r.left])
        : r.need > 1 ? t('gn_impossible', [r.left, fmt(r.need)])
        : t('gn_need', [r.left, fmt(r.need)]);
    };
    input.addEventListener('input', update);
    update();

    const style = document.createElement('style');
    style.textContent = `
      #sct-grade-needed { margin: 0 0 20px; padding: 14px 16px; border: 1px solid color-mix(in srgb, currentColor 20%, transparent); border-radius: 8px; }
      #sct-grade-needed h2 { margin: 0 0 8px; font-size: 1.1rem; }
      #sct-grade-needed input { width: 5em; margin: 0 4px; }
      #sct-grade-needed .gn-result { margin: 8px 0 4px; font-weight: 600; }
      #sct-grade-needed .gn-note { margin: 0; font-size: 12px; opacity: .75; }
    `;
    document.head.appendChild(style);
    table.before(box);
  },
});
