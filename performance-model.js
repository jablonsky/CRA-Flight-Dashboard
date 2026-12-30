(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CraPerformance = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const feetPerNauticalMile = 6076.12;

  function positiveNumber(value, label) {
    const number = Number(value);
    if (!Number.isFinite(number) || number <= 0) throw new Error(label + ' must be greater than zero.');
    return number;
  }

  function calculateDescent(input) {
    const startAltitude = positiveNumber(input.startAltitude, 'Current altitude');
    const targetAltitude = Number(input.targetAltitude);
    const groundSpeed = positiveNumber(input.groundSpeed, 'Ground speed');
    if (!Number.isFinite(targetAltitude) || targetAltitude < 0) throw new Error('Target altitude must be zero or greater.');
    if (startAltitude <= targetAltitude) throw new Error('Current altitude must be above target altitude.');
    if (groundSpeed > 750) throw new Error('Ground speed must be 750 kt or less.');

    const altitudeLoss = startAltitude - targetAltitude;
    let angle;
    let distance;
    let verticalSpeed;
    let timeMinutes;

    if (input.mode === 'angle') {
      angle = positiveNumber(input.constraint, 'Descent angle');
      if (angle >= 15) throw new Error('Descent angle must be less than 15 degrees.');
      distance = altitudeLoss / (Math.tan(angle * Math.PI / 180) * feetPerNauticalMile);
      timeMinutes = distance / groundSpeed * 60;
      verticalSpeed = altitudeLoss / timeMinutes;
    } else if (input.mode === 'distance') {
      distance = positiveNumber(input.constraint, 'Available distance');
      timeMinutes = distance / groundSpeed * 60;
      verticalSpeed = altitudeLoss / timeMinutes;
      angle = Math.atan(altitudeLoss / (distance * feetPerNauticalMile)) * 180 / Math.PI;
    } else if (input.mode === 'vertical-speed') {
      verticalSpeed = positiveNumber(input.constraint, 'Vertical speed');
      timeMinutes = altitudeLoss / verticalSpeed;
      distance = groundSpeed * timeMinutes / 60;
      angle = Math.atan(altitudeLoss / (distance * feetPerNauticalMile)) * 180 / Math.PI;
    } else {
      throw new Error('Choose a calculation mode.');
    }

    const cautions = [];
    if (angle > 4) cautions.push('The calculated path is steeper than 4°. Review constraints and consider starting earlier.');
    if (verticalSpeed > 3500) cautions.push('The average descent rate exceeds 3,500 ft/min. Review the plan and aircraft state.');
    if (angle < 1.5) cautions.push('The calculated path is shallow; level segments or speed reduction may use some of the available distance.');

    return { altitudeLoss, distance, angle, verticalSpeed, timeMinutes, cautions };
  }

  function parseRunwayDesignator(value) {
    const match = String(value || '').trim().toUpperCase().match(/^(0?[1-9]|[12]\d|3[0-6])([LCR])?$/);
    if (!match) return undefined;
    return Number(match[1]) * 10;
  }

  function direction(value, label) {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0 || number > 360) throw new Error(label + ' must be between 0° and 360°.');
    return number === 0 ? 360 : number;
  }

  function nonNegativeNumber(value, label) {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0) throw new Error(label + ' must be zero or greater.');
    return number;
  }

  function calculateWindComponents(input) {
    const runwayHeading = direction(input.runwayHeading, 'Runway heading');
    const windDirection = direction(input.windDirection, 'Wind direction');
    const windSpeed = nonNegativeNumber(input.windSpeed, 'Wind speed');
    const gustSpeed = input.gustSpeed === '' || input.gustSpeed == null
      ? windSpeed : nonNegativeNumber(input.gustSpeed, 'Gust speed');
    if (windSpeed > 250 || gustSpeed > 250) throw new Error('Wind and gust speeds must be 250 kt or less.');
    if (gustSpeed < windSpeed) throw new Error('Gust speed cannot be lower than the sustained wind speed.');

    let relativeAngle = windDirection - runwayHeading;
    while (relativeAngle > 180) relativeAngle -= 360;
    while (relativeAngle <= -180) relativeAngle += 360;
    const radians = relativeAngle * Math.PI / 180;
    const clean = value => Math.abs(value) < 1e-10 ? 0 : value;
    return {
      runwayHeading, windDirection, windSpeed, gustSpeed, relativeAngle,
      headwind: clean(windSpeed * Math.cos(radians)),
      crosswind: clean(windSpeed * Math.sin(radians)),
      gustHeadwind: clean(gustSpeed * Math.cos(radians)),
      gustCrosswind: clean(gustSpeed * Math.sin(radians)),
    };
  }

  function parseMetarWind(report) {
    const text = String(report || '').trim().toUpperCase();
    const issue = text.match(/\b(0[1-9]|[12]\d|3[01])([01]\d|2[0-3])([0-5]\d)Z\b/);
    const wind = text.match(/\b(VRB|(?:[0-2]\d\d|3[0-5]\d|360))(\d{2,3})(?:G(\d{2,3}))?(KT|MPS|KMH)\b/);
    if (!wind) return undefined;
    const [, directionText, speedText, gustText, unit] = wind;
    const factor = unit === 'MPS' ? 1.94384 : unit === 'KMH' ? 0.539957 : 1;
    const speed = Math.round(Number(speedText) * factor);
    const gust = gustText ? Math.round(Number(gustText) * factor) : undefined;
    const calm = directionText === '000' && speed === 0 && gust === undefined;
    return {
      direction: calm || directionText === 'VRB' ? undefined : Number(directionText) || 360,
      speed,
      gust,
      variable: directionText === 'VRB',
      calm,
      issue: issue ? 'day ' + issue[1] + ' at ' + issue[2] + ':' + issue[3] + ' UTC' : '',
    };
  }

  function simbriefPerformanceData(plan) {
    const text = value => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
    const departure = text(plan?.origin?.icao_code).toUpperCase();
    const arrival = text(plan?.destination?.icao_code).toUpperCase();
    const runway = text(plan?.origin?.plan_rwy).toUpperCase();
    const landingRunway = text(plan?.destination?.plan_rwy).toUpperCase();
    const general = plan?.general || {};
    const flightNumber = text(general.flight_number);
    const flight = flightNumber ? text(general.icao_airline).toUpperCase() + flightNumber : text(plan?.atc?.callsign).toUpperCase();
    const generatedAt = text(plan?.params?.time_generated);
    const metar = [plan?.origin?.metar, plan?.weather?.orig_metar]
      .find(value => typeof value === 'string' && value.trim())?.trim() || '';
    const arrivalMetar = [plan?.destination?.metar, plan?.weather?.dest_metar]
      .find(value => typeof value === 'string' && value.trim())?.trim() || '';
    return {
      flight,
      departure: /^[A-Z]{4}$/.test(departure) ? departure : '',
      arrival: /^[A-Z]{4}$/.test(arrival) ? arrival : '',
      runway: parseRunwayDesignator(runway) === undefined ? '' : runway,
      landingRunway: parseRunwayDesignator(landingRunway) === undefined ? '' : landingRunway,
      metar, arrivalMetar, generatedAt,
    };
  }

  function csvRow(line) {
    const cells = [];
    let value = '', quoted = false;
    for (let index = 0; index < line.length; index += 1) {
      const character = line[index];
      if (character === '"') {
        if (quoted && line[index + 1] === '"') { value += '"'; index += 1; }
        else quoted = !quoted;
      } else if (character === ',' && !quoted) { cells.push(value); value = ''; }
      else value += character;
    }
    cells.push(value);
    return cells;
  }

  function normaliseRunwayIdent(value) {
    const match = String(value || '').trim().toUpperCase().match(/^(0?[1-9]|[12]\d|3[0-6])([LCR])?$/);
    return match ? String(Number(match[1])).padStart(2, '0') + (match[2] || '') : '';
  }

  function ourAirportsRunways(csv, airportIdentifiers) {
    const wanted = new Set(Array.from(airportIdentifiers || [], value => String(value || '').trim().toUpperCase()).filter(Boolean));
    const result = {};
    if (!wanted.size || typeof csv !== 'string') return result;
    const lines = csv.split(/\r?\n/);
    const header = csvRow(lines.shift() || '');
    const column = name => header.indexOf(name);
    const indexes = {
      airport: column('airport_ident'), length: column('length_ft'), width: column('width_ft'), surface: column('surface'),
      lighted: column('lighted'), closed: column('closed'), leIdent: column('le_ident'), leElevation: column('le_elevation_ft'),
      leHeading: column('le_heading_degT'), leDisplaced: column('le_displaced_threshold_ft'), heIdent: column('he_ident'),
      heElevation: column('he_elevation_ft'), heHeading: column('he_heading_degT'), heDisplaced: column('he_displaced_threshold_ft'),
    };
    if (indexes.airport < 0 || indexes.leIdent < 0 || indexes.heIdent < 0) return result;
    const optionalNumber = value => value === '' || value == null || !Number.isFinite(Number(value)) ? undefined : Number(value);
    for (const line of lines) {
      if (!line) continue;
      const row = csvRow(line);
      const airport = String(row[indexes.airport] || '').toUpperCase();
      if (!wanted.has(airport) || row[indexes.closed] === '1') continue;
      result[airport] ||= {};
      const common = {
        airport, lengthFt: optionalNumber(row[indexes.length]), widthFt: optionalNumber(row[indexes.width]),
        surface: row[indexes.surface] || '', lighted: row[indexes.lighted] === '1',
      };
      for (const end of [
        { ident: row[indexes.leIdent], elevation: row[indexes.leElevation], heading: row[indexes.leHeading], displaced: row[indexes.leDisplaced] },
        { ident: row[indexes.heIdent], elevation: row[indexes.heElevation], heading: row[indexes.heHeading], displaced: row[indexes.heDisplaced] },
      ]) {
        const ident = normaliseRunwayIdent(end.ident);
        if (!ident) continue;
        result[airport][ident] = {
          ...common, ident, elevationFt: optionalNumber(end.elevation), headingTrue: optionalNumber(end.heading),
          displacedThresholdFt: optionalNumber(end.displaced),
        };
      }
    }
    return result;
  }

  function findOurAirportsRunway(data, airport, runway) {
    return data?.[String(airport || '').trim().toUpperCase()]?.[normaliseRunwayIdent(runway)];
  }

  return {
    calculateDescent, calculateWindComponents, parseRunwayDesignator, parseMetarWind,
    simbriefPerformanceData, ourAirportsRunways, findOurAirportsRunway, normaliseRunwayIdent, feetPerNauticalMile,
  };
});
