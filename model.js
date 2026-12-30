(function (root, factory) {
  const model = factory();
  if (typeof module === 'object' && module.exports) module.exports = model;
  else root.CraModel = model;
})(globalThis, function () {
  'use strict';

  // Consolidated simulator challenge-and-response checklist from the supplied
  // Fenix/FBW A32NX references. It is not for real-world aircraft operation.
  const phases = [
    ['cockpit', 'Cockpit preparation', [
      ['gear-pins', 'Gear pins and covers', 'Removed'],
      ['fuel-quantity', 'Fuel quantity', '____ kg / lb'],
      ['seat-belts', 'Seat belts', 'On'],
      ['adirs', 'ADIRS', 'NAV'],
      ['baro-ref', 'Barometric reference', '____ set (both)'],
    ]],
    ['before-start', 'Before start', [
      ['cockpit-prep', 'Cockpit preparation', 'Completed'],
      ['gear-pins', 'Gear pins and covers', 'Removed'],
      ['signs', 'Signs', 'On / Auto'],
      ['adirs', 'ADIRS', 'NAV'],
      ['fuel-quantity', 'Fuel quantity', '____ kg'],
      ['takeoff-data', 'Takeoff data', 'Set'],
      ['baro-ref', 'Barometric reference', '____ set'],
      ['parking-brake', 'Parking brake', 'On / Released'],
      ['takeoff-speeds', 'Takeoff speeds and thrust', '____ (both)'],
      ['windows-doors', 'Windows and doors', 'Closed'],
      ['beacon', 'Beacon', 'On'],
      ['thrust-levers', 'Thrust levers', 'Idle'],
    ]],
    ['after-start', 'After start', [
      ['anti-ice', 'Anti-ice', 'Off / On'],
      ['ecam-status', 'ECAM status', 'Checked'],
      ['pitch-trim', 'Pitch trim', '____% set'],
      ['rudder-trim', 'Rudder trim', 'Zero / Neutral'],
    ]],
    ['taxi', 'Taxi', [
      ['flight-controls', 'Flight controls', 'Checked (both)'],
      ['flap-setting', 'Flap setting', 'CONF ____ (both)'],
      ['radar-windshear', 'Radar and predictive windshear', 'On / Auto'],
      ['engine-mode', 'Engine mode selector', '____'],
      ['ecam-memo', 'ECAM memo', 'TAKEOFF NO BLUE', 'Auto brake MAX; signs ON; cabin READY; spoilers ARMED; flaps TO; TO CONFIG NORMAL'],
      ['cabin', 'Cabin', 'Ready'],
    ]],
    ['line-up', 'Line-up', [
      ['runway', 'Takeoff runway', '____ (both)'],
      ['tcas', 'TCAS', 'TA / RA'],
      ['packs', 'Packs 1 and 2', 'As required'],
      ['landing-lights', 'Landing lights', 'On'],
      ['strobe-lights', 'Strobe lights', 'On'],
      ['nose-light', 'Nose light', 'Takeoff'],
    ]],
    ['before-takeoff', 'Before takeoff', [
      ['flight-controls', 'Flight controls', 'Checked'],
      ['flight-instruments', 'Flight instruments', 'Checked'],
      ['briefing', 'Briefing', 'Confirmed'],
      ['flap-setting', 'Flap setting', 'CONFIG ____'],
      ['takeoff-data', 'V1, VR, V2 / FLEX temperature', '____ set'],
      ['atc', 'ATC', 'Set'],
      ['ecam-memo', 'ECAM memo', 'TAKEOFF NO BLUE'],
      ['cabin-crew', 'Cabin crew', 'Advised'],
      ['tcas', 'TCAS', 'TA / RA'],
      ['engine-mode', 'Engine mode selector', 'Normal / Ignition'],
      ['packs', 'Packs', 'On / Off'],
    ]],
    ['after-takeoff', 'After takeoff', [
      ['landing-gear', 'Landing gear', 'Up'],
      ['flaps', 'Flaps', 'Retracted'],
      ['packs', 'Packs', 'On'],
      ['baro-ref', 'Barometric reference', 'Standard set'],
    ]],
    ['approach', 'Approach', [
      ['briefing', 'Briefing', 'Confirmed'],
      ['ecam-status', 'ECAM status', 'Checked'],
      ['seat-belts', 'Seat belts', 'On'],
      ['baro-ref', 'Barometric reference', '____ set (both)'],
      ['minimum', 'Minimum', '____ set'],
      ['auto-brake', 'Auto brake', '____'],
      ['engine-mode', 'Engine mode selector', 'Normal / Ignition'],
    ]],
    ['landing', 'Landing', [
      ['cabin-crew', 'Cabin crew', 'Advised'],
      ['autothrust', 'Autothrust', 'Speed'],
      ['auto-brake', 'Auto brake', 'Low / Medium'],
      ['ecam-memo', 'ECAM memo', 'LANDING NO BLUE', 'Landing gear DOWN; signs ON; cabin READY; spoilers ARMED; flaps SET'],
      ['cabin', 'Cabin', 'Ready'],
    ]],
    ['after-landing', 'After landing', [
      ['flaps', 'Flaps', 'Retracted'],
      ['spoilers', 'Spoilers', 'Disarmed'],
      ['apu', 'APU', 'Start'],
      ['radar', 'Radar', 'Off'],
      ['predictive-windshear', 'Predictive windshear', 'Off'],
    ]],
    ['parking', 'Parking', [
      ['apu-bleed', 'APU bleed', 'On'],
      ['engines', 'Engines', 'Off'],
      ['seat-belts', 'Seat belts', 'Off'],
      ['exterior-lights', 'Exterior lights', 'As required'],
      ['wing-lights', 'Wing lights', 'Off'],
      ['fuel-pumps', 'Fuel pumps', 'Off'],
      ['yellow-elec-pump', 'Yellow electric pump', 'Off'],
      ['parking-brake', 'Parking brake or chocks', 'Set / As required'],
    ]],
    ['securing', 'Securing the aircraft', [
      ['fuel-pumps', 'Fuel pumps', 'Off'],
      ['adirs', 'ADIRS', 'Off'],
      ['oxygen', 'Oxygen', 'Off'],
      ['parking-brake', 'Parking brake', 'Set'],
      ['apu', 'APU', 'Off'],
      ['emergency-exit-lights', 'Emergency exit lights', 'Off'],
      ['efbs', 'EFBs', 'Off'],
      ['batteries', 'Batteries', 'Off'],
    ]],
  ].map(([id, name, entries]) => ({
    id,
    name,
    items: entries.map(([itemId, challenge, response, detail]) => ({
      id: 'check-' + id + '-' + itemId,
      challenge,
      response,
      detail,
    })),
  }));

  const yesNo = ['Yes', 'No'];
  const briefingSections = [
    ['Takeoff & Departure', [
      ['Flight overview', [
        ['flight', 'Flight number'], ['departure', 'Departure airport (ICAO)'], ['arrival', 'Arrival airport (ICAO)'],
      ]],
      ['Runway, departure & takeoff performance', [
        ['departureRunway', 'Departure runway'], ['sid', 'SID / transition'],
        ['initialAltitude', 'Initial cleared altitude (include units)'], ['departureAtis', 'Departure ATIS identifier'],
        ['takeoffFlaps', 'Takeoff flaps'], ['takeoffThrust', 'Takeoff thrust / FLEX temperature'],
        ['v1', 'V1 (kt)'], ['vr', 'VR (kt)'], ['v2', 'V2 (kt)'],
        ['takeoffWeight', 'Takeoff weight (include units)'], ['departureTaxi', 'Taxi-out route'],
        ['departureThreats', 'Departure threats and mitigations', 'long'],
      ]],
      ['Departure weather snapshot — not live', [
        ['departureMetar', 'Departure METAR', 'long'], ['departureTaf', 'Departure TAF', 'long'],
      ]],
    ]],
    ['Climb, Cruise & Descent', [
      ['En-route plan', [
        ['route', 'Planned route', 'long'], ['cruiseLevel', 'Planned cruise flight level'],
        ['climbNotes', 'Climb restrictions and notes', 'long'], ['cruiseFuelChecks', 'En-route fuel checkpoints', 'long'],
        ['enrouteWeather', 'En-route weather and turbulence', 'long'],
        ['cruiseThreats', 'En-route threats and diversion considerations', 'long'],
        ['descentPlan', 'Top of descent and descent constraints', 'long'],
      ]],
    ]],
    ['Approach & Landing', [
      ['Arrival procedure', [
        ['runway', 'Arrival runway'],
        ['star', 'STAR / transition'], ['procedure', 'Published approach procedure'], ['type', 'Approach type', ['ILS', 'RNP / RNAV', 'VOR', 'Visual', 'Other']],
        ['course', 'Final course (°)'], ['frequency', 'ILS frequency (MHz)'], ['intercept', 'Intercept altitude (ft MSL)'],
      ]],
      ['Weather & minima', [
        ['atis', 'ATIS identifier'], ['weather', 'Weather conditions'], ['wind', 'Wind / gusts'],
        ['visibility', 'Visibility / RVR'], ['ceiling', 'Ceiling'], ['runwayCondition', 'Runway condition', ['Dry', 'Wet', 'Contaminated', 'Not reported']],
        ['qnh', 'QNH (include units)'], ['transitionLevel', 'Transition level'], ['elevation', 'Airport elevation (ft MSL)'],
        ['da', 'Decision altitude (ft MSL)'], ['dh', 'Decision height (ft AGL)'], ['mda', 'Minimum descent altitude (ft MSL)'],
        ['minimaReference', 'Minima reference'],
      ]],
      ['SimBrief weather snapshot — not live', [
        ['arrivalMetar', 'Arrival METAR', 'long'], ['arrivalTaf', 'Arrival TAF', 'long'],
        ['alternateMetar', 'Alternate METAR reports', 'long'], ['alternateTaf', 'Alternate TAF reports', 'long'],
      ]],
      ['Landing & performance', [
        ['flaps', 'Landing flaps'], ['vapp', 'VAPP (kt)'], ['autobrake', 'Autobrake'],
        ['autoland', 'Autoland', yesNo], ['efis', 'FO EFIS LS required', yesNo],
        ['distance', 'Landing distance required (include units)'], ['available', 'Landing distance available (include units)'],
        ['fuel', 'Predicted landing fuel (include units)'], ['alternate', 'Alternate'],
      ]],
      ['Threats, missed approach & taxi-in', [
        ['missed', 'Missed approach', 'long'], ['stabilised', 'Stabilised approach considerations', 'long'],
        ['threats', 'Threats and mitigations', 'long'], ['exit', 'Planned runway exit'], ['taxi', 'Taxi route'], ['stand', 'Parking stand'],
        ['singleEngine', 'Single-engine taxi-in', yesNo], ['apu', 'APU after landing', yesNo], ['finalSector', 'Final sector', yesNo],
      ]],
    ]],
  ];
  const groups = briefingSections.flatMap(([, sectionGroups]) => sectionGroups);
  const items = phases.flatMap(phase => phase.items);
  const fieldList = groups.flatMap(([, fields]) => fields);
  const storageKey = 'crown-rose-portal.v1';

  function normalise(raw) {
    let input;
    try { input = JSON.parse(raw) || {}; } catch { input = {}; }
    const checked = Array.isArray(input.checked) ? new Set(input.checked) : new Set();
    return {
      checked: items.map(item => item.id).filter(id => checked.has(id)),
      briefing: Object.fromEntries(fieldList.flatMap(([id, , kind]) => {
        const value = input.briefing?.[id];
        return typeof value === 'string' && (!Array.isArray(kind) || kind.includes(value)) ? [[id, value.slice(0, 1500)]] : [];
      })),
    };
  }

  function clearPhase(checked, phaseId) {
    const phase = phases.find(candidate => candidate.id === phaseId);
    const ids = new Set(phase?.items.map(item => item.id));
    return checked.filter(id => !ids.has(id));
  }

  function nextIncompletePhase(completedPhaseId, checked) {
    const index = phases.findIndex(phase => phase.id === completedPhaseId);
    const ordered = [...phases.slice(index + 1), ...phases.slice(0, index + 1)];
    return ordered.find(phase => phase.items.some(item => !checked.has(item.id)));
  }

  function briefingText(values) {
    const body = briefingSections.flatMap(([phase, sectionGroups]) => {
      const blocks = sectionGroups.flatMap(([name, fields]) => {
        const lines = fields.flatMap(([id, label]) => {
          const value = values[id]?.trim();
          return value ? [label + ': ' + value] : [];
        });
        return lines.length ? [name.toUpperCase() + '\n' + lines.join('\n')] : [];
      });
      return blocks.length ? [phase.toUpperCase(), ...blocks] : [];
    });
    return body.length ? ['CROWN & ROSE AIRWAYS — FULL FLIGHT BRIEFING', 'MSFS simulator only · Review imported data against simulator conditions', ...body].join('\n\n') : '';
  }

  function simbriefUrl(identity) {
    const id = identity.trim();
    if (!id || id.length > 100) throw new Error('Enter a Navigraph Alias or SimBrief Pilot ID.');
    const url = new URL('https://www.simbrief.com/api/xml.fetcher.php');
    url.searchParams.set(/^\d+$/.test(id) ? 'userid' : 'username', id);
    url.searchParams.set('client', 'crown-rose-flight-portal');
    url.searchParams.set('json', 'v2');
    return url;
  }

  const reportIds = ['departureMetar', 'departureTaf', 'arrivalMetar', 'arrivalTaf', 'alternateMetar', 'alternateTaf'];
  const reportHeader = /^(?:(?:METAR|SPECI|TAF|COR|AMD)\s+)*([A-Z]{4})\s+(?:(?:COR|AMD)\s+)*(0[1-9]|[12]\d|3[01])([01]\d|2[0-3])([0-5]\d)Z(?=\s|$)/i;

  function reportIssue(report) {
    const match = report.trim().match(reportHeader);
    return match ? 'Issued day ' + match[2] + ' at ' + match[3] + ':' + match[4] + ' UTC' : '';
  }

  function weatherReport(station, ...candidates) {
    if (!station) return '';
    for (const entry of candidates.flat()) {
      if (typeof entry !== 'string') continue;
      const raw = entry.trim();
      if (raw.match(reportHeader)?.[1].toUpperCase() === station && !/\bNIL\s*=?$/.test(raw)) return raw;
    }
    return '';
  }

  function decodeArrivalMetar(metar) {
    const match = metar.toUpperCase().match(reportHeader);
    if (!match || /^(?:TAF|AMD)\b/i.test(metar)) return {};
    const tokens = metar.toUpperCase().slice(match[0].length).split(/\b(?:RMK|TEMPO|BECMG|NOSIG|PROB[34]0)\b|=/, 1)[0]
      .trim().split(/\s+/).filter(Boolean);
    while (['AUTO', 'COR', 'RTD'].includes(tokens[0])) tokens.shift();
    const values = {};
    const wind = tokens[0]?.match(/^(VRB|(?:[0-2]\d\d|3[0-5]\d|360))(\d{2,3})(?:G(\d{2,3}))?(KT|MPS|KMH)$/);
    if (wind) {
      const [, direction, speed, gust, unit] = wind;
      values.wind = direction === '000' && Number(speed) === 0 && !gust ? 'Calm'
        : (direction === 'VRB' ? 'Variable' : direction + '°') + ' at ' + Number(speed) +
          (gust ? ', gusting ' + Number(gust) : '') + ' ' + { KT: 'kt', MPS: 'm/s', KMH: 'km/h' }[unit];
    }
    // Visibility follows the wind and optional direction range; never decode RVR or remarks as visibility.
    if (wind || /^\/{5}(?:KT|MPS|KMH)$/.test(tokens[0] || '')) tokens.shift();
    if (/^\d{3}V\d{3}$/.test(tokens[0] || '')) tokens.shift();
    const first = tokens[0] || '';
    const mixed = /^\d+$/.test(first) && tokens[1]?.match(/^\d+\/\d+SM$/);
    if (mixed) values.visibility = first + ' ' + tokens[1].slice(0, -2) + ' SM';
    else if (first === 'CAVOK' || first === '9999' || first === '9999NDV') values.visibility = '10 km or more';
    else if (/^\d{4}(?:NDV)?$/.test(first)) values.visibility = Number(first.slice(0, 4)) + ' m';
    else if (/^[MP]?(?:\d+(?:\.\d+)?|\d+\/\d+)SM$/.test(first)) {
      values.visibility = first.slice(0, -2).replace(/^M/, 'Less than ').replace(/^P/, 'More than ') + ' SM';
    }
    const layers = tokens.map(token => token.match(/^(BKN|OVC|VV)(\d{3})(?:CB|TCU)?$/)).filter(Boolean);
    if (layers.length && !tokens.some(token => /^(BKN|OVC|VV)\/\/\//.test(token))) {
      const [, type, height] = layers.reduce((lowest, layer) => Number(layer[2]) < Number(lowest[2]) ? layer : lowest);
      values.ceiling = Number(height) * 100 + ' ft AGL (' + (type === 'VV' ? 'vertical visibility' : type) + ')';
    }
    const qnh = tokens.find(token => /^Q[0-9]{4}$/.test(token) && Number(token.slice(1)) > 0);
    const altimeter = tokens.find(token => /^A[0-9]{4}$/.test(token) && Number(token.slice(1)) > 0);
    if (qnh) values.qnh = Number(qnh.slice(1)) + ' hPa';
    else if (altimeter) values.qnh = (Number(altimeter.slice(1)) / 100).toFixed(2) + ' inHg';
    return values;
  }

  function weatherUpdates(planValues, previous) {
    const updates = { ...planValues };
    for (const key of reportIds) {
      if (!updates[key] && previous[key]) updates[key] = '';
    }
    // Keep manually edited values. Clear an unchanged auto-filled value if the new plan can't supply it.
    const oldDerived = decodeArrivalMetar(previous.arrivalMetar || '');
    for (const [key, value] of Object.entries(oldDerived)) {
      if (!updates[key] && previous[key] === value) updates[key] = '';
    }
    return updates;
  }

  function readSimbriefPlan(plan) {
    const val = value => typeof value === 'string' ? value.trim()
      : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
    const icao = value => /^[A-Z]{4}$/.test(val(value).toUpperCase()) ? val(value).toUpperCase() : '';
    const plannedRunway = value => {
      const runway = val(value).toUpperCase();
      return /^(0?[1-9]|[12][0-9]|3[0-6])[LCR]?$/.test(runway) ? runway : '';
    };
    const origin = icao(plan?.origin?.icao_code);
    const destination = icao(plan?.destination?.icao_code);
    if (!origin || !destination || /^error/i.test(val(plan?.fetch?.status))) {
      throw new Error('SimBrief did not return a usable plan. Check your Alias or Pilot ID and generate a flight plan in SimBrief first.');
    }

    const general = plan.general ?? {};
    const arrival = plan.destination;
    const cruiseAltitude = val(general.initial_altitude);
    const cruiseFeet = /^(?:\d{4,5}|\d{1,2},\d{3})$/.test(cruiseAltitude)
      ? Number(cruiseAltitude.replace(',', '')) : 0;
    const cruiseLevel = cruiseFeet >= 1000 && cruiseFeet % 100 === 0
      ? 'FL' + String(cruiseFeet / 100).padStart(3, '0') : '';
    const units = { kg: 'kg', kgs: 'kg', lb: 'lb', lbs: 'lb' }[val(plan.params?.units).toLowerCase()];
    const fuel = val(plan.fuel?.plan_landing);
    const flightNumber = val(general.flight_number);
    const procedurePart = value => {
      const part = typeof value === 'string' ? value.trim().toUpperCase() : '';
      return /^(?:NONE|N\/?A|-)$/.test(part) ? '' : part;
    };
    const sid = procedurePart(general.sid_ident);
    const sidTransition = procedurePart(general.sid_trans);
    const star = val(general.star_ident);
    const transition = val(general.star_trans);
    const alternates = Array.isArray(plan.alternate) ? plan.alternate : plan.alternate ? [plan.alternate] : [];
    const alternate = alternates[0];
    const wx = plan.weather ?? {};
    const arrivalMetar = weatherReport(destination, arrival.metar, wx.dest_metar);
    const alternateReports = type => [...new Set(alternates.map(airport =>
      weatherReport(icao(airport?.icao_code), airport?.[type], wx['altn_' + type])).filter(Boolean))].join('\n\n');
    const values = {
      flight: flightNumber ? val(general.icao_airline) + flightNumber : val(plan.atc?.callsign),
      departure: origin,
      departureRunway: plannedRunway(plan.origin.plan_rwy),
      sid: sid ? [sid, sidTransition].filter(Boolean).join(' / ') : '',
      arrival: destination,
      route: val(general.route),
      cruiseLevel,
      runway: plannedRunway(arrival.plan_rwy),
      star: star && star !== 'NONE' ? [star, transition === 'NONE' ? '' : transition].filter(Boolean).join(' / ') : '',
      elevation: val(arrival.elevation),
      alternate: icao(alternate?.icao_code),
      departureMetar: weatherReport(origin, plan.origin.metar, wx.orig_metar),
      departureTaf: weatherReport(origin, plan.origin.taf, wx.orig_taf),
      arrivalMetar,
      arrivalTaf: weatherReport(destination, arrival.taf, wx.dest_taf),
      alternateMetar: alternateReports('metar'),
      alternateTaf: alternateReports('taf'),
      ...decodeArrivalMetar(arrivalMetar),
      fuel: units && typeof units === 'string' && /^\d+(?:\.\d+)?$/.test(fuel) ? Number(fuel) + ' ' + units : '',
    };
    return Object.fromEntries(Object.entries(values).filter(([, value]) => value)
      .map(([key, value]) => [key, value.slice(0, key === 'route' || reportIds.includes(key) ? 1500 : 160)]));
  }

  return { phases, groups, briefingSections, items, storageKey, normalise, clearPhase, nextIncompletePhase, briefingText, simbriefUrl, readSimbriefPlan, reportIssue, reportIds, weatherUpdates };
});
