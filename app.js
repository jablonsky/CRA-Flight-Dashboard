(function () {
  'use strict';

  const { phases, groups, items, storageKey, normalise, clearPhase, nextIncompletePhase, briefingText, simbriefUrl, readSimbriefPlan, reportIds, reportIssue, weatherUpdates } = window.CraModel;
  const byId = id => document.getElementById(id);
  const make = (tag, className, content) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  };
  let activeView;
  function showView(focusHeading = false) {
    const view = window.location.hash === '#checklist' ? 'checklist' : 'briefing';
    if (view === activeView) return;
    activeView = view;
    const inFlight = view === 'checklist';
    byId('checklist-view').hidden = !inFlight;
    byId('briefing-view').hidden = inFlight;
    byId('nav-' + view).setAttribute('aria-current', 'page');
    byId('nav-' + (inFlight ? 'briefing' : 'checklist')).removeAttribute('aria-current');
    document.title = (inFlight ? 'In Flight — Checklist' : 'Before Flight — Briefing') + ' | Crown & Rose Airways';
    if (focusHeading) {
      byId(inFlight ? 'checklist-title' : 'page-title').focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }

  showView();
  window.addEventListener('hashchange', () => showView(true));
  document.querySelector('.skip').addEventListener('click', event => {
    event.preventDefault();
    byId(activeView === 'checklist' ? 'checklist-title' : 'page-title').focus();
  });

  const warning = byId('storage-warning');
  let state = normalise(null);
  function storageUnavailable() {
    warning.textContent = 'Local storage is unavailable. Changes will only last while this page stays open.';
    warning.hidden = false;
  }
  try { state = normalise(window.localStorage.getItem(storageKey)); } catch { storageUnavailable(); }

  const checks = new Map();
  const sections = new Map();
  const briefingForm = byId('briefing-form');
  const dialog = byId('confirm');
  const feedback = byId('feedback');
  const output = byId('output');
  const placeholder = 'Your briefing will appear here.';
  let pendingConfirm;
  let activeText = '';

  function save() {
    try { window.localStorage.setItem(storageKey, JSON.stringify(state)); warning.hidden = true; }
    catch { storageUnavailable(); }
  }

  function ask(title, message, callback) {
    byId('confirm-title').textContent = title;
    byId('confirm-message').textContent = message;
    dialog.returnValue = 'cancel';
    pendingConfirm = callback;
    dialog.showModal();
  }
  dialog.addEventListener('close', () => {
    const callback = pendingConfirm;
    pendingConfirm = undefined;
    if (dialog.returnValue === 'confirm') callback?.();
  });

  phases.forEach((phase, index) => {
    const section = make('details', 'phase');
    section.open = index < 2;
    const heading = make('summary', 'phase-summary');
    const number = make('span', 'phase-number', String(index + 1).padStart(2, '0'));
    number.setAttribute('aria-hidden', 'true');
    const count = make('span', 'phase-count');
    const badge = make('span', 'phase-badge');
    const mark = make('span', '', '✓');
    mark.setAttribute('aria-hidden', 'true');
    badge.append(mark, make('span', '', 'Complete'));
    badge.hidden = true;
    heading.append(number, make('span', 'phase-name', phase.name), badge, count);
    const list = make('ul', 'items');
    phase.items.forEach(({ id, label }) => {
      const li = make('li');
      const row = make('label', 'item');
      const control = make('input');
      control.type = 'checkbox';
      control.addEventListener('change', () => {
        const next = new Set(state.checked);
        if (control.checked) next.add(id); else next.delete(id);
        state.checked = [...next];
        refreshChecklist();
        save();
        if (control.checked && phase.items.every(item => next.has(item.id))) {
          advanceChecklist(phase, next);
        }
      });
      row.append(control, make('span', '', label));
      li.append(row);
      list.append(li);
      checks.set(id, control);
    });
    const reset = make('button', 'phase-reset', 'Reset section');
    reset.type = 'button';
    reset.setAttribute('aria-label', 'Reset ' + phase.name + ' section');
    reset.addEventListener('click', () => ask('Reset ' + phase.name + '?', 'Only the checkmarks in this section will be cleared.', () => {
      state.checked = clearPhase(state.checked, phase.id);
      refreshChecklist();
      save();
      heading.focus();
    }));
    const body = make('div', 'phase-body');
    body.append(list, reset);
    section.append(heading, body);
    sections.set(phase.id, { section, heading, count, badge, reset });
    byId('phases').append(section);
  });

  function refreshChecklist() {
    const checked = new Set(state.checked);
    checks.forEach((control, id) => { control.checked = checked.has(id); });
    phases.forEach(phase => {
      const done = phase.items.filter(item => checked.has(item.id)).length;
      const { count, reset, section, badge } = sections.get(phase.id);
      count.textContent = done + '/' + phase.items.length;
      const complete = done === phase.items.length;
      count.setAttribute('aria-label', done + ' of ' + phase.items.length + ' checks');
      badge.hidden = !complete;
      section.classList.toggle('complete', complete);
      reset.disabled = done === 0;
    });
    const progress = byId('progress');
    progress.max = items.length;
    progress.value = checked.size;
    byId('progress-percent').textContent = Math.round(checked.size / items.length * 100) + '%';
    const status = byId('progress-status');
    const complete = checked.size === items.length;
    status.textContent = complete ? 'Checklist complete' : checked.size + ' of ' + items.length + ' checks complete';
    status.classList.toggle('all-complete', complete);
  }

  function advanceChecklist(phase, checked) {
    const next = nextIncompletePhase(phase.id, checked);
    sections.get(phase.id).section.open = false;
    let target;
    if (next) {
      const { section, heading } = sections.get(next.id);
      section.open = true;
      target = heading;
    } else {
      target = byId('progress-status');
      target.tabIndex = -1;
    }
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior, block: next ? 'start' : 'center' });
  }
  byId('expand').addEventListener('click', () => sections.forEach(({ section }) => { section.open = true; }));
  byId('collapse').addEventListener('click', () => sections.forEach(({ section }) => { section.open = false; }));

  groups.forEach(([name, fields], index) => {
    const group = make('details', 'field-group');
    group.open = index === 0;
    group.append(make('summary', '', name));
    if (fields.some(([id]) => reportIds.includes(id))) {
      group.append(make('p', 'weather-note', 'METAR is observed weather; TAF is a forecast. Check the report time and compare with current simulator conditions.'));
    }
    const grid = make('div', 'field-grid');
    fields.forEach(([id, label, kind]) => {
      const field = make('label', kind === 'long' ? 'field wide' : 'field');
      field.append(make('span', '', label));
      let input;
      if (Array.isArray(kind)) {
        input = make('select');
        ['Not entered', ...kind].forEach((value, index) => {
          const option = make('option', '', value);
          option.value = index ? value : '';
          input.append(option);
        });
      } else {
        input = make(kind === 'long' ? 'textarea' : 'input');
        if (kind === 'long') input.rows = 3;
        else input.type = 'text';
        input.maxLength = kind === 'long' ? 1500 : 160;
        input.autocomplete = 'off';
      }
      input.name = id;
      input.value = state.briefing[id] ?? '';
      field.append(input);
      grid.append(field);
    });
    group.append(grid);
    byId('fields').append(group);
  });

  function renderBriefing() {
    activeText = briefingText(state.briefing);
    output.textContent = activeText || placeholder;
    byId('copy').disabled = !activeText;
    byId('print').disabled = !activeText;
    return activeText;
  }

  briefingForm.addEventListener('input', event => {
    const { name, value } = event.target;
    if (!name) return;
    if (value) state.briefing[name] = value; else delete state.briefing[name];
    save();
    activeText = '';
    output.textContent = 'Briefing changed. Generate it again to see the latest details.';
    byId('copy').disabled = true;
    byId('print').disabled = true;
    feedback.textContent = '';
    if (pendingPlan) showPlanPreview();
  });

  briefingForm.addEventListener('submit', event => {
    event.preventDefault();
    feedback.textContent = renderBriefing() ? 'Briefing generated.' : 'Enter at least one briefing detail first.';
  });

  byId('copy').addEventListener('click', async () => {
    if (!activeText) return;
    try {
      await navigator.clipboard.writeText(activeText);
      feedback.textContent = 'Briefing copied.';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(output);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      feedback.textContent = 'Briefing selected. Press Ctrl+C or Command+C to copy.';
    }
  });

  byId('print').addEventListener('click', () => { if (activeText) window.print(); });

  byId('clear-briefing').addEventListener('click', () => ask('Clear approach briefing?', 'All briefing fields will be cleared. Your checklist will stay as it is.', () => {
    state.briefing = {};
    briefingForm.querySelectorAll('input, select, textarea').forEach(control => { control.value = ''; });
    renderBriefing();
    save();
    feedback.textContent = 'Briefing cleared.';
    if (pendingPlan) showPlanPreview();
  }));

  const simbriefForm = byId('simbrief-form');
  const simbriefIdentity = byId('simbrief-identity');
  const simbriefStatus = byId('simbrief-status');
  const simbriefPreview = byId('simbrief-preview');
  const simbriefButton = byId('simbrief-fetch');
  const identityKey = storageKey + '.simbrief-identity';
  const fieldLabels = new Map(groups.flatMap(([, fields]) => fields.map(([id, label]) => [id, label])));
  let pendingPlan;

  try { simbriefIdentity.value = window.localStorage.getItem(identityKey) || ''; } catch { /* optional preference */ }

  function discardPreview() {
    pendingPlan = undefined;
    simbriefPreview.hidden = true;
    byId('simbrief-values').replaceChildren();
  }

  function showPlanPreview() {
    const list = byId('simbrief-values');
    list.replaceChildren();
    for (const [id, value] of Object.entries(weatherUpdates(pendingPlan, state.briefing))) {
      const detail = make('dd', '', value || 'Will be cleared (not supplied by this plan)');
      if (value && reportIds.includes(id)) {
        const issues = value.split(/\n\s*\n/).map(report => reportIssue(report)).filter(Boolean);
        if (issues.length) detail.append(make('small', 'report-issue', issues.join(' · ')));
      }
      list.append(make('dt', '', fieldLabels.get(id)), detail);
    }
    simbriefPreview.hidden = false;
  }

  simbriefIdentity.addEventListener('input', () => {
    discardPreview();
    simbriefStatus.textContent = '';
  });

  simbriefForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (simbriefButton.disabled) return;
    discardPreview();
    simbriefStatus.textContent = 'Fetching the latest plan from SimBrief…';
    const identity = simbriefIdentity.value.trim();
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    simbriefButton.disabled = true;
    simbriefIdentity.readOnly = true;
    try {
      const response = await fetch(simbriefUrl(identity), {
        signal: controller.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      });
      if (response.status === 400) {
        throw new Error('No plan found. Check your Alias or Pilot ID and generate a flight plan in SimBrief first.');
      }
      if (!response.ok) throw new Error('SimBrief is temporarily unavailable. Please try again.');
      let plan;
      try { plan = await response.json(); } catch (error) {
        if (controller.signal.aborted) throw error;
        throw new Error('SimBrief returned an unreadable response. Please try again.');
      }
      pendingPlan = readSimbriefPlan(plan);
      showPlanPreview();
      simbriefStatus.textContent = 'Plan ready to review. Your briefing has not changed.';
      try { window.localStorage.setItem(identityKey, identity); } catch { /* optional preference */ }
    } catch (error) {
      simbriefStatus.textContent = controller.signal.aborted ? 'SimBrief did not respond in time. Try again.'
        : error instanceof TypeError ? 'Could not connect to SimBrief. Check your internet connection or try opening the portal through localhost.'
          : error.message;
    } finally {
      window.clearTimeout(timeout);
      simbriefButton.disabled = false;
      simbriefIdentity.readOnly = false;
    }
  });

  byId('simbrief-cancel').addEventListener('click', () => {
    discardPreview();
    simbriefStatus.textContent = 'Preview discarded. Your briefing was not changed.';
    simbriefButton.focus();
  });

  byId('simbrief-apply').addEventListener('click', () => {
    if (!pendingPlan) return;
    Object.entries(weatherUpdates(pendingPlan, state.briefing)).forEach(([id, value]) => {
      if (value) state.briefing[id] = value; else delete state.briefing[id];
      briefingForm.elements.namedItem(id).value = value;
    });
    save();
    renderBriefing();
    discardPreview();
    simbriefStatus.textContent = 'Plan imported. You can now edit the briefing below.';
    feedback.textContent = 'Review the imported runway and weather against current simulator conditions. ATIS is not filled by the import.';
    byId('briefing-form').elements.namedItem('flight').focus();
  });

  refreshChecklist();
  renderBriefing();
})();
