const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildFuelReport, escapeHtml } = require('./fuel-report.js');

const plan = {
  flight: 'CRA101', departure: 'EGLL', arrival: 'EDDV', aircraft: 'A320', units: 'kg',
  planRamp: 7000, planLanding: 3200, referenceMinimum: 1800,
  plannedTakeoffUtc: '23:50', plannedInUtc: '01:28',
};

const row = {
  label: 'TOC', phase: 'CLB', plannedFuel: 5800, minimumFuel: 5000, actualFuel: 5650,
  deviation: -150, plannedUtc: '00:10', actualTime: '00:12', timeVariance: 2,
  note: '<check winds>', projectedLanding: 3050,
};

const analysis = {
  rows: [row], recordedCount: 1, timeRecordedCount: 1, latest: row, latestTime: row,
  projectedLandingUtc: '01:22', projectedInUtc: '01:30', margin: 1250,
  message: '150 kg below plan.', timeMessage: 'TOC is 2 min late.',
};

test('report contains flight data, recorded trends, charts and print control', () => {
  const report = buildFuelReport({
    plan, analysis, generatedAt: new Date('2026-12-14T12:30:00Z'),
    fuelChartSvg: '<svg><title>Fuel</title></svg>',
    timeChartSvg: '<svg><title>Time</title></svg>',
  });
  assert.match(report, /CRA101/);
  assert.match(report, /EGLL → EDDV/);
  assert.match(report, /150 kg below plan/);
  assert.match(report, /2 min late/);
  assert.match(report, /Print \/ Save as PDF/);
  assert.match(report, /<svg><title>Fuel<\/title><\/svg>/);
  assert.match(report, /&lt;check winds&gt;/);
});

test('user-supplied text is escaped and invalid chart markup is rejected', () => {
  assert.equal(escapeHtml('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
  const report = buildFuelReport({ plan, analysis, fuelChartSvg: '<script>alert(1)</script>', timeChartSvg: '' });
  assert.doesNotMatch(report, /<script>alert/);
  assert.match(report, /Fuel chart is not available/);
});
