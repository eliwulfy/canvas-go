import css from './style.css?raw';
import { CANVAS_MATCHES } from '@/utils/matches';
import { getSettings } from '@/utils/settings';
import { canvasGet, canvasSend, isDarkPage } from '@/utils/canvas';
import { t, currentLanguage } from '@/utils/i18n';

// Better To Do list in the dashboard's right sidebar (replaces the default list):
// tasks with due date + "in x hours", overdue marking, adding your own tasks (Canvas
// planner notes, so also visible in the Canvas app), checking off, hover preview, and the
// recent announcements below it. Data comes from Canvas's planner API (1 request).
export default defineContentScript({
  matches: CANVAS_MATCHES,
  runAt: 'document_idle',
  async main() {
    const side = document.getElementById('right-side');
    if (!document.getElementById('dashboard') || !side) return;
    const settings = await getSettings();
    if (!settings.todoList) return;
    startTodo(side, settings);
  },
});

const DAY = 86400000;

const ICONS = {
  assignment: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>',
  quiz: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  discussion_topic: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  announcement: '<path d="M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1z"/><path d="M16 8a5 5 0 0 1 0 8"/>',
  planner_note: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  wiki_page: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  calendar_event: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
};
const icon = (type) => '<svg class="td-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[type] || ICONS.assignment) + '</svg>';

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v);
  }
  node.append(...children.filter(Boolean));
  return node;
}

// Wait (max. 5 s) for Canvas's default To Do list; React inserts it.
function waitFor(root, selector) {
  return new Promise((resolve) => {
    const found = root.querySelector(selector);
    if (found) { resolve(found); return; }
    const obs = new MutationObserver(() => {
      const el2 = root.querySelector(selector);
      if (el2) { obs.disconnect(); resolve(el2); }
    });
    obs.observe(root, { childList: true, subtree: true });
    setTimeout(() => { obs.disconnect(); resolve(null); }, 5000);
  });
}

async function startTodo(side, settings) {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
  document.documentElement.classList.toggle('sct-theme-dark', isDarkPage());
  const lang = currentLanguage();

  // ─── Dates ───
  const fmtDate = (d) => d.toLocaleDateString(lang, { month: 'short', day: 'numeric' }) + ' ' + t('todo_at') + ' ' +
    d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit', hour12: !settings.todo24h });
  const rtf = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  const relative = (d) => {
    const min = Math.round((d - Date.now()) / 60000);
    if (Math.abs(min) < 60) return rtf.format(min, 'minute');
    if (Math.abs(min) < 48 * 60) return rtf.format(Math.round(min / 60), 'hour');
    return rtf.format(Math.round(min / 1440), 'day');
  };

  // ─── Setup ───
  const box = el('div', { id: 'sct-todo' });
  const addBtn = el('button', { type: 'button', class: 'btn btn-small', text: '+ ' + t('todo_add') });
  const todoList = el('ul', { class: 'td-list' });
  const form = buildAddForm();
  // This week's tasks done (Monday to Sunday), as a thin bar under the heading.
  const week = el('div', { class: 'td-week' });
  week.hidden = true;
  box.appendChild(el('section', { class: 'td-section' },
    el('div', { class: 'td-head' }, el('h2', { text: t('todo_title') }), addBtn), settings.todoWeekProgress && week, form, todoList));
  const annList = el('ul', { class: 'td-list' });
  if (settings.todoAnnouncements) {
    box.appendChild(el('section', { class: 'td-section' },
      el('div', { class: 'td-head' }, el('h2', { text: t('todo_announcements') })), annList));
  }
  const preview = el('div', { id: 'sct-todo-preview', role: 'tooltip' });
  preview.hidden = true;
  document.body.appendChild(preview);

  // Replaces the default list (which stays in the DOM, but hidden).
  const native = await waitFor(side, '.Sidebar__TodoListContainer');
  if (native) { native.style.display = 'none'; native.before(box); }
  else side.prepend(box);
  todoList.appendChild(el('li', { class: 'td-empty', text: t('todo_loading') }));

  let items = [];
  async function load() {
    const now = Date.now();
    const start = new Date(now - 14 * DAY).toISOString();
    const end = new Date(now + 60 * DAY).toISOString();
    try {
      items = await canvasGet(`/api/v1/planner/items?start_date=${start}&end_date=${end}&per_page=100&order=asc`, 3);
    } catch (e) {
      todoList.textContent = '';
      todoList.appendChild(el('li', { class: 'td-empty', text: t('todo_error') }));
      return;
    }
    render();
  }

  const isDone = (it) => !!(it.planner_override && (it.planner_override.marked_complete || it.planner_override.dismissed)) ||
    !!(it.submissions && (it.submissions.submitted || it.submissions.excused));

  function render() {
    const now = Date.now();
    const todos = items
      .filter((it) => it.plannable_type !== 'announcement')
      .filter((it) => {
        const due = new Date(it.plannable_date).getTime();
        const done = isDone(it);
        if (done && settings.todoHideCompleted) return false;
        if (due < now) return settings.todoShowPastDue && !done;   // overdue and not yet submitted
        return true;
      })
      .slice(0, settings.todoMaxItems);
    fill(todoList, todos, true, t('todo_empty'));

    if (settings.todoWeekProgress) {
      const monday = new Date(now);
      monday.setHours(0, 0, 0, 0);
      monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
      const thisWeek = items.filter((it) => {
        const d = new Date(it.plannable_date) - monday;
        return it.plannable_type !== 'announcement' && d >= 0 && d < 7 * DAY;
      });
      const done = thisWeek.filter(isDone).length;
      week.hidden = !thisWeek.length;
      week.innerHTML = `<span class="td-week-bar"><span style="width:${thisWeek.length ? Math.round((100 * done) / thisWeek.length) : 0}%"></span></span>`;
      week.append(t('todo_week', [done, thisWeek.length]));
    }

    if (settings.todoAnnouncements) {
      const anns = items
        .filter((it) => it.plannable_type === 'announcement' && !isDone(it) && new Date(it.plannable_date).getTime() <= now)
        .sort((a, b) => new Date(b.plannable_date) - new Date(a.plannable_date))
        .slice(0, settings.todoMaxItems);
      fill(annList, anns, false, t('todo_noAnnouncements'));
    }
  }

  function fill(list, arr, isTodo, emptyText) {
    list.textContent = '';
    if (!arr.length) { list.appendChild(el('li', { class: 'td-empty', text: emptyText })); return; }
    arr.forEach((it) => list.appendChild(itemEl(it, isTodo)));
  }

  function itemEl(it, isTodo) {
    const date = new Date(it.plannable_date);
    const title = it.plannable?.title || it.plannable?.name || '';
    const li = el('li', { class: 'td-item' + (isDone(it) ? ' td-done' : '') });
    li.insertAdjacentHTML('afterbegin', icon(it.plannable_type));
    const link = it.html_url
      ? el('a', { class: 'td-title', href: it.html_url, text: title })
      : el('span', { class: 'td-title', text: title });
    const dateEl = el('div', { class: 'td-date', text: fmtDate(date) + ' (' + relative(date) + ')' });
    if (isTodo && !isDone(it)) {
      if (date < Date.now()) { dateEl.classList.add('late'); dateEl.textContent = t('todo_pastDue') + ' · ' + dateEl.textContent; }
      else if (date - Date.now() < DAY) dateEl.classList.add('soon');
    }
    li.appendChild(el('div', { class: 'td-body' }, link,
      el('div', { class: 'td-course', text: it.context_name || (it.plannable_type === 'planner_note' ? t('todo_personal') : '') }), dateEl));

    // Menu (⋮): mark done / delete
    const more = el('button', { type: 'button', class: 'td-more', 'aria-haspopup': 'menu', 'aria-label': t('todo_options'), title: t('todo_options'), text: '⋮' });
    li.appendChild(more);
    more.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = li.querySelector('.td-menu');
      closeMenus();
      if (open) return;
      const menu = el('div', { class: 'td-menu', role: 'menu' });
      const action = (label, fn) => {
        const b = el('button', { type: 'button', role: 'menuitem', text: label });
        b.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          closeMenus();
          try { await fn(); } catch (err) { alert(t('todo_error')); }
          load();
        });
        menu.appendChild(b);
      };
      action(isTodo ? t('todo_markDone') : t('todo_dismiss'), () => markDone(it));
      if (it.plannable_type === 'planner_note') action(t('todo_delete'), () => canvasSend('DELETE', `/api/v1/planner_notes/${it.plannable_id}`));
      li.appendChild(menu);
    });

    if (settings.todoHoverPreview) attachPreview(li, it, title, date);
    return li;
  }

  function closeMenus() { box.querySelectorAll('.td-menu').forEach((m) => m.remove()); }
  document.addEventListener('click', (e) => { if (!e.target.closest?.('.td-menu')) closeMenus(); });

  function markDone(it) {
    const ov = it.planner_override;
    const body = { marked_complete: true };
    return ov && ov.id
      ? canvasSend('PUT', `/api/v1/planner/overrides/${ov.id}`, body)
      : canvasSend('POST', '/api/v1/planner/overrides', { plannable_type: it.plannable_type, plannable_id: it.plannable_id, ...body });
  }

  // ─── Hover preview (only fetch the description once you really hover) ───
  const detailCache = new Map();
  function details(it) {
    const key = it.plannable_type + ':' + it.plannable_id;
    if (detailCache.has(key)) return detailCache.get(key);
    const cid = it.course_id;
    let path = null;
    if (it.plannable_type === 'assignment' && cid) path = `/api/v1/courses/${cid}/assignments/${it.plannable_id}`;
    else if (it.plannable_type === 'quiz' && cid) path = `/api/v1/courses/${cid}/quizzes/${it.plannable_id}`;
    else if ((it.plannable_type === 'discussion_topic' || it.plannable_type === 'announcement') && cid) path = `/api/v1/courses/${cid}/discussion_topics/${it.plannable_id}`;
    else if (it.plannable_type === 'calendar_event') path = `/api/v1/calendar_events/${it.plannable_id}`;
    else if (it.plannable_type === 'wiki_page' && cid) path = `/api/v1/courses/${cid}/pages/${it.plannable_id}`;
    const p = it.plannable_type === 'planner_note'
      ? Promise.resolve(it.plannable?.details || '')
      : path ? canvasGet(path).then((d) => htmlToText(d.description || d.message || d.body || '')).catch(() => '') : Promise.resolve('');
    detailCache.set(key, p);
    return p;
  }
  // Use the teacher's HTML as text only (DOMParser runs no scripts; we display via textContent).
  function htmlToText(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return (doc.body.textContent || '').replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 600);
  }

  let hoverTimer = 0;
  function attachPreview(li, it, title, date) {
    li.addEventListener('mouseenter', () => {
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(async () => {
        const meta = [t('type_' + it.plannable_type) || '', it.context_name || '',
          it.plannable?.points_possible ? t('todo_points', [String(it.plannable.points_possible)]) : ''].filter(Boolean).join(' · ');
        preview.textContent = '';
        preview.append(el('b', { text: title }), el('div', { class: 'tp-meta', text: meta + '\n' + fmtDate(date) }), el('div', { class: 'tp-text', text: t('todo_loading') }));
        place(li);
        preview.hidden = false;
        const text = await details(it);
        if (preview.hidden) return;
        preview.querySelector('.tp-text').textContent = text || t('todo_noDetails');
        place(li);
      }, 350);
    });
    li.addEventListener('mouseleave', () => { clearTimeout(hoverTimer); preview.hidden = true; });
  }
  function place(li) {
    const r = li.getBoundingClientRect();
    const w = 300;
    const left = r.left - w - 12 > 8 ? r.left - w - 12 : Math.min(window.innerWidth - w - 8, r.right + 12);
    preview.style.left = left + 'px';
    preview.style.top = Math.max(8, Math.min(r.top, window.innerHeight - preview.offsetHeight - 8)) + 'px';
  }

  // ─── Add your own task (Canvas planner note) ───
  function buildAddForm() {
    const f = el('form', { class: 'td-add' });
    f.hidden = true;
    const title = el('input', { type: 'text', required: '', maxlength: '200', placeholder: t('todo_newTitle'), 'aria-label': t('todo_newTitle') });
    const when = el('input', { type: 'datetime-local', required: '', 'aria-label': t('todo_newDate') });
    const course = el('select', { 'aria-label': t('todo_newCourse') }, el('option', { value: '', text: t('todo_noCourse') }));
    const cancel = el('button', { type: 'button', class: 'btn btn-small', text: t('todo_cancel') });
    const save = el('button', { type: 'submit', class: 'btn btn-small btn-primary', text: t('todo_save') });
    f.append(title, when, course, el('div', { class: 'td-add-actions' }, cancel, save));
    let coursesLoaded = false;
    addBtn.addEventListener('click', async () => {
      f.hidden = !f.hidden;
      if (f.hidden) return;
      // Default: today at 23:59
      const d = new Date();
      when.value = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) + 'T23:59';
      title.focus();
      if (!coursesLoaded) {
        coursesLoaded = true;
        try {
          const courses = await canvasGet('/api/v1/courses?enrollment_state=active&per_page=100');
          courses.forEach((c) => c.name && course.appendChild(el('option', { value: String(c.id), text: c.name })));
        } catch (e) { /* it works without the course list too */ }
      }
    });
    cancel.addEventListener('click', () => { f.hidden = true; });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      save.disabled = true;
      try {
        const body = { title: title.value.trim(), todo_date: new Date(when.value).toISOString() };
        if (course.value) body.course_id = Number(course.value);
        await canvasSend('POST', '/api/v1/planner_notes', body);
        title.value = '';
        f.hidden = true;
        load();
      } catch (err) {
        alert(t('todo_error'));
      } finally {
        save.disabled = false;
      }
    });
    return f;
  }

  load();
}
