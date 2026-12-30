(function () {
  'use strict';

  const byId = id => document.getElementById(id);
  const { fuelPlan, analyseFuel, punctualityStatus, aircraftFamily } = window.CraFuelModel;
  const storageKey = window.CraDashboardModel.keys.fuelMonitor;
  const identity = byId('fuel-simbrief-identity');
  const form = byId('fuel-import-form');
  const loadButton = byId('fuel-load-plan');
  const status = byId('fuel-import-status');
  const profile = byId('fuel-profile');
  const tip = byId('fuel-profile-tip');
  const requestedProfile = new URLSearchParams(window.location.search).get('aircraft');
  if (['A320', 'E175'].includes(requestedProfile)) profile.value = requestedProfile;
  function matchesProfile(plan) {
    return profile.value === 'AUTO' || aircraftFamily(plan.aircraft) === profile.value;
  }
  function profileTip() {
    tip.textContent = profile.value === 'E175'
      ? 'E175: create the matching E175 OFP in SimBrief (E75L/E75S/E175), then enter total fuel from the EICAS in the OFP unit.'
      : profile.value === 'A320'
        ? 'A320: create the matching A320 OFP in SimBrief, then enter total fuel from the ECAM in the OFP unit.'
        : 'Auto mode accepts any SimBrief aircraft. Confirm the displayed aircraft and OFP unit before recording actual fuel.';
  }
  const workspace = byId('fuel-workspace');
  const rowsNode = byId('fuel-checkpoint-rows');
  const varianceCells = new Map();
  const plannedTimeCells = new Map();
  const timeVarianceCells = new Map();
  const formatter = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
  let record;

  function simbriefUrl(value) {
    const url = new URL('https://www.simbrief.com/api/xml.fetcher.php');
    url.searchParams.set(/^\d+$/.test(value) ? 'userid' : 'username', value);
    url.searchParams.set('json', 'v2');
    return url;
  }

  function readStored() {
    try {
      const value = JSON.parse(window.localStorage.getItem(storageKey));
      return value?.plan?.checkpoints ? value : undefined;
    } catch { return undefined; }
  }

  function save() {
    try { window.localStorage.setItem(storageKey, JSON.stringify(record)); }
    catch { status.textContent = 'Fuel entries could not be saved in this browser.'; }
  }

  function fuel(value, unit = record?.plan?.units) {
    return value == null || !Number.isFinite(Number(value)) ? '—' : formatter.format(Math.round(Number(value))) + ' ' + unit;
  }

  function timeVariance(value) {
    if (!Number.isFinite(value)) return '—';
    if (value === 0) return 'On time';
    return Math.abs(Math.round(value)) + ' min ' + (value < 0 ? 'early' : 'late');
  }

  function make(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function csvCell(value) {
    let text = value == null ? '' : String(value);
    if (/^[=+\-@]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }

  function exportCheckpointLog() {
    if (!record) return;
    const analysis = analyseFuel(record.plan, record.entries);
    const recorded = analysis.rows.filter(row => Number.isFinite(row.actualFuel) || row.actualTime);
    if (!recorded.length) {
      status.textContent = 'Enter actual fuel or UTC at a checkpoint before exporting the log.';
      return;
    }
    const headings = [
      'Checkpoint', 'Phase', 'Planned fuel', 'Minimum fuel', 'Actual fuel', 'Fuel deviation', 'Fuel unit',
      'Planned UTC', 'Actual UTC', 'Time variance (min)', 'Note',
    ];
    const lines = [headings.map(csvCell).join(',')];
    for (const row of recorded) {
      const entry = record.entries[row.id] || {};
      lines.push([
        row.label, row.phase, row.plannedFuel, row.minimumFuel, row.actualFuel, row.deviation, record.plan.units,
        row.plannedUtc || '', entry.actualTime || '', row.timeVariance, entry.note || '',
      ].map(csvCell).join(','));
    }
    const route = [record.plan.departure, record.plan.arrival].filter(Boolean).join('-');
    const baseName = [record.plan.flight, route, 'fuel-log'].filter(Boolean).join('-') || 'cra-fuel-log';
    const filename = baseName.replace(/[^a-z0-9._-]+/gi, '-').replace(/-+/g, '-');
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = make('a');
    link.href = url;
    link.download = filename + '.csv';
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    status.textContent = recorded.length + ' checkpoint' + (recorded.length === 1 ? '' : 's') + ' exported to ' + link.download + '.';
  }

  function generateFlightReport() {
    if (!record) return;
    const reportWindow = window.open('', '_blank');
    if (!reportWindow) {
      status.textContent = 'The report window was blocked. Allow pop-ups for this page and try again.';
      return;
    }
    try {
      const html = window.CraFuelReport.buildFuelReport({
        plan: record.plan,
        analysis: analyseFuel(record.plan, record.entries),
        fuelChartSvg: byId('fuel-chart').outerHTML,
        timeChartSvg: byId('time-chart').outerHTML,
        generatedAt: new Date(),
      });
      reportWindow.opener = null;
      reportWindow.document.open();
      reportWindow.document.write(html);
      reportWindow.document.close();
      status.textContent = 'Flight report generated. Use Print / Save as PDF in the report window to export it.';
    } catch {
      reportWindow.close();
      status.textContent = 'The flight report could not be generated. Reload the page and try again.';
    }
  }

  function inputFor(checkpoint, field, type, label) {
    const input = make('input');
    input.type = type;
    input.dataset.checkpoint = checkpoint.id;
    input.dataset.field = field;
    input.setAttribute('aria-label', label + ' at ' + checkpoint.label);
    input.value = record.entries[checkpoint.id]?.[field] || '';
    if (type === 'number') {
      input.min = '0'; input.step = '10'; input.inputMode = 'decimal';
    } else if (field === 'note') input.maxLength = 120;
    return input;
  }

  function renderRows() {
    rowsNode.replaceChildren();
    varianceCells.clear();
    plannedTimeCells.clear();
    timeVarianceCells.clear();
    for (const checkpoint of record.plan.checkpoints) {
      const row = make('tr');
      const name = make('th'); name.scope = 'row'; name.textContent = checkpoint.label;
      const phase = make('td', 'fuel-phase', checkpoint.phase);
      const planned = make('td', '', fuel(checkpoint.plannedFuel));
      const minimum = make('td', '', fuel(checkpoint.minimumFuel));
      const actualCell = make('td'); actualCell.append(inputFor(checkpoint, 'actualFuel', 'number', 'Actual fuel'));
      const plannedTime = make('td', 'fuel-planned-time', checkpoint.plannedUtc || '—');
      plannedTime.dataset.plannedTime = checkpoint.id; plannedTimeCells.set(checkpoint.id, plannedTime);
      const timeCell = make('td'); timeCell.append(inputFor(checkpoint, 'actualTime', 'time', 'Actual UTC'));
      const timing = make('td', 'time-variance', '—'); timing.dataset.timeVariance = checkpoint.id; timeVarianceCells.set(checkpoint.id, timing);
      const variance = make('td', 'fuel-variance', '—'); variance.dataset.variance = checkpoint.id; varianceCells.set(checkpoint.id, variance);
      const noteCell = make('td'); noteCell.append(inputFor(checkpoint, 'note', 'text', 'Note'));
      row.append(name, phase, planned, minimum, actualCell, plannedTime, timeCell, timing, variance, noteCell);
      rowsNode.append(row);
    }
  }

  function svgElement(name, attributes, content) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', name);
    Object.entries(attributes || {}).forEach(([key, value]) => node.setAttribute(key, value));
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function renderChart(analysis) {
    const svg = byId('fuel-chart');
    const rows = analysis.rows;
    const values = rows.flatMap(row => [row.plannedFuel, row.minimumFuel, row.actualFuel]).filter(Number.isFinite);
    const maximum = Math.max(1000, Math.ceil(Math.max(...values, 1000) * 1.08 / 1000) * 1000);
    const left = 66, right = 700, top = 24, bottom = 292;
    const x = index => rows.length === 1 ? left : left + index / (rows.length - 1) * (right - left);
    const y = value => bottom - value / maximum * (bottom - top);
    const children = [
      svgElement('title', { id: 'fuel-svg-title' }, 'Planned and actual fuel profile for ' + record.plan.flight),
      svgElement('desc', { id: 'fuel-svg-desc' }, analysis.recordedCount + ' actual fuel checkpoints compared with the SimBrief plan.'),
    ];
    svg.setAttribute('aria-labelledby', 'fuel-svg-title fuel-svg-desc');
    for (let index = 0; index <= 4; index += 1) {
      const value = maximum * index / 4;
      const gridY = y(value);
      children.push(svgElement('line', { class: 'fuel-grid-line', x1: left, y1: gridY, x2: right, y2: gridY }));
      children.push(svgElement('text', { class: 'fuel-axis-label', x: left - 9, y: gridY + 4, 'text-anchor': 'end' }, formatter.format(value)));
    }
    const path = field => rows.map((row, index) => Number.isFinite(row[field]) ? x(index) + ',' + y(row[field]) : null).filter(Boolean).join(' ');
    const plannedPoints = path('plannedFuel'), minimumPoints = path('minimumFuel'), actualPoints = path('actualFuel');
    if (minimumPoints) children.push(svgElement('polyline', { class: 'fuel-min-line', points: minimumPoints }));
    if (plannedPoints) children.push(svgElement('polyline', { class: 'fuel-plan-line', points: plannedPoints }));
    rows.forEach((row, index) => {
      if (!Number.isFinite(row.actualFuel) || !Number.isFinite(row.plannedFuel)) return;
      children.push(svgElement('line', {
        class: row.deviation < 0 ? 'fuel-deviation-negative' : 'fuel-deviation-positive',
        x1: x(index), y1: y(row.plannedFuel), x2: x(index), y2: y(row.actualFuel),
      }));
    });
    if (actualPoints) children.push(svgElement('polyline', { class: 'fuel-actual-line', points: actualPoints }));
    rows.forEach((row, index) => {
      if (Number.isFinite(row.actualFuel)) children.push(svgElement('circle', { class: 'fuel-actual-point', cx: x(index), cy: y(row.actualFuel), r: 5 }));
    });
    const labelIndexes = new Set([0, rows.length - 1]);
    const step = Math.max(1, Math.ceil(rows.length / 5));
    for (let index = step; index < rows.length - 1; index += step) labelIndexes.add(index);
    rows.forEach((row, index) => {
      if (!labelIndexes.has(index)) return;
      children.push(svgElement('text', { class: 'fuel-axis-label', x: x(index), y: bottom + 21, 'text-anchor': 'middle' }, row.label.slice(0, 10)));
    });
    children.push(svgElement('text', { class: 'fuel-axis-title', x: 18, y: (top + bottom) / 2, transform: 'rotate(-90 18 ' + ((top + bottom) / 2) + ')', 'text-anchor': 'middle' }, 'Fuel (' + record.plan.units + ')'));
    svg.replaceChildren(...children);
    byId('fuel-chart-caption').textContent = analysis.recordedCount
      ? analysis.recordedCount + ' actual checkpoint' + (analysis.recordedCount === 1 ? '' : 's') + ' recorded.'
      : 'Add actual fuel entries to build the comparison line.';
  }

  function renderTimeChart(analysis) {
    const svg = byId('time-chart');
    const rows = analysis.rows;
    const recorded = rows.map((row, index) => ({ ...row, index })).filter(row => Number.isFinite(row.timeVariance));
    const maximum = Math.max(30, Math.ceil(Math.max(...recorded.map(row => Math.abs(row.timeVariance)), 0) / 5) * 5);
    const left = 66, right = 700, top = 28, bottom = 244, middle = (top + bottom) / 2;
    const x = index => rows.length === 1 ? left : left + index / (rows.length - 1) * (right - left);
    const y = value => middle - value / maximum * (middle - top);
    const children = [
      svgElement('title', { id: 'time-svg-title' }, 'Time progress for ' + record.plan.flight),
      svgElement('desc', { id: 'time-svg-desc' }, analysis.timeRecordedCount + ' waypoint times compared with the SimBrief plan.'),
      svgElement('rect', { class: 'time-zone-danger', x: left, y: y(maximum), width: right - left, height: Math.max(0, y(30) - y(maximum)) }),
      svgElement('rect', { class: 'time-zone-delay', x: left, y: y(30), width: right - left, height: y(15) - y(30) }),
      svgElement('rect', { class: 'time-zone-on-time', x: left, y: y(15), width: right - left, height: y(-15) - y(15) }),
      svgElement('rect', { class: 'time-zone-early', x: left, y: y(-15), width: right - left, height: y(-maximum) - y(-15) }),
    ];
    svg.setAttribute('aria-labelledby', 'time-svg-title time-svg-desc');
    for (const value of [maximum, 0, -maximum]) {
      children.push(svgElement('line', { class: value === 0 ? 'time-zero-line' : 'fuel-grid-line', x1: left, y1: y(value), x2: right, y2: y(value) }));
      children.push(svgElement('text', { class: 'fuel-axis-label', x: left - 9, y: y(value) + 4, 'text-anchor': 'end' }, value > 0 ? '+' + value : String(value)));
    }
    if (recorded.length) {
      children.push(svgElement('polyline', {
        class: 'time-progress-line', points: recorded.map(row => x(row.index) + ',' + y(row.timeVariance)).join(' '),
      }));
      recorded.forEach(row => children.push(svgElement('circle', {
        class: 'time-progress-point is-' + punctualityStatus(row.timeVariance).category,
        cx: x(row.index), cy: y(row.timeVariance), r: 5,
      })));
    }
    const labelIndexes = new Set([0, rows.length - 1]);
    const step = Math.max(1, Math.ceil(rows.length / 5));
    for (let index = step; index < rows.length - 1; index += step) labelIndexes.add(index);
    rows.forEach((row, index) => {
      if (labelIndexes.has(index)) children.push(svgElement('text', {
        class: 'fuel-axis-label', x: x(index), y: bottom + 21, 'text-anchor': 'middle',
      }, row.label.slice(0, 10)));
    });
    children.push(svgElement('text', {
      class: 'fuel-axis-title', x: 18, y: middle, transform: 'rotate(-90 18 ' + middle + ')', 'text-anchor': 'middle',
    }, 'Minutes early / late'));
    children.push(svgElement('text', { class: 'time-direction-label', x: right, y: top - 8, 'text-anchor': 'end' }, 'LATE'));
    children.push(svgElement('text', { class: 'time-direction-label', x: right, y: bottom + 4, 'text-anchor': 'end' }, 'EARLY'));
    svg.replaceChildren(...children);
    byId('time-chart-caption').textContent = analysis.latestTime
      ? analysis.latestTime.label + ': ' + timeVariance(analysis.latestTime.timeVariance) + ' — ' + analysis.timeStatus + '.'
      : 'Add actual UTC times to monitor progress.';
  }

  function renderAnalysis() {
    const analysis = analyseFuel(record.plan, record.entries);
    for (const row of analysis.rows) {
      const cell = varianceCells.get(row.id);
      if (!cell) continue;
      cell.textContent = row.deviation === undefined ? '—' : (row.deviation > 0 ? '+' : '') + formatter.format(Math.round(row.deviation));
      cell.classList.toggle('is-negative', row.deviation < 0);
      cell.classList.toggle('is-positive', row.deviation >= 0 && row.deviation !== undefined);
      const plannedTime = plannedTimeCells.get(row.id);
      if (plannedTime) plannedTime.textContent = row.plannedUtc || '—';
      const timing = timeVarianceCells.get(row.id);
      if (timing) {
        timing.textContent = timeVariance(row.timeVariance);
        const punctuality = punctualityStatus(row.timeVariance);
        timing.className = 'time-variance is-' + punctuality.category;
      }
    }
    const feedback = byId('fuel-feedback');
    feedback.className = 'fuel-feedback is-' + analysis.level;
    byId('fuel-feedback-title').textContent = analysis.latest ? analysis.latest.label + ' fuel check' : 'Waiting for an actual fuel entry';
    byId('fuel-feedback-text').textContent = analysis.message;
    byId('fuel-latest-deviation').textContent = analysis.latest?.deviation === undefined ? '—'
      : (analysis.latest.deviation > 0 ? '+' : '') + fuel(analysis.latest.deviation);
    byId('fuel-projected-landing').textContent = fuel(analysis.latest?.projectedLanding);
    byId('fuel-reference-margin').textContent = analysis.margin === undefined ? '—' : (analysis.margin > 0 ? '+' : '') + fuel(analysis.margin);
    const timeFeedback = byId('time-feedback');
    timeFeedback.className = 'fuel-feedback time-feedback is-' + analysis.timeLevel;
    byId('time-feedback-title').textContent = analysis.latestTime ? analysis.latestTime.label + ' time check' : 'Waiting for UTC checkpoint entries';
    byId('time-feedback-text').textContent = analysis.timeMessage;
    byId('time-latest-variance').textContent = timeVariance(analysis.latestTime?.timeVariance);
    byId('time-projected-landing').textContent = analysis.projectedLandingUtc ? analysis.projectedLandingUtc + ' UTC' : '—';
    byId('time-projected-arrival').textContent = analysis.projectedInUtc ? analysis.projectedInUtc + ' UTC' : '—';
    renderChart(analysis);
    renderTimeChart(analysis);
  }

  function renderPlan() {
    const plan = record.plan;
    byId('fuel-flight').textContent = plan.flight || '—';
    byId('fuel-route').textContent = plan.departure + ' → ' + plan.arrival;
    byId('fuel-aircraft').textContent = plan.aircraft || '—';
    byId('fuel-block').textContent = fuel(plan.planRamp);
    byId('fuel-landing').textContent = fuel(plan.planLanding);
    byId('fuel-reference').textContent = fuel(plan.referenceMinimum);
    byId('time-planned-takeoff').textContent = plan.plannedTakeoffUtc ? plan.plannedTakeoffUtc + ' UTC' : '—';
    byId('time-planned-arrival').textContent = plan.plannedInUtc ? plan.plannedInUtc + ' UTC' : '—';
    renderRows();
    renderAnalysis();
    workspace.hidden = false;
  }

  rowsNode.addEventListener('input', event => {
    const control = event.target;
    const checkpoint = control.dataset.checkpoint;
    const field = control.dataset.field;
    if (!checkpoint || !field) return;
    record.entries[checkpoint] ||= {};
    if (control.value) record.entries[checkpoint][field] = control.value;
    else delete record.entries[checkpoint][field];
    if (!Object.keys(record.entries[checkpoint]).length) delete record.entries[checkpoint];
    save();
    renderAnalysis();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const value = identity.value.trim();
    if (!value || loadButton.disabled) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    loadButton.disabled = true;
    identity.readOnly = true;
    profile.disabled = true;
    status.textContent = 'Loading the latest SimBrief fuel plan…';
    try {
      const response = await fetch(simbriefUrl(value), { signal: controller.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
      if (!response.ok) throw new Error(response.status === 400 ? 'No generated SimBrief plan was found for this identity.' : 'SimBrief is temporarily unavailable.');
      const plan = fuelPlan(await response.json());
      if (!matchesProfile(plan)) throw new Error('Aircraft mismatch: the latest SimBrief plan is '+ (plan.aircraft || 'unknown') + ', not ' + profile.value + '. Generate the correct OFP first. Previous fuel data was retained.');
      const existing = readStored();
      const samePlan = existing?.plan?.signature === plan.signature &&
        existing.plan.aircraft === plan.aircraft && existing.plan.units === plan.units;
      record = { plan, entries: samePlan ? existing.entries || {} : {} };
      save();
      try {
        window.localStorage.setItem('cra.private.simbriefPilot', /^\d+$/.test(value) ? value : '');
        window.localStorage.setItem('crown-rose-portal.v1.simbrief-identity', value);
      } catch { /* optional preference */ }
      renderPlan();
      status.textContent = (plan.flight || 'Flight') + ' · ' + (plan.aircraft || 'Aircraft not specified') + ' · ' + plan.units + ' — fuel plan loaded with ' + plan.checkpoints.length + ' checkpoints.';
    } catch (error) {
      status.textContent = controller.signal.aborted ? 'SimBrief did not respond in time. Try again.'
        : error instanceof TypeError ? 'Could not connect to SimBrief. Check your internet connection.' : error.message;
    } finally {
      window.clearTimeout(timeout);
      loadButton.disabled = false;
      identity.readOnly = false;
      profile.disabled = false;
    }
  });

  byId('fuel-clear-entries').addEventListener('click', () => {
    if (!record || !Object.keys(record.entries).length) return;
    if (!window.confirm('Clear all actual fuel, UTC and note entries for this flight?')) return;
    record.entries = {};
    save();
    renderRows();
    renderAnalysis();
    status.textContent = 'Actual fuel entries cleared. The SimBrief plan is retained.';
  });

  byId('fuel-export-log').addEventListener('click', exportCheckpointLog);
  byId('fuel-generate-report').addEventListener('click', generateFlightReport);

  try {
    identity.value = window.localStorage.getItem('crown-rose-portal.v1.simbrief-identity') ||
      window.localStorage.getItem('cra.private.simbriefPilot') || '';
  } catch { /* optional preference */ }
  function showSelectedProfile() {
    profileTip();
    if (!record) {
      workspace.hidden = true;
      status.textContent = 'No fuel plan loaded. Generate and import the matching SimBrief OFP.';
    } else if (!matchesProfile(record.plan)) {
      workspace.hidden = true;
      status.textContent = 'Saved plan is ' + (record.plan.aircraft || 'unknown aircraft') + '. Select Auto to view it, or load a matching ' + profile.value + ' OFP. Saved data is retained until a new plan is loaded.';
    } else {
      renderPlan();
      status.textContent = (record.plan.flight || 'Flight') + ' · ' + (record.plan.aircraft || 'Aircraft not specified') + ' · ' + record.plan.units + ' — saved fuel monitor restored.';
    }
  }
  record = readStored();
  profile.addEventListener('change', showSelectedProfile);
  showSelectedProfile();
})();
