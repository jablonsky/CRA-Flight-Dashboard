const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  fuelPlan, analyseFuel, durationSeconds, timeVarianceMinutes,
  utcClock, addUtcMinutes, clockDifferenceMinutes, punctualityStatus,
} = require('./fuel-model.js');

const raw = {
  params: { units: 'kgs', time_generated: '2026-12-13T10:00:00Z' },
  general: { icao_airline: 'CRA', flight_number: '101' },
  origin: { icao_code: 'EGLL' }, destination: { icao_code: 'EDDV' }, aircraft: { icaocode: 'A320' },
  fuel: { plan_ramp: '07000', plan_takeoff: '06750', plan_landing: '03200', reserve: '01200', alternate_burn: '00600', min_takeoff: '06100' },
  times: {
    est_time_enroute: '01:30:00', taxi_in: '00:08:00',
    est_out: '2026-12-13T23:35:00Z', est_off: '2026-12-13T23:50:00Z',
    est_on: '2026-12-14T01:20:00Z', est_in: '2026-12-14T01:28:00Z',
  },
  navlog: [
    { ident: 'TOC', stage: 'CLB', fuel_plan_onboard: '05800', fuel_min_onboard: '05000', time_total: '00:20:00' },
    { ident: 'REDFA', stage: 'CRZ', fuel_plan_onboard: '04500', fuel_min_onboard: '03700', time_total: '00:55:00' },
    { ident: 'TOD', stage: 'DSC', fuel_plan_onboard: '03700', fuel_min_onboard: '02900', time_total: '01:15:00' },
  ],
};

test('SimBrief fuel and navlog fields become monitoring checkpoints', () => {
  const plan = fuelPlan(raw);
  assert.equal(plan.flight, 'CRA101');
  assert.equal(plan.units, 'kg');
  assert.equal(plan.referenceMinimum, 1800);
  assert.deepEqual(plan.checkpoints.map(point => point.label), ['Engine start / block', 'After taxi / takeoff', 'TOC', 'REDFA', 'TOD', 'Arrival / landing']);
  assert.equal(plan.checkpoints[2].plannedElapsedSeconds, 1200);
  assert.equal(plan.checkpoints[2].plannedUtc, '00:10');
  assert.equal(plan.plannedInUtc, '01:28');
});

test('actual fuel is compared with plan and projected to landing', () => {
  const plan = fuelPlan(raw);
  const entries = {
    block: { actualFuel: '7000' }, takeoff: { actualFuel: '6700', actualTime: '23:50' },
    'fix-0-toc': { actualFuel: '5650', actualTime: '00:12' },
  };
  const result = analyseFuel(plan, entries);
  assert.equal(result.recordedCount, 3);
  assert.equal(result.latest.deviation, -150);
  assert.equal(result.latest.projectedLanding, 3050);
  assert.equal(result.latest.actualBurn, 1050);
  assert.equal(result.latest.timeVariance, 2);
  assert.equal(result.projectedLandingUtc, '01:22');
  assert.equal(result.projectedInUtc, '01:30');
  assert.equal(result.timeLevel, 'good');
  assert.equal(result.timeStatus, 'On time');
  assert.match(result.message, /150 kg below plan/);
  assert.match(result.timeMessage, /2 min late/);
});

test('time parsing handles midnight and invalid plans are rejected', () => {
  assert.equal(durationSeconds('01:02:30'), 3750);
  assert.equal(timeVarianceMinutes('23:50', '00:20', 1500), 5);
  assert.equal(utcClock('2026-12-13T23:50:00Z'), '23:50');
  assert.equal(addUtcMinutes('23:50', 30), '00:20');
  assert.equal(clockDifferenceMinutes('00:05', '23:58'), 7);
  assert.deepEqual(punctualityStatus(-16), { category: 'early', label: 'Very early — check stand availability' });
  assert.deepEqual(punctualityStatus(-8), { category: 'good', label: 'Ahead of schedule' });
  assert.deepEqual(punctualityStatus(14), { category: 'good', label: 'On time' });
  assert.deepEqual(punctualityStatus(15), { category: 'caution', label: 'Delayed' });
  assert.deepEqual(punctualityStatus(30), { category: 'danger', label: 'Significantly delayed' });
  assert.throws(() => fuelPlan({ origin: {}, destination: {} }), /usable flight plan/);
});
