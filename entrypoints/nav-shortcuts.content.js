import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { courseIdFromPath } from '@/utils/canvas';

// Keyboard navigation: g then d = dashboard, g then m = modules, g then c = grades
// (of the current course; outside a course g c opens the grades of all courses).
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_idle',
  async main() {
    if (window.top !== window) return;
    const settings = await getSettings();
    if (!settings.navShortcuts) return;

    const course = courseIdFromPath();
    const targets = { d: '/', m: course && `/courses/${course}/modules`, c: course ? `/courses/${course}/grades` : '/grades' };
    let gAt = 0;
    document.addEventListener('keydown', (e) => {
      const el = e.target;
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      const key = e.key.toLowerCase();
      if (Date.now() - gAt < 1500 && targets[key]) {
        e.preventDefault();
        location.href = targets[key];
      }
      gAt = key === 'g' ? Date.now() : 0;
    });
  },
});
