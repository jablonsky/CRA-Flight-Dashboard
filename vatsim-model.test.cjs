const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('./vatsim-model.js');

const feed = {
  general: { update_timestamp: '2026-12-14T12:00:00Z', connected_clients: 2200 },
  facilities: [{ id: 4, long_name: 'Tower' }],
  controllers: [
    { callsign: 'EGLL_N_TWR', frequency: '118.500', facility: 4, text_atis: ['North tower'] },
    { callsign: 'LON_CTR', frequency: '127.825', facility: 4 }
  ],
  atis: [{ callsign: 'EGLL_ATIS', frequency: '128.075', atis_code: 'B', text_atis: ['EGLL INFO B'] }],
  pilots: [
    { callsign: 'CRA103', altitude: 18000, groundspeed: 320, flight_plan: { departure: 'ELLX', arrival: 'EGLL', aircraft_short: 'A320' } },
    { callsign: 'BAW1', altitude: 5000, groundspeed: 210, flight_plan: { departure: 'EGLL', arrival: 'EDDF', aircraft_short: 'A20N' } }
  ],
  prefiles: [{ callsign: 'CRA104', flight_plan: { departure: 'EGLL', arrival: 'ELLX' } }]
};

test('filters local controllers, ATIS and route traffic', () => {
  const result = model.summarise(feed, { departure: 'ellx', arrival: 'egll', callsign: 'cra103' }, [
    { id: 'EGLL', metar: 'EGLL 141150Z 24012KT' }, { id: 'ELLX', metar: 'ELLX 141150Z 22008KT' }
  ]);
  assert.equal(result.airports[1].controllers.length, 1);
  assert.equal(result.airports[1].controllers[0].callsign, 'EGLL_N_TWR');
  assert.equal(result.airports[1].atis[0].code, 'B');
  assert.equal(result.airports[0].metar, 'ELLX 141150Z 22008KT');
  assert.equal(result.traffic.length, 2);
  assert.equal(result.ownFlight.state, 'online');
});

test('finds a prefiled flight and validates ICAO codes', () => {
  assert.equal(model.ownFlight(feed, 'cra104').state, 'prefiled');
  assert.throws(() => model.summarise(feed, { departure: 'LHR', arrival: 'EGLL' }, []), /four-character/);
});
