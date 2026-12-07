const { test } = require('node:test');
const assert = require('node:assert/strict');
const { phases, groups, items, normalise, clearPhase, briefingText } = require('./model.js');

test('11 phases with unique item and briefing IDs', () => {
  assert.equal(phases.length, 11);
  assert.equal(new Set(items.map(item => item.id)).size, items.length);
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

test('auto-advance skips completed phases, wraps if needed, and stops when all are done', () => {
  const { nextIncompletePhase } = require('./model.js');
  const checked = new Set(phases.slice(0, 2).flatMap(phase => phase.items.map(item => item.id)));
  assert.equal(nextIncompletePhase(phases[0].id, checked).id, phases[2].id);
  const all = new Set(items.map(item => item.id));
  assert.equal(nextIncompletePhase(phases.at(-1).id, all), undefined);
  all.delete(phases[0].items[0].id);
  assert.equal(nextIncompletePhase(phases.at(-1).id, all).id, phases[0].id);
});
