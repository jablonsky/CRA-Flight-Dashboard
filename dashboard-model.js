(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CraDashboardModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const keys = {
    plan: 'cra.dashboard.plan.v1',
    briefingGenerated: 'cra.dashboard.briefing-generated.v1',
    performance: 'cra.dashboard.performance.v1',
    fuelMonitor: 'cra.fuel-monitor.v1',
  };

  function text(value) {
    return value == null ? '' : String(value).trim();
  }

  function dashboardState(input) {
    const portal = input.portal || { checked: [], briefing: {} };
    const briefing = portal.briefing || {};
    const plan = input.plan || {};
    const current = (briefingKey, planKey = briefingKey) => input.preferPlan
      ? text(plan[planKey]) || text(briefing[briefingKey])
      : text(briefing[briefingKey]) || text(plan[planKey]);
    const currentFlight = {
      flight: current('flight'),
      departure: current('departure'),
      arrival: current('arrival'),
      departureRunway: current('departureRunway'),
      sid: current('sid'),
      arrivalRunway: current('runway', 'arrivalRunway'),
      star: current('star'),
      cruiseLevel: current('cruiseLevel'),
      route: current('route'),
    };
    const hasFlight = Boolean(currentFlight.flight || currentFlight.departure || currentFlight.arrival);
    const checked = new Set(Array.isArray(portal.checked) ? portal.checked : []).size;
    const checklistTotal = Math.max(0, Number(input.checklistTotal) || 0);
    const checklistPercent = checklistTotal ? Math.round(checked / checklistTotal * 100) : 0;
    const briefingFields = Object.values(briefing).filter(value => text(value)).length;
    const briefingReady = Boolean(input.briefingGenerated && briefingFields);
    const ofpReady = Boolean(input.plan && input.plan.ofpLoaded);
    const performanceMatches = !input.performance?.flight || !currentFlight.flight || input.performance.flight === currentFlight.flight;
    const performanceReady = Boolean(input.performance && performanceMatches);
    const fuelMatches = !input.fuelMonitor?.plan?.flight || !currentFlight.flight || input.fuelMonitor.plan.flight === currentFlight.flight;
    const fuelReady = Boolean(input.fuelMonitor?.plan && fuelMatches);
    const fuelRecorded = fuelReady && Object.values(input.fuelMonitor.entries || {}).some(entry => text(entry?.actualFuel));

    let nextAction;
    if (!hasFlight) nextAction = { label: 'Import a SimBrief plan', href: 'index.html#briefing', detail: 'Start by loading the current flight into the briefing.' };
    else if (!briefingReady) nextAction = { label: 'Generate the briefing', href: 'index.html#briefing', detail: 'Review the imported details and generate the current briefing.' };
    else if (!ofpReady) nextAction = { label: 'Load the operational flight plan', href: 'flight-plan.html', detail: 'Open the formatted SimBrief OFP for this flight.' };
    else if (!performanceReady) nextAction = { label: 'Calculate descent performance', href: 'performance.html', detail: 'Prepare a top-of-descent estimate for the arrival.' };
    else if (!fuelReady) nextAction = { label: 'Load the fuel monitoring plan', href: 'fuel-monitor.html', detail: 'Import the SimBrief fuelled navlog for checkpoint monitoring.' };
    else if (!fuelRecorded) nextAction = { label: 'Record the first fuel checkpoint', href: 'fuel-monitor.html', detail: 'Enter engine-start or block fuel to begin the trend.' };
    else if (checked < checklistTotal) nextAction = { label: 'Continue the in-flight checklist', href: 'index.html#checklist', detail: checked + ' of ' + checklistTotal + ' checks are complete.' };
    else nextAction = { label: 'Review the current flight', href: 'index.html#briefing', detail: 'The saved preparation items are complete.' };

    return {
      currentFlight, hasFlight, checked, checklistTotal, checklistPercent, briefingFields,
      briefingReady, ofpReady, planImported: Boolean(input.plan), performanceReady,
      performance: performanceReady ? input.performance : undefined,
      fuelReady, fuelRecorded, fuelMonitor: fuelReady ? input.fuelMonitor : undefined,
      plan: input.plan, briefingGenerated: input.briefingGenerated, nextAction,
    };
  }

  return { keys, dashboardState };
});
