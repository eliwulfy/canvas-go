import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { num } from '@/utils/i18n';
import { canvasGet, whenElement, onMutations } from '@/utils/canvas';

// Current grade (%) as a badge at the top left of each course card on the dashboard.
// One API call for all courses; "--%" if there is no grade (yet) or the teacher hides it.
// Starts at document_start: the API call is already running while the page loads.
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_start',
  async main() {
    if (window.top !== window || location.pathname !== '/') return;
    const settings = await getSettings();
    if (!settings.cardGrades) return;
    const coursesPromise = canvasGet('/api/v1/courses?enrollment_state=active&include[]=total_scores&per_page=100').catch(() => null);
    // #content: on the new dashboard the cards live in #courses (Courses tab), outside #dashboard.
    const root = await whenElement('content');
    if (!root) return;

    const style = document.createElement('style');
    style.textContent = `
      .sct-card-grade {
        position: absolute; top: 12px; left: 12px; z-index: 2;
        padding: 4px 10px; border-radius: 999px;
        background: rgba(0, 0, 0, 0.8); color: #fff;
        font-size: 14px; font-weight: 700; line-height: 1.2; pointer-events: none;
        transition: opacity 0.15s;
      }
      .sct-card-grades-hover .ic-DashboardCard .sct-card-grade { opacity: 0; }
      .sct-card-grades-hover .ic-DashboardCard:hover .sct-card-grade,
      .sct-card-grades-hover .ic-DashboardCard:focus-within .sct-card-grade { opacity: 1; }
    `;
    (document.head || document.documentElement).appendChild(style);
    document.documentElement.classList.toggle('sct-card-grades-hover', settings.cardGradesHover);

    const courses = await coursesPromise;
    if (!courses) return;
    const scores = new Map(courses.map((c) => {
      const e = (c.enrollments || []).find((en) => en.type === 'student' || en.role === 'StudentEnrollment');
      return [String(c.id), e && typeof e.computed_current_score === 'number' ? e.computed_current_score : null];
    }));

    function addBadges() {
      root.querySelectorAll('.ic-DashboardCard:not([data-sct-grade])').forEach((card) => {
        const id = card.querySelector('.ic-DashboardCard__link')?.getAttribute('href')?.match(/\/courses\/(\d+)/)?.[1];
        const header = card.querySelector('.ic-DashboardCard__header');
        if (!id || !header || !scores.has(id)) return;
        card.dataset.sctGrade = '1';
        const score = scores.get(id);
        const badge = document.createElement('span');
        badge.className = 'sct-card-grade';
        badge.textContent = score === null ? '--%' : num(score) + '%';
        if (getComputedStyle(header).position === 'static') header.style.position = 'relative';
        header.appendChild(badge);
      });
    }

    // Cards are rendered by React: only watch the dashboard.
    onMutations(root, () => { if (root.querySelector('.ic-DashboardCard:not([data-sct-grade])')) addBadges(); });
  },
});
