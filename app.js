/* ==========================================================================
   To-Do — Minimalist Interactive Controller
   Loads shared data/tasks.json (bot-editable) and layers browser checkboxes
   and quick-added tasks cleanly in localStorage.
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'landrcy_todo_local_v1';

  function loadLocal() {
    try {
      return Object.assign(
        { theme: 'light', doneOverrides: {}, stepOverrides: {}, customTasks: [], customSteps: {} },
        JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
      );
    } catch {
      return { theme: 'light', doneOverrides: {}, stepOverrides: {}, customTasks: [], customSteps: {} };
    }
  }

  function saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(local));
    } catch { /* ignore */ }
  }

  const local = loadLocal();
  let baseTasks = [];
  let activeCourse = 'All';
  const expandedIds = new Set();

  /* ---------- Theme ---------- */
  function applyTheme(t) {
    local.theme = t;
    document.documentElement.setAttribute('data-theme', t);
    document.getElementById('icon-moon').classList.toggle('hidden', t === 'dark');
    document.getElementById('icon-sun').classList.toggle('hidden', t !== 'dark');
    saveLocal();
  }

  document.getElementById('theme-toggle').addEventListener('click', () => {
    applyTheme(local.theme === 'dark' ? 'light' : 'dark');
  });

  /* ---------- Date Helpers ---------- */
  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function dayDiff(isoDate) {
    if (!isoDate) return 999;
    const t0 = new Date(todayIso() + 'T00:00:00');
    const t1 = new Date(isoDate + 'T00:00:00');
    return Math.round((t1 - t0) / 86400000);
  }

  function formatFriendlyDate(isoDate) {
    if (!isoDate) return '';
    const d = new Date(isoDate + 'T00:00:00');
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function updateHeaderDate() {
    const d = new Date();
    document.getElementById('today-label').textContent =
      d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  }

  /* ---------- Merge Base JSON + Local State ---------- */
  function getMergedTasks() {
    const combined = [...baseTasks, ...local.customTasks];
    return combined.map((t) => {
      const done = Object.prototype.hasOwnProperty.call(local.doneOverrides, t.id)
        ? local.doneOverrides[t.id]
        : Boolean(t.done);
      const extraSteps = local.customSteps[t.id] || [];
      const steps = [...(t.steps || []), ...extraSteps].map((s) => ({
        ...s,
        done: Object.prototype.hasOwnProperty.call(local.stepOverrides, s.id)
          ? local.stepOverrides[s.id]
          : Boolean(s.done)
      }));
      return { ...t, done, steps };
    });
  }

  /* ---------- Render ---------- */
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function render() {
    const allTasks = getMergedTasks();
    const activeLeft = allTasks.filter((t) => !t.done).length;
    document.getElementById('summary-count').textContent =
      activeLeft === 0 ? 'all clear' : `${activeLeft} left`;

    // Course filters
    const courses = ['All', ...Array.from(new Set(allTasks.map((t) => t.course).filter(Boolean)))];
    if (!courses.includes(activeCourse)) activeCourse = 'All';
    const filterEl = document.getElementById('course-filters');
    filterEl.innerHTML = courses.map((c) => `
      <button class="filter-pill ${c === activeCourse ? 'active' : ''}" data-course="${escapeHtml(c)}">${escapeHtml(c)}</button>
    `).join('');

    filterEl.querySelectorAll('.filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCourse = btn.dataset.course;
        render();
      });
    });

    const filtered = activeCourse === 'All'
      ? allTasks
      : allTasks.filter((t) => t.course === activeCourse);

    // Group tasks cleanly by urgency
    const groups = {
      today: { label: 'Today', items: [] },
      tomorrow: { label: 'Tomorrow', items: [] },
      week: { label: 'This Week', items: [] },
      later: { label: 'Later', items: [] },
      done: { label: 'Completed', items: [] }
    };

    const sorted = [...filtered].sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
    for (const t of sorted) {
      if (t.done) {
        groups.done.items.push(t);
      } else {
        const diff = dayDiff(t.dueDate);
        if (diff <= 0) groups.today.items.push(t);
        else if (diff === 1) groups.tomorrow.items.push(t);
        else if (diff <= 7) groups.week.items.push(t);
        else groups.later.items.push(t);
      }
    }

    const root = document.getElementById('task-root');
    const nonEmpty = Object.values(groups).filter((g) => g.items.length > 0);

    if (nonEmpty.length === 0) {
      root.innerHTML = '<div class="empty-state">Nothing here yet.</div>';
      return;
    }

    root.innerHTML = nonEmpty.map((g) => `
      <section class="group">
        <h2 class="group-title">
          <span>${g.label}</span>
          <span>${g.items.length}</span>
        </h2>
        <div class="group-list">
          ${g.items.map(renderTaskItem).join('')}
        </div>
      </section>
    `).join('');

    // Wire task checkboxes
    root.querySelectorAll('[data-toggle-task]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.toggleTask;
        const curr = getMergedTasks().find((t) => t.id === id);
        if (!curr) return;
        local.doneOverrides[id] = !curr.done;
        saveLocal();
        render();
      });
    });

    // Wire row expand/collapse
    root.querySelectorAll('[data-expand-task]').forEach((row) => {
      row.addEventListener('click', () => {
        const id = row.dataset.expandTask;
        if (expandedIds.has(id)) expandedIds.delete(id);
        else expandedIds.add(id);
        render();
      });
    });

    // Wire sub-step checkboxes
    root.querySelectorAll('[data-toggle-step]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const stepId = btn.dataset.toggleStep;
        const currChecked = btn.classList.contains('checked');
        local.stepOverrides[stepId] = !currChecked;
        saveLocal();
        render();
      });
    });

    // Wire inline "+ Add step" forms
    root.querySelectorAll('.add-step-form').forEach((form) => {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const taskId = form.dataset.taskId;
        const input = form.querySelector('.add-step-input');
        const text = input.value.trim();
        if (!text) return;
        if (!local.customSteps[taskId]) local.customSteps[taskId] = [];
        local.customSteps[taskId].push({
          id: `cs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          text,
          done: false
        });
        saveLocal();
        render();
      });
    });
  }

  function renderTaskItem(t) {
    const isExpanded = expandedIds.has(t.id);
    const totalSteps = t.steps.length;
    const doneSteps = t.steps.filter((s) => s.done).length;
    const diff = dayDiff(t.dueDate);
    let dueClass = '';
    if (!t.done && diff < 0) dueClass = 'overdue';
    else if (!t.done && diff === 0) dueClass = 'today';

    const dueText = t.dueLabel || formatFriendlyDate(t.dueDate);

    return `
      <div class="task-item ${t.done ? 'is-done' : ''} ${isExpanded ? 'expanded' : ''}">
        <div class="task-row" data-expand-task="${escapeHtml(t.id)}">
          <button class="checkbox ${t.done ? 'checked' : ''}" data-toggle-task="${escapeHtml(t.id)}" aria-label="Toggle ${escapeHtml(t.title)}">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </button>

          <div class="task-main">
            <div class="task-top">
              <span class="task-title">${escapeHtml(t.title)}</span>
              ${dueText ? `<span class="task-due ${dueClass}">${escapeHtml(dueText)}</span>` : ''}
            </div>
            <div class="task-meta">
              ${t.course ? `<span class="course-tag">${escapeHtml(t.course)}</span>` : ''}
              ${totalSteps > 0 ? `<span class="step-counter">${doneSteps}/${totalSteps} steps</span>` : ''}
            </div>
          </div>

          <span class="expand-chevron" aria-hidden="true">›</span>
        </div>

        <div class="task-details">
          ${t.notes ? `<p class="task-notes">${escapeHtml(t.notes)}</p>` : ''}
          ${t.links && t.links.length ? `
            <div class="task-links">
              ${t.links.map((l) => `
                <a class="task-link" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(l.label)} ↗</a>
              `).join('')}
            </div>
          ` : ''}
          ${totalSteps > 0 ? `
            <ul class="steps-list">
              ${t.steps.map((s) => `
                <li class="step-row ${s.done ? 'done' : ''}">
                  <button class="step-checkbox ${s.done ? 'checked' : ''}" data-toggle-step="${escapeHtml(s.id)}" aria-label="Toggle step">
                    <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                  </button>
                  <span class="step-text">${escapeHtml(s.text)}</span>
                </li>
              `).join('')}
            </ul>
          ` : ''}

          <form class="add-step-form" data-task-id="${escapeHtml(t.id)}">
            <input type="text" class="add-step-input" placeholder="+ Add a step..." />
            <button type="submit" class="text-btn">Add</button>
          </form>
        </div>
      </div>
    `;
  }

  /* ---------- Quick Add Task ---------- */
  document.getElementById('quick-add-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const titleEl = document.getElementById('new-title');
    const courseEl = document.getElementById('new-course');
    const dateEl = document.getElementById('new-date');
    const title = titleEl.value.trim();
    if (!title) return;

    const id = `local-${Date.now()}`;
    const dueDate = dateEl.value || '';
    local.customTasks.unshift({
      id,
      title,
      course: courseEl.value.trim() || 'General',
      dueDate,
      dueLabel: dueDate ? formatFriendlyDate(dueDate) : '',
      done: false,
      notes: '',
      links: [],
      steps: []
    });
    saveLocal();
    titleEl.value = '';
    courseEl.value = '';
    dateEl.value = '';
    expandedIds.add(id);
    render();
  });

  /* ---------- Reset Local Overrides ---------- */
  document.getElementById('reset-local').addEventListener('click', () => {
    local.doneOverrides = {};
    local.stepOverrides = {};
    local.customTasks = [];
    local.customSteps = {};
    saveLocal();
    render();
  });

  /* ---------- Boot ---------- */
  applyTheme(local.theme);
  updateHeaderDate();

  fetch('data/tasks.json', { cache: 'no-store' })
    .then((r) => r.json())
    .then((data) => {
      baseTasks = Array.isArray(data.tasks) ? data.tasks : [];
      render();
    })
    .catch(() => {
      document.getElementById('task-root').innerHTML =
        '<div class="empty-state">Could not load <code>data/tasks.json</code>.</div>';
    });
})();
