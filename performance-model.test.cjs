const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  calculateDescent, calculateWindComponents, parseRunwayDesignator, parseMetarWind, simbriefPerformanceData,
  ourAirportsRunways, findOurAirportsRunway,
} = require('./performance-model.js');

test('a fixed 3 degree path calculates top-of-descent distance and average rate', () => {
  const result = calculateDescent({
    startAltitude: 39000, targetAltitude: 11000, groundSpeed: 450, mode: 'angle', constraint: 3,
  });
  assert.ok(Math.abs(result.distance - 88) < 0.1);
  assert.ok(Math.abs(result.verticalSpeed - 2388.27) < 0.1);
  assert.equal(result.cautions.length, 0);
});

test('a fixed distance calculates the required angle and vertical speed', () => {
  const result = calculateDescent({
    startAltitude: 39000, targetAltitude: 11000, groundSpeed: 450, mode: 'distance', constraint: 90,
  });
  assert.ok(Math.abs(result.angle - 2.93) < 0.01);
  assert.ok(Math.abs(result.verticalSpeed - 2333.33) < 0.1);
  assert.equal(result.timeMinutes, 12);
});

test('a fixed vertical speed calculates distance and time', () => {
  const result = calculateDescent({
    startAltitude: 39000, targetAltitude: 11000, groundSpeed: 450, mode: 'vertical-speed', constraint: 2000,
  });
  assert.equal(result.distance, 105);
  assert.equal(result.timeMinutes, 14);
});

test('invalid and unusually steep plans are identified', () => {
  assert.throws(() => calculateDescent({
    startAltitude: 5000, targetAltitude: 6000, groundSpeed: 250, mode: 'angle', constraint: 3,
  }), /above target altitude/);
  const steep = calculateDescent({
    startAltitude: 12000, targetAltitude: 2000, groundSpeed: 250, mode: 'distance', constraint: 15,
  });
  assert.ok(steep.cautions.length >= 1);
});

test('runway designators provide their approximate magnetic heading', () => {
  assert.equal(parseRunwayDesignator('27R'), 270);
  assert.equal(parseRunwayDesignator('09'), 90);
  assert.equal(parseRunwayDesignator('36L'), 360);
  assert.equal(parseRunwayDesignator('37'), undefined);
});

test('wind components identify headwind, tailwind and crosswind side', () => {
  const headwind = calculateWindComponents({ runwayHeading: 270, windDirection: 270, windSpeed: 15, gustSpeed: 25 });
  assert.equal(headwind.headwind, 15);
  assert.equal(headwind.crosswind, 0);
  assert.equal(headwind.gustHeadwind, 25);

  const rightCrosswind = calculateWindComponents({ runwayHeading: 270, windDirection: 360, windSpeed: 20, gustSpeed: '' });
  assert.ok(Math.abs(rightCrosswind.headwind) < 0.001);
  assert.equal(rightCrosswind.crosswind, 20);

  const tailwind = calculateWindComponents({ runwayHeading: 90, windDirection: 270, windSpeed: 12, gustSpeed: 18 });
  assert.equal(tailwind.headwind, -12);
  assert.ok(Math.abs(tailwind.gustCrosswind) < 0.001);
});

test('wind calculator rejects an invalid gust or direction', () => {
  assert.throws(() => calculateWindComponents({ runwayHeading: 90, windDirection: 361, windSpeed: 10, gustSpeed: 15 }), /Wind direction/);
  assert.throws(() => calculateWindComponents({ runwayHeading: 90, windDirection: 120, windSpeed: 20, gustSpeed: 15 }), /cannot be lower/);
});

test('METAR wind is decoded for calculator inputs', () => {
  assert.deepEqual(parseMetarWind('METAR EGLL 141120Z AUTO 24012G20KT 9999 SCT020'), {
    direction: 240, speed: 12, gust: 20, variable: false, calm: false, issue: 'day 14 at 11:20 UTC',
  });
  assert.deepEqual(parseMetarWind('EDDF 141150Z VRB04KT CAVOK'), {
    direction: undefined, speed: 4, gust: undefined, variable: true, calm: false, issue: 'day 14 at 11:50 UTC',
  });
  assert.deepEqual(parseMetarWind('EGCC 141150Z 00000KT 9999'), {
    direction: undefined, speed: 0, gust: undefined, variable: false, calm: true, issue: 'day 14 at 11:50 UTC',
  });
  assert.equal(parseMetarWind('EGLL 141120Z /////KT 9999'), undefined);
});

test('METAR metric wind units are converted to knots', () => {
  assert.deepEqual(parseMetarWind('UUEE 141200Z 18005G10MPS 9999'), {
    direction: 180, speed: 10, gust: 19, variable: false, calm: false, issue: 'day 14 at 12:00 UTC',
  });
});

test('performance import data is extracted from a SimBrief response', () => {
  assert.deepEqual(simbriefPerformanceData({
    params: { time_generated: '2026-12-14T12:00:00Z' },
    general: { icao_airline: 'CRA', flight_number: '101' },
    origin: { icao_code: 'egll', plan_rwy: '27R', metar: 'EGLL 141120Z 24012G20KT 9999' },
    destination: { icao_code: 'eddv', plan_rwy: '09L', metar: 'EDDV 141150Z 10008KT 9999' },
    weather: { orig_metar: 'older report', dest_metar: 'older arrival report' },
  }), {
    flight: 'CRA101', departure: 'EGLL', arrival: 'EDDV', runway: '27R', landingRunway: '09L',
    metar: 'EGLL 141120Z 24012G20KT 9999', arrivalMetar: 'EDDV 141150Z 10008KT 9999',
    generatedAt: '2026-12-14T12:00:00Z',
  });
});

test('performance import rejects invalid airport and runway values and accepts weather fallback', () => {
  assert.deepEqual(simbriefPerformanceData({
    origin: { icao_code: 'LHR', plan_rwy: '99' },
    destination: { icao_code: 'MAN', plan_rwy: '00' },
    weather: { orig_metar: 'EGLL 141120Z 24012KT 9999', dest_metar: 'EGCC 141150Z 25008KT 9999' },
  }), {
    flight: '', departure: '', arrival: '', runway: '', landingRunway: '',
    metar: 'EGLL 141120Z 24012KT 9999', arrivalMetar: 'EGCC 141150Z 25008KT 9999', generatedAt: '',
  });
});

test('OurAirports runway ends become lookup records with true headings and dimensions', () => {
  const csv = [
    '"id","airport_ref","airport_ident","length_ft","width_ft","surface","lighted","closed","le_ident","le_latitude_deg","le_longitude_deg","le_elevation_ft","le_heading_degT","le_displaced_threshold_ft","he_ident","he_latitude_deg","he_longitude_deg","he_elevation_ft","he_heading_degT","he_displaced_threshold_ft"',
    '1,2,EGLL,12799,164,ASP,1,0,09L,,,75,89.6,300,27R,,,79,269.6,',
    '2,2,EGLL,12000,150,CON,1,1,09R,,,70,90,,27L,,,72,270,',
  ].join('\n');
  const data = ourAirportsRunways(csv, ['EGLL']);
  assert.deepEqual(findOurAirportsRunway(data, 'egll', '27r'), {
    airport: 'EGLL', ident: '27R', lengthFt: 12799, widthFt: 164, surface: 'ASP', lighted: true,
    elevationFt: 79, headingTrue: 269.6, displacedThresholdFt: undefined,
  });
  assert.equal(findOurAirportsRunway(data, 'EGLL', '27L'), undefined);
});
