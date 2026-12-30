(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CraFuelReport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const formatter = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
  }

  function fuel(value, unit) {
    return value == null || !Number.isFinite(Number(value))
      ? '—' : formatter.format(Math.round(Number(value))) + ' ' + unit;
  }

  function signedFuel(value, unit) {
    if (!Number.isFinite(value)) return '—';
    return (value > 0 ? '+' : '') + fuel(value, unit);
  }

  function variance(value) {
    if (!Number.isFinite(value)) return '—';
    if (value === 0) return 'On time';
    return Math.abs(Math.round(value)) + ' min ' + (value < 0 ? 'early' : 'late');
  }

  function safeSvg(value, label) {
    const svg = String(value || '').trim();
    return /^<svg\b/i.test(svg) ? svg : '<p class="empty">' + escapeHtml(label) + ' is not available.</p>';
  }

  function metric(label, value) {
    return '<div class="metric"><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(value) + '</strong></div>';
  }

  function buildFuelReport(options) {
    const { plan, analysis, fuelChartSvg, timeChartSvg } = options;
    if (!plan || !analysis) throw new Error('A loaded fuel plan is required to create a report.');
    const unit = plan.units || '';
    const generatedAt = options.generatedAt instanceof Date ? options.generatedAt : new Date(options.generatedAt || Date.now());
    const generatedLabel = generatedAt.toLocaleString('en-GB', {
      dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
    }) + ' UTC';
    const rows = analysis.rows.map(row => '<tr>' + [
      row.label, row.phase, fuel(row.plannedFuel, unit), fuel(row.minimumFuel, unit), fuel(row.actualFuel, unit),
      signedFuel(row.deviation, unit), row.plannedUtc || '—', row.actualTime || '—', variance(row.timeVariance), row.note || '—',
    ].map((value, index) => '<' + (index === 0 ? 'th scope="row"' : 'td') + '>' + escapeHtml(value) + '</' + (index === 0 ? 'th' : 'td') + '>').join('') + '</tr>').join('');
    const route = [plan.departure, plan.arrival].filter(Boolean).join(' → ') || '—';
    const title = [plan.flight, plan.departure && plan.arrival ? plan.departure + '-' + plan.arrival : '', 'Flight report'].filter(Boolean).join(' · ');

    return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escapeHtml(title) + '</title>' +
      '<style>' +
      ':root{color-scheme:light;--ink:#271722;--muted:#6f5b68;--rose:#a9235b;--soft:#f8eef3;--line:#dbc6d1;--good:#167343;--warn:#a04d16}' +
      '*{box-sizing:border-box}body{margin:0;background:#eee8eb;color:var(--ink);font:14px/1.45 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}' +
      '.report{max-width:1120px;margin:24px auto;padding:34px;background:#fff;box-shadow:0 6px 28px #2c152229}' +
      '.toolbar{display:flex;justify-content:flex-end;gap:8px;margin:0 auto 12px;max-width:1120px}.toolbar button{border:0;border-radius:5px;padding:10px 16px;background:var(--rose);color:#fff;font-weight:700;cursor:pointer}' +
      '.brand{color:var(--rose);font-size:12px;font-weight:800;letter-spacing:.13em;text-transform:uppercase}.report-head{display:flex;justify-content:space-between;gap:20px;padding-bottom:18px;border-bottom:3px solid var(--rose)}' +
      'h1{margin:4px 0 2px;font:800 30px/1.15 Georgia,serif}h2{margin:0 0 12px;font-size:18px}.meta{text-align:right;color:var(--muted)}' +
      '.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:18px 0}.metric{padding:11px;border:1px solid var(--line);border-radius:7px;background:var(--soft)}.metric span{display:block;color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.06em}.metric strong{display:block;margin-top:3px;font-size:15px}' +
      '.assessment{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:18px 0}.card{break-inside:avoid;padding:15px;border:1px solid var(--line);border-left:4px solid var(--rose);border-radius:7px}.card p{margin:4px 0;color:var(--muted)}.card dl{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin:12px 0 0}.card dl div{padding:7px;background:var(--soft);border-radius:5px}.card dt{color:var(--muted);font-size:10px;text-transform:uppercase}.card dd{margin:2px 0 0;font-weight:750}' +
      '.charts{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:22px 0}.chart{break-inside:avoid;padding:13px;border:1px solid var(--line);border-radius:7px}.chart svg{display:block;width:100%;height:auto;background:#180f16;border-radius:5px}.chart .empty{color:var(--muted)}' +
      '.fuel-grid-line{stroke:#654257;stroke-width:1}.fuel-axis-label,.fuel-axis-title{fill:#d4bdca;font:12px system-ui,sans-serif}.fuel-axis-title{font-weight:650}.fuel-plan-line,.fuel-actual-line,.fuel-min-line{fill:none;stroke-linejoin:round;stroke-linecap:round}.fuel-plan-line{stroke:#ff78ae;stroke-width:3}.fuel-actual-line{stroke:#78d69b;stroke-width:3}.fuel-min-line{stroke:#c5a6b7;stroke-width:2;stroke-dasharray:7 5}.fuel-actual-point{fill:#78d69b;stroke:#180f16;stroke-width:2}.fuel-deviation-negative{stroke:#ff78ae;stroke-width:3;opacity:.7}.fuel-deviation-positive{stroke:#78d69b;stroke-width:3;opacity:.65}' +
      '.time-zone-early{fill:#67b9ff18}.time-zone-on-time{fill:#78d69b18}.time-zone-delay{fill:#f3c96918}.time-zone-danger{fill:#ff92bd1c}.time-zero-line{stroke:#78d69b;stroke-width:2;stroke-dasharray:7 5}.time-progress-line{fill:none;stroke:#ff78ae;stroke-width:3;stroke-linejoin:round;stroke-linecap:round}.time-progress-point{fill:#ff78ae;stroke:#180f16;stroke-width:2}.time-progress-point.is-early{fill:#67b9ff}.time-progress-point.is-good{fill:#78d69b}.time-progress-point.is-caution{fill:#f3c969}.time-progress-point.is-danger{fill:#ff78ae}.time-direction-label{fill:#d4bdca;font:700 10px system-ui,sans-serif;letter-spacing:.08em}' +
      '.table-wrap{overflow:hidden;border:1px solid var(--line);border-radius:7px}table{width:100%;border-collapse:collapse;font-size:11px}thead{background:var(--soft)}th,td{padding:7px 6px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}tbody th{font-weight:700}tbody tr:last-child>*{border-bottom:0}' +
      '.section-note{margin:-7px 0 10px;color:var(--muted)}.disclaimer{margin:18px 0 0;padding-top:12px;border-top:1px solid var(--line);color:var(--muted);font-size:11px}' +
      '@media(max-width:760px){.report{margin:0;padding:20px}.report-head{display:block}.meta{text-align:left;margin-top:8px}.summary{grid-template-columns:repeat(2,1fr)}.assessment,.charts{grid-template-columns:1fr}.card dl{grid-template-columns:1fr}.table-wrap{overflow:auto}}' +
      '@media print{@page{size:A4 landscape;margin:10mm}body{background:#fff;font-size:10px}.toolbar{display:none}.report{max-width:none;margin:0;padding:0;box-shadow:none}.report-head{padding-bottom:10px}.summary{margin:10px 0;gap:6px}.metric{padding:7px}.assessment,.charts{margin:10px 0;gap:7px}.card,.chart{padding:8px}h1{font-size:24px}h2{font-size:14px}th,td{padding:4px;font-size:8px}.disclaimer{margin-top:10px}}' +
      '</style></head><body>' +
      '<div class="toolbar"><button type="button" onclick="window.print()">Print / Save as PDF</button></div><main class="report">' +
      '<header class="report-head"><div><div class="brand">Crown &amp; Rose Airways · Flight Operations</div><h1>Fuel &amp; punctuality report</h1><div>' + escapeHtml(plan.flight || 'Flight') + ' · ' + escapeHtml(route) + '</div></div><div class="meta"><strong>' + escapeHtml(plan.aircraft || 'Aircraft not specified') + '</strong><br>Generated ' + escapeHtml(generatedLabel) + '<br>' + analysis.recordedCount + ' fuel and ' + analysis.timeRecordedCount + ' time checkpoints recorded</div></header>' +
      '<section class="summary" aria-label="Flight plan summary">' +
      metric('Flight', plan.flight || '—') + metric('Route', route) + metric('Aircraft', plan.aircraft || '—') + metric('Block fuel', fuel(plan.planRamp, unit)) +
      metric('Planned landing fuel', fuel(plan.planLanding, unit)) + metric('Alternate + reserve', fuel(plan.referenceMinimum, unit)) + metric('Planned takeoff', plan.plannedTakeoffUtc ? plan.plannedTakeoffUtc + ' UTC' : '—') + metric('Planned gate arrival', plan.plannedInUtc ? plan.plannedInUtc + ' UTC' : '—') + '</section>' +
      '<section class="assessment"><article class="card"><h2>Punctuality</h2><p>' + escapeHtml(analysis.timeMessage) + '</p><dl>' +
      '<div><dt>Latest variance</dt><dd>' + escapeHtml(variance(analysis.latestTime?.timeVariance)) + '</dd></div><div><dt>Projected landing</dt><dd>' + escapeHtml(analysis.projectedLandingUtc ? analysis.projectedLandingUtc + ' UTC' : '—') + '</dd></div><div><dt>Projected gate arrival</dt><dd>' + escapeHtml(analysis.projectedInUtc ? analysis.projectedInUtc + ' UTC' : '—') + '</dd></div></dl></article>' +
      '<article class="card"><h2>Fuel trend</h2><p>' + escapeHtml(analysis.message) + '</p><dl><div><dt>Latest deviation</dt><dd>' + escapeHtml(signedFuel(analysis.latest?.deviation, unit)) + '</dd></div><div><dt>Projected landing</dt><dd>' + escapeHtml(fuel(analysis.latest?.projectedLanding, unit)) + '</dd></div><div><dt>Reference margin</dt><dd>' + escapeHtml(signedFuel(analysis.margin, unit)) + '</dd></div></dl></article></section>' +
      '<section class="charts"><article class="chart"><h2>Fuel profile</h2>' + safeSvg(fuelChartSvg, 'Fuel chart') + '</article><article class="chart"><h2>Punctuality progress</h2>' + safeSvg(timeChartSvg, 'Punctuality chart') + '</article></section>' +
      '<section><h2>Checkpoint record</h2><p class="section-note">Planned flight data and all actual entries available when this report was generated.</p><div class="table-wrap"><table><thead><tr><th>Checkpoint</th><th>Phase</th><th>Planned</th><th>Minimum</th><th>Actual</th><th>Deviation</th><th>Planned UTC</th><th>Actual UTC</th><th>Time variance</th><th>Note</th></tr></thead><tbody>' + rows + '</tbody></table></div></section>' +
      '<p class="disclaimer"><strong>Simulator planning aid only.</strong> Projections assume the latest recorded variances continue. They do not model changing weather, routing, holding, configuration, ATC intervention or abnormal operation. Always use the simulator aircraft displays and current OFP.</p>' +
      '</main></body></html>';
  }

  return { buildFuelReport, escapeHtml };
});
