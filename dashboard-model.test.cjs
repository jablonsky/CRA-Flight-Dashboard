const { test } = require('node:test');
const assert = require('node:assert/strict');
const { dashboardState } = require('./dashboard-model.js');

test('an empty dashboard starts with SimBrief import', () => {
  const state = dashboardState({ portal: { checked: [], briefing: {} }, checklistTotal: 10 });
  assert.equal(state.hasFlight, false);
  assert.equal(state.nextAction.href, 'index.html#briefing');
});

test('briefing values override plan metadata and checklist progress is calculated', () => {
  const state = dashboardState({
    portal: { checked: ['a', 'b'], briefing: { flight: 'CRA101', departure: 'EGLL', arrival: 'EDDV', runway: '09L' } },
    plan: { flight: 'OLD1', departure: 'EGKK', arrival: 'EHAM', ofpLoaded: true },
    briefingGenerated: { generatedAt: '2026-12-13T10:00:00Z' },
    performance: { flight: 'CRA101', distance: 80 },
    fuelMonitor: { plan: { flight: 'CRA101' }, entries: { block: { actualFuel: '7000' } } }, checklistTotal: 4,
  });
  assert.equal(state.currentFlight.flight, 'CRA101');
  assert.equal(state.currentFlight.departure, 'EGLL');
  assert.equal(state.currentFlight.arrivalRunway, '09L');
  assert.equal(state.checklistPercent, 50);
  assert.equal(state.nextAction.href, 'index.html#checklist');
});

test('next action follows the preparation sequence', () => {
  const base = { portal: { checked: [], briefing: { flight: 'CRA204' } }, checklistTotal: 2 };
  assert.equal(dashboardState(base).nextAction.label, 'Generate the briefing');
  assert.equal(dashboardState({ ...base, briefingGenerated: { generatedAt: 'now' } }).nextAction.href, 'flight-plan.html');
  assert.equal(dashboardState({ ...base, briefingGenerated: { generatedAt: 'now' }, plan: { ofpLoaded: true } }).nextAction.href, 'performance.html');
  const withPerformance = { ...base, briefingGenerated: { generatedAt: 'now' }, plan: { ofpLoaded: true }, performance: { flight: 'CRA204' } };
  assert.equal(dashboardState(withPerformance).nextAction.href, 'fuel-monitor.html');
  assert.equal(dashboardState({ ...withPerformance, fuelMonitor: { plan: { flight: 'CRA204' }, entries: {} } }).nextAction.label, 'Record the first fuel checkpoint');
});

test('performance from a different named flight is not shown as current', () => {
  const state = dashboardState({
    portal: { checked: [], briefing: { flight: 'CRA301' } }, checklistTotal: 1,
    briefingGenerated: { generatedAt: 'now' }, plan: { ofpLoaded: true },
    performance: { flight: 'CRA999', distance: 55 },
  });
  assert.equal(state.performanceReady, false);
  assert.equal(state.nextAction.href, 'performance.html');
});

test('a directly imported dashboard plan can override an older saved briefing', () => {
  const state = dashboardState({
    portal: { checked: [], briefing: { flight: 'OLD101', departure: 'EGKK', arrival: 'EHAM' } },
    plan: { flight: 'CRA202', departure: 'EGLL', arrival: 'EDDV', arrivalRunway: '09L' },
    preferPlan: true, checklistTotal: 1,
  });
  assert.equal(state.currentFlight.flight, 'CRA202');
  assert.equal(state.currentFlight.departure, 'EGLL');
  assert.equal(state.currentFlight.arrivalRunway, '09L');
});
