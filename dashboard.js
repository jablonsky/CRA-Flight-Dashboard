(function () {
  'use strict';

  const byId = id => document.getElementById(id);
  const { items, storageKey, normalise, simbriefUrl, readSimbriefPlan } = window.CraModel;
  const { keys, dashboardState } = window.CraDashboardModel;
  const { analyseFuel } = window.CraFuelModel;

  function read(key) {
    try { return JSON.parse(window.localStorage.getItem(key)); } catch { return undefined; }
  }

  let sessionPlan;

  function dateTime(value) {
    if (!value) return '';
    const date = new Date(value);
    return Number.isNaN(date.valueOf()) ? '' : date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  }

  function set(id, value, fallback = '—') {
    byId(id).textContent = value || fallback;
  }

  function render() {
    let portal;
    let portalRaw;
    try { portalRaw = window.localStorage.getItem(storageKey); portal = normalise(portalRaw); }
    catch {
      portal = normalise(null);
      byId('dashboard-storage-warning').textContent = 'Browser storage is unavailable, so the Dashboard cannot restore saved flight data.';
      byId('dashboard-storage-warning').hidden = false;
    }
    const view = dashboardState({
      portal, checklistTotal: items.length, plan: sessionPlan, preferPlan: Boolean(sessionPlan),
      briefingGenerated: read(keys.briefingGenerated), performance: read(keys.performance), fuelMonitor: read(keys.fuelMonitor),
    });
    const savedSources = [portalRaw && 'briefing/checklist', sessionPlan && 'direct SimBrief plan'].filter(Boolean);
    byId('dashboard-storage-status').textContent = savedSources.length
      ? 'Data available: ' + savedSources.join(' · ')
      : 'No flight data is loaded on this Dashboard.';
    const flight = view.currentFlight;
    set('dashboard-flight-number', flight.flight, 'Flight not loaded');
    set('dashboard-airports', (flight.departure || '—') + ' → ' + (flight.arrival || '—'));
    set('dashboard-departure', [flight.departure, flight.departureRunway && 'RWY ' + flight.departureRunway, flight.sid].filter(Boolean).join(' · '));
    set('dashboard-arrival', [flight.arrival, flight.arrivalRunway && 'RWY ' + flight.arrivalRunway, flight.star].filter(Boolean).join(' · '));
    set('dashboard-cruise', flight.cruiseLevel);
    set('dashboard-route', flight.route, 'No route loaded.');

    if (view.ofpReady) {
      set('dashboard-ofp-status', 'OFP loaded');
      set('dashboard-ofp-detail', 'Loaded ' + (dateTime(view.plan.loadedAt) || 'for the current session'));
    } else if (view.planImported) {
      set('dashboard-ofp-status', 'SimBrief imported');
      set('dashboard-ofp-detail', 'Flight data is available; load the formatted OFP when ready.');
    } else {
      set('dashboard-ofp-status', 'Not loaded');
      set('dashboard-ofp-detail', 'Import a plan or load the latest SimBrief OFP.');
    }

    if (view.briefingReady) {
      set('dashboard-briefing-status', 'Briefing ready');
      set('dashboard-briefing-detail', view.briefingFields + ' fields · generated ' + (dateTime(view.briefingGenerated.generatedAt) || 'recently'));
    } else {
      set('dashboard-briefing-status', view.briefingFields ? 'Needs generation' : 'Not started');
      set('dashboard-briefing-detail', view.briefingFields ? view.briefingFields + ' fields entered or changed.' : 'No briefing details are saved.');
    }

    set('dashboard-checklist-status', view.checklistPercent + '% complete');
    set('dashboard-checklist-detail', view.checked + ' of ' + view.checklistTotal + ' checks complete');
    byId('dashboard-checklist-progress').max = Math.max(1, view.checklistTotal);
    byId('dashboard-checklist-progress').value = view.checked;

    if (view.performanceReady) {
      const performance = view.performance;
      set('dashboard-performance-status', Number(performance.distance).toFixed(1) + ' NM to TOD');
      set('dashboard-performance-detail', '−' + Number(performance.angle).toFixed(2) + '° · −' + Math.round(performance.verticalSpeed).toLocaleString() + ' ft/min');
    } else {
      set('dashboard-performance-status', 'Not calculated');
      set('dashboard-performance-detail', 'No current descent estimate is saved.');
    }

    if (view.fuelReady) {
      const fuelAnalysis = analyseFuel(view.fuelMonitor.plan, view.fuelMonitor.entries || {});
      if (fuelAnalysis.latest) {
        const deviation = fuelAnalysis.latest.deviation;
        set('dashboard-fuel-status', fuelAnalysis.latest.label);
        set('dashboard-fuel-detail', (deviation > 0 ? '+' : '') + Math.round(deviation).toLocaleString() + ' ' + view.fuelMonitor.plan.units + ' versus plan');
      } else {
        set('dashboard-fuel-status', 'Plan ready');
        set('dashboard-fuel-detail', view.fuelMonitor.plan.checkpoints.length + ' checkpoints · no actual fuel recorded yet');
      }
    } else {
      set('dashboard-fuel-status', 'Not loaded');
      set('dashboard-fuel-detail', 'Load the current SimBrief fuel plan.');
    }

    set('dashboard-next-title', view.nextAction.label);
    set('dashboard-next-detail', view.nextAction.detail);
    byId('dashboard-next-link').href = view.nextAction.href;
    byId('dashboard-next-link').textContent = view.nextAction.label;
  }

  byId('dashboard-date').textContent = new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const simbriefForm = byId('dashboard-simbrief-form');
  const simbriefIdentity = byId('dashboard-simbrief-identity');
  const simbriefButton = byId('dashboard-simbrief-load');
  const simbriefStatus = byId('dashboard-simbrief-status');

  simbriefForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (simbriefButton.disabled) return;
    const identity = simbriefIdentity.value.trim();
    if (!identity) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    simbriefButton.disabled = true;
    simbriefIdentity.readOnly = true;
    simbriefStatus.textContent = 'Loading the latest SimBrief plan…';
    try {
      const response = await fetch(simbriefUrl(identity), {
        signal: controller.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      });
      if (response.status === 400) throw new Error('No generated SimBrief plan was found for this identity.');
      if (!response.ok) throw new Error('SimBrief is temporarily unavailable.');
      const imported = readSimbriefPlan(await response.json());
      sessionPlan = { ...imported, arrivalRunway: imported.runway || '' };
      render();
      simbriefStatus.textContent = [sessionPlan.flight, sessionPlan.departure + ' → ' + sessionPlan.arrival, 'loaded for this Dashboard visit'].filter(Boolean).join(' · ') + '.';
    } catch (error) {
      simbriefStatus.textContent = controller.signal.aborted ? 'SimBrief did not respond in time. Try again.'
        : error instanceof TypeError ? 'Could not connect to SimBrief. Check your internet connection.' : error.message;
    } finally {
      window.clearTimeout(timeout);
      simbriefButton.disabled = false;
      simbriefIdentity.readOnly = false;
    }
  });

  render();
  window.addEventListener('pageshow', render);
  window.addEventListener('storage', render);
})();
