(function () {
  'use strict';

  const { phases, groups, briefingSections, items, storageKey, normalise, clearPhase, nextIncompletePhase, briefingText, simbriefUrl, readSimbriefPlan, reportIds, reportIssue, weatherUpdates } = window.CraModel;
  const dashboardKeys = window.CraDashboardModel.keys;
  const byId = id => document.getElementById(id);
  const make = (tag, className, content) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  };
  let activeView;
  function showView(focusHeading = false) {
    const view = /^#checklist(?:-phase-|$)/.test(window.location.hash) ? 'checklist' : 'briefing';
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
      if (inFlight && window.location.hash === '#checklist') {
        byId('checklist').scrollIntoView({ block: 'start', behavior: 'instant' });
      } else {
        window.scrollTo(0, 0);
      }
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
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
      warning.hidden = true;
    }
    catch { storageUnavailable(); }
  }

  function saveDashboardStatus(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* optional dashboard status */ }
  }

  function clearDashboardStatus(key) {
    try { window.localStorage.removeItem(key); } catch { /* optional dashboard status */ }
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
    section.id = 'checklist-phase-' + phase.id;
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
    phase.items.forEach(({ id, challenge, response, detail }) => {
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
        if (control.checked && phase.id !== 'after-takeoff' && phase.items.every(item => next.has(item.id))) {
          advanceChecklist(phase, next);
        }
      });
      const content = make('span', 'item-content');
      const main = make('span', 'item-main');
      main.append(make('span', 'item-challenge', challenge), make('span', 'item-response', response));
      content.append(main);
      if (detail) content.append(make('small', 'item-detail', detail));
      row.append(control, content);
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
    body.append(list);
    if (phase.id === 'after-takeoff') {
      const shortcuts = make('div', 'after-takeoff-tools');
      shortcuts.append(make('span', 'after-takeoff-label', 'Continue flight (opens in new tabs)'));
      for (const [href, title] of [
        ['flight-plan.html', 'Flight Plan'],
        ['fuel-monitor.html?aircraft=A320', 'Fuel Monitor'],
      ]) {
        const link = make('a', 'button', title + ' ↗');
        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        shortcuts.append(link);
      }
      body.append(shortcuts);
    }
    body.append(reset);
    section.append(heading, body);
    const jump = make('a');
    jump.href = '#' + section.id;
    const jumpTitle = make('span', '', phase.name.toUpperCase());
    const jumpCount = make('small');
    jump.append(jumpTitle, jumpCount);
    jump.addEventListener('click', event => {
      event.preventDefault();
      jumpToPhase(phase.id);
    });
    byId('a320-phase-nav').append(jump);
    sections.set(phase.id, { section, heading, count, badge, reset, jump, jumpCount });
    byId('phases').append(section);
  });

  function refreshChecklist() {
    const checked = new Set(state.checked);
    checks.forEach((control, id) => { control.checked = checked.has(id); });
    phases.forEach(phase => {
      const done = phase.items.filter(item => checked.has(item.id)).length;
      const { count, reset, section, badge, jump, jumpCount } = sections.get(phase.id);
      count.textContent = jumpCount.textContent = done + '/' + phase.items.length;
      const complete = done === phase.items.length;
      count.setAttribute('aria-label', done + ' of ' + phase.items.length + ' checks');
      badge.hidden = !complete;
      section.classList.toggle('complete', complete);
      jump.classList.toggle('done', complete);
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
    byId('progress-label').textContent = checked.size + ' / ' + items.length + ' checks';
    byId('next-incomplete').disabled = complete;
    byId('next-incomplete').textContent = complete ? 'Checklist complete' : 'Next incomplete';
  }

  function jumpToPhase(id) {
    const target = sections.get(id);
    if (!target) return;
    target.section.open = true;
    target.heading.focus({ preventScroll: true });
    target.heading.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  byId('next-incomplete').addEventListener('click', () => {
    const checked = new Set(state.checked);
    const first = phases.find(phase => phase.items.some(item => !checked.has(item.id)));
    if (first) jumpToPhase(first.id);
  });
  if (window.location.hash.startsWith('#checklist-phase-')) {
    jumpToPhase(window.location.hash.slice('#checklist-phase-'.length));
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
      target = byId('progress-label');
      target.tabIndex = -1;
    }
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior, block: next ? 'start' : 'center' });
  }
  byId('expand').addEventListener('click', () => sections.forEach(({ section }) => { section.open = true; }));
  byId('collapse').addEventListener('click', () => sections.forEach(({ section }) => { section.open = false; }));
  // One-click reset: preserve the briefing and other aircraft's independent checklist.
  byId('reset-checklist').addEventListener('click', () => {
    state.checked = [];
    phases.forEach((phase, index) => { sections.get(phase.id).section.open = index < 2; });
    refreshChecklist();
    save();
    byId('reset-checklist').focus();
  });

  function buildBriefingGroup([name, fields], index) {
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
        if (kind === 'long') input.rows = 2;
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
    return group;
  }

  briefingSections.forEach(([name, sectionGroups], index) => {
    const section = make('details', 'briefing-phase');
    section.open = index === 0;
    section.append(make('summary', '', name));
    const body = make('div', 'briefing-phase-body');
    body.append(...sectionGroups.map(buildBriefingGroup));
    section.append(body);
    byId('fields').append(section);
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
    clearDashboardStatus(dashboardKeys.briefingGenerated);
    activeText = '';
    output.textContent = 'Briefing changed. Generate it again to see the latest details.';
    byId('copy').disabled = true;
    byId('print').disabled = true;
    feedback.textContent = '';
    if (pendingPlan) showPlanPreview();
  });

  briefingForm.addEventListener('submit', event => {
    event.preventDefault();
    const text = renderBriefing();
    feedback.textContent = text ? 'Briefing generated.' : 'Enter at least one briefing detail first.';
    if (text) saveDashboardStatus(dashboardKeys.briefingGenerated, { generatedAt: new Date().toISOString(), flight: state.briefing.flight || '' });
    else clearDashboardStatus(dashboardKeys.briefingGenerated);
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

  byId('clear-briefing').addEventListener('click', () => ask('Clear full flight briefing?', 'All briefing fields will be cleared. Your checklist will stay as it is.', () => {
    state.briefing = {};
    window.CraBriefingSummary?.clear();
    briefingForm.querySelectorAll('input, select, textarea').forEach(control => { control.value = ''; });
    renderBriefing();
    save();
    clearDashboardStatus(dashboardKeys.briefingGenerated);
    clearDashboardStatus(dashboardKeys.performance);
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
  let pendingPlan, pendingSummary;

  try {
    simbriefIdentity.value = window.localStorage.getItem(identityKey) ||
      window.localStorage.getItem('cra.private.simbriefPilot') || '';
  } catch { /* optional preference */ }

  function discardPreview() {
    pendingPlan = undefined;
    pendingSummary = undefined;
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
      pendingSummary = plan;
      showPlanPreview();
      simbriefStatus.textContent = 'Plan ready to review. Your briefing fields have not changed.';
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
    const appliedPlan = pendingPlan;
    const summaryPlan = pendingSummary;
    Object.entries(weatherUpdates(pendingPlan, state.briefing)).forEach(([id, value]) => {
      if (value) state.briefing[id] = value; else delete state.briefing[id];
      briefingForm.elements.namedItem(id).value = value;
    });
    save();
    clearDashboardStatus(dashboardKeys.briefingGenerated);
    clearDashboardStatus(dashboardKeys.performance);
    renderBriefing();
    window.CraBriefingSummary?.apply(summaryPlan);
    discardPreview();
    simbriefStatus.textContent = 'Plan imported. Expand Manual briefing & notes to edit.';
    byId('brief-import').open = false;
    feedback.textContent = 'Verify imported runways, procedures and weather in the simulator. Enter ATIS and initial ATC clearance manually.';
    byId('ofp-summary').scrollIntoView({block:'start', behavior:'smooth'});
  });

  refreshChecklist();
  renderBriefing();
  // Match the E175 panel landing while respecting saved back/forward scroll positions.
  if (window.location.hash === '#checklist' &&
      performance.getEntriesByType('navigation')[0]?.type !== 'back_forward') {
    requestAnimationFrame(() => byId('checklist').scrollIntoView({ block: 'start', behavior: 'instant' }));
  }
})();
