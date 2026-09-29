import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { canvasGet } from '@/utils/canvas';

// Huidig cijfer (%) als badge linksboven op elke cursuskaart van het dashboard.
// Eén API-call voor alle cursussen; "--%" als er (nog) geen cijfer is of de docent het verbergt.
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_idle',
  async main() {
    const root = document.getElementById('dashboard');
    if (!root) return;
    const settings = await getSettings();
    if (!settings.cardGrades) return;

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
    document.head.appendChild(style);
    document.documentElement.classList.toggle('sct-card-grades-hover', settings.cardGradesHover);

    let scores;
    try {
      const courses = await canvasGet('/api/v1/courses?enrollment_state=active&include[]=total_scores&per_page=100');
      scores = new Map(courses.map((c) => {
        const e = (c.enrollments || []).find((en) => en.type === 'student' || en.role === 'StudentEnrollment');
        return [String(c.id), e && typeof e.computed_current_score === 'number' ? e.computed_current_score : null];
      }));
    } catch (e) { return; }

    function addBadges() {
      root.querySelectorAll('.ic-DashboardCard:not([data-sct-grade])').forEach((card) => {
        const id = card.querySelector('.ic-DashboardCard__link')?.getAttribute('href')?.match(/\/courses\/(\d+)/)?.[1];
        const header = card.querySelector('.ic-DashboardCard__header');
        if (!id || !header || !scores.has(id)) return;
        card.dataset.sctGrade = '1';
        const score = scores.get(id);
        const badge = document.createElement('span');
        badge.className = 'sct-card-grade';
        badge.textContent = score === null ? '--%' : Number(score.toFixed(1)) + '%';
        if (getComputedStyle(header).position === 'static') header.style.position = 'relative';
        header.appendChild(badge);
      });
    }

    // Kaarten worden door React gerenderd: enkel het dashboard volgen, gebundeld per frame.
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; if (root.querySelector('.ic-DashboardCard:not([data-sct-grade])')) addBadges(); });
    }).observe(root, { childList: true, subtree: true });
    addBadges();
  },
});
