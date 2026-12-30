const { test } = require('node:test');
const assert = require('node:assert/strict');
const { phases, groups, items, normalise, clearPhase, briefingText } = require('./model.js');

test('12 consolidated phases have unique item and briefing IDs', () => {
  assert.equal(phases.length, 12);
  assert.equal(new Set(items.map(item => item.id)).size, items.length);
  assert.ok(items.every(item => item.challenge && item.response));
  const fields = groups.flatMap(([, fields]) => fields.map(([id]) => id));
  assert.equal(new Set(fields).size, fields.length);
});

test('corrupt data loads blank; valid progress and briefing data round-trip', () => {
  assert.deepEqual(normalise('not json'), { checked: [], briefing: {} });
  const id = items[0].id;
  assert.deepEqual(normalise(JSON.stringify({
    checked: [id, id, 'unknown'], briefing: { arrival: 'EHAM', runwayCondition: 'unsupported', autoland: 'No' },
  })), { checked: [id], briefing: { arrival: 'EHAM', autoland: 'No' } });
});

test('resetting one phase leaves another phase intact', () => {
  const first = phases[0].items.map(item => item.id);
  const second = phases[1].items[0].id;
  assert.deepEqual(clearPhase([...first, second], phases[0].id), [second]);
});

test('generated briefing includes only populated fields, with units and user-entered values', () => {
  assert.equal(briefingText({ runway: '  ' }), '');
  const output = briefingText({ arrival: 'EHAM', dh: '200', missed: 'Follow simulator chart' });
  assert.match(output, /Arrival airport \(ICAO\): EHAM/);
  assert.match(output, /Decision height \(ft AGL\): 200/);
  assert.match(output, /Missed approach: Follow simulator chart/);
  assert.doesNotMatch(output, /QNH|Autoland/);
  assert.doesNotMatch(briefingText({ dh: '200' }), /TAKEOFF & DEPARTURE|CLIMB, CRUISE & DESCENT/);
});

test('one briefing prints each populated phase in flight order with separate runways', () => {
  const text = briefingText({
    departureRunway: '27L', v1: '135', cruiseLevel: 'FL350',
    descentPlan: 'Review the arrival constraints', runway: '18R', autoland: 'No',
  });
  assert.match(text, /^CROWN & ROSE AIRWAYS — FULL FLIGHT BRIEFING/);
  assert.match(text, /TAKEOFF & DEPARTURE[\s\S]*Departure runway: 27L[\s\S]*V1 \(kt\): 135[\s\S]*CLIMB, CRUISE & DESCENT[\s\S]*FL350[\s\S]*APPROACH & LANDING[\s\S]*Arrival runway: 18R/);
});

test('existing approach fields and checklist progress survive the briefing update', () => {
  const saved = {
    checked: [items[0].id],
    briefing: { runway: '18R', qnh: '1012 hPa', dh: '200', autoland: 'No', taxi: 'Via A', route: 'DCT REDFA' },
  };
  assert.deepEqual(normalise(JSON.stringify(saved)), saved);
});

const { simbriefUrl, readSimbriefPlan } = require('./model.js');

test('SimBrief lookup distinguishes a Pilot ID from an Alias and encodes it', () => {
  assert.equal(simbriefUrl(' 123456 ').searchParams.get('userid'), '123456');
  const url = simbriefUrl('Rose & Crown');
  assert.equal(url.origin, 'https://www.simbrief.com');
  assert.equal(url.searchParams.get('username'), 'Rose & Crown');
  assert.equal(url.searchParams.get('json'), 'v2');
  assert.throws(() => simbriefUrl(' '), /Enter a Navigraph Alias/);
});

test('SimBrief maps route and arrival details without inferring briefing values', () => {
  const imported = readSimbriefPlan({
    origin: { icao_code: 'EGLL' }, destination: { icao_code: 'EHAM', plan_rwy: '18R', elevation: '-11' },
    general: { icao_airline: 'CRA', flight_number: '204', route: 'DCT REDFA DCT', star_ident: 'REDFA1A', star_trans: 'NONE' },
    alternate: [{ icao_code: 'EHRD' }], params: { units: 'kgs' }, fuel: { plan_landing: '03825' },
  });
  assert.deepEqual(imported, {
    flight: 'CRA204', departure: 'EGLL', arrival: 'EHAM', route: 'DCT REDFA DCT', runway: '18R',
    star: 'REDFA1A', elevation: '-11', alternate: 'EHRD', fuel: '3825 kg',
  });
  assert.match(briefingText(imported), /Planned route: DCT REDFA DCT/);
  assert.deepEqual(normalise(JSON.stringify({ briefing: imported })).briefing, imported);
});

test('SimBrief rejects unusable plans and leaves unprovided fields out', () => {
  assert.throws(() => readSimbriefPlan({ fetch: { status: 'Error: Unknown UserID' } }), /usable plan/);
  assert.deepEqual(readSimbriefPlan({
    origin: { icao_code: 'egll' }, destination: { icao_code: 'egph', plan_rwy: '00' },
    atc: { callsign: 'CRA19' }, fuel: { plan_landing: 2000 }, params: { units: 'unknown' },
  }), { flight: 'CRA19', departure: 'EGLL', arrival: 'EGPH' });
});

test('SimBrief imports planned departure runway and SID without changing the separate arrival runway', () => {
  const plan = {
    origin: { icao_code: 'EGLL', plan_rwy: ' 27l ' },
    destination: { icao_code: 'EBBR', plan_rwy: '25L' },
    general: { route: 'DET2G DET Q70 KOK KOK9A', sid_ident: 'DET2G', sid_trans: 'NONE' },
  };
  const values = readSimbriefPlan(plan);
  assert.equal(values.departureRunway, '27L');
  assert.equal(values.sid, 'DET2G');
  assert.equal(values.runway, '25L');
  assert.equal(values.initialAltitude, undefined);
  const generated = briefingText(values);
  assert.match(generated, /Departure runway: 27L/);
  assert.match(generated, /SID \/ transition: DET2G/);
  assert.equal(readSimbriefPlan({ ...plan, general: { sid_ident: 'DET2G', sid_trans: 'DET' } }).sid, 'DET2G / DET');
});

test('SimBrief does not guess a departure runway or SID from route text', () => {
  const values = readSimbriefPlan({
    origin: { icao_code: 'EGLL', plan_rwy: '00' },
    destination: { icao_code: 'EBBR' },
    general: { route: 'DET2G DET Q70 KOK KOK9A', sid_ident: 'none', sid_trans: 'DET' },
  });
  assert.equal(values.departureRunway, undefined);
  assert.equal(values.sid, undefined);
  assert.equal(values.route, 'DET2G DET Q70 KOK KOK9A');
});

test('SimBrief imports the planned initial cruise altitude as a flight level', () => {
  const plan = { origin: { icao_code: 'EGLL' }, destination: { icao_code: 'EBBR' } };
  for (const [altitude, level] of [[35000, 'FL350'], ['35,000', 'FL350'], ['09000', 'FL090']]) {
    const values = readSimbriefPlan({ ...plan, general: { initial_altitude: altitude } });
    assert.equal(values.cruiseLevel, level);
    assert.equal(values.initialAltitude, undefined);
    assert.ok(briefingText(values).includes('Planned cruise flight level: ' + level));
  }
});

test('missing or unusable SimBrief cruise altitude leaves a manual flight level untouched', () => {
  const plan = { origin: { icao_code: 'EGLL' }, destination: { icao_code: 'EBBR' } };
  const previous = { cruiseLevel: 'FL210' };
  const { weatherUpdates } = require('./model.js');
  for (const altitude of [undefined, 'N/A', 0, 350, '35001']) {
    const values = readSimbriefPlan({ ...plan, general: { initial_altitude: altitude } });
    assert.equal(values.cruiseLevel, undefined);
    assert.equal({ ...previous, ...weatherUpdates(values, previous) }.cruiseLevel, 'FL210');
  }
});

test('auto-advance skips completed phases, wraps if needed, and stops when all are done', () => {
  const { nextIncompletePhase } = require('./model.js');
  const checked = new Set(phases.slice(0, 2).flatMap(phase => phase.items.map(item => item.id)));
  assert.equal(nextIncompletePhase(phases[0].id, checked).id, phases[2].id);
  const all = new Set(items.map(item => item.id));
  assert.equal(nextIncompletePhase(phases.at(-1).id, all), undefined);
  all.delete(phases[0].items[0].id);
  assert.equal(nextIncompletePhase(phases.at(-1).id, all).id, phases[0].id);
});

test('SimBrief import matches airport weather, includes forecast and reports observation values', () => {
  const { reportIssue } = require('./model.js');
  const metar = 'METAR EHAM 070020Z 24015G26KT 190V270 4500 -RA SCT008 BKN015 OVC028 07/05 Q1009 TEMPO 1200';
  const data = readSimbriefPlan({
    origin: { icao_code: 'EGLL', metar: 'EGLL 070020Z 22009KT 9999 OVC030 08/06 Q1012' },
    destination: { icao_code: 'EHAM', metar: 'EGLL 070020Z 22009KT 9999 Q1012' },
    alternate: [{ icao_code: 'EHRD' }, { icao_code: 'EBBR' }],
    weather: {
      dest_metar: metar, dest_taf: 'TAF AMD EHAM 070000Z 0700/0806 24014KT 9999 BKN022',
      altn_metar: ['EBBR 070020Z 00000KT CAVOK Q1013', 'EHRD 070025Z VRB02KT CAVOK Q1010'],
    },
  });
  assert.equal(data.arrivalMetar, metar);
  assert.equal(reportIssue(metar), 'Issued day 07 at 00:20 UTC');
  assert.match(data.arrivalTaf, /0700\/0806/);
  assert.match(data.departureMetar, /^EGLL/);
  assert.match(data.alternateMetar, /^EHRD.*\n\nEBBR/s);
  assert.equal(data.wind, '240° at 15, gusting 26 kt');
  assert.equal(data.visibility, '4500 m');
  assert.equal(data.ceiling, '1500 ft AGL (BKN)');
  assert.equal(data.qnh, '1009 hPa');
  assert.equal(data.atis, undefined);
  assert.match(briefingText(data), /SIMBRIEF WEATHER SNAPSHOT — NOT LIVE/);
  assert.deepEqual(normalise(JSON.stringify({ briefing: data })).briefing, data);
});

test('arrival METAR handles variable wind, US units and unknown layers without using forecast data', () => {
  const read = (metar, taf) => readSimbriefPlan({
    origin: { icao_code: 'KLAX' }, destination: { icao_code: 'KSFO', metar, taf },
  });
  const v = read('KSFO 070056Z AUTO VRB06KT 1 1/2SM VV003 10/09 A2992 RMK BKN001');
  assert.equal(v.wind, 'Variable at 6 kt');
  assert.equal(v.visibility, '1 1/2 SM');
  assert.equal(v.ceiling, '300 ft AGL (vertical visibility)');
  assert.equal(v.qnh, '29.92 inHg');
  const cavok = read('KSFO 070056Z 00000KT CAVOK Q1013');
  assert.equal(cavok.wind, 'Calm');
  assert.equal(cavok.visibility, '10 km or more');
  assert.equal(cavok.ceiling, undefined);
  assert.equal(read('KSFO 070056Z 00000KT 9999 BKN/// OVC050').ceiling, undefined);
  const onlyForecast = read('KSFO 070056Z NIL=', 'TAF KSFO 070000Z 0700/0806 09006KT 5SM BKN022');
  assert.equal(onlyForecast.arrivalMetar, undefined);
  assert.equal(onlyForecast.wind, undefined);
  assert.match(onlyForecast.arrivalTaf, /^TAF/);
});

test('weather preview clears stale reports and unchanged derived fields but retains manual values', () => {
  const { weatherUpdates } = require('./model.js');
  const previous = { arrivalMetar: 'EHAM 070056Z 00000KT CAVOK Q1013', arrivalTaf: 'Old report',
    wind: 'Calm', visibility: '10 km or more', qnh: '1014 hPa', atis: 'B' };
  assert.deepEqual(weatherUpdates({ arrival: 'EGPH' }, previous),
    { arrival: 'EGPH', arrivalMetar: '', arrivalTaf: '', wind: '', visibility: '' });
});
