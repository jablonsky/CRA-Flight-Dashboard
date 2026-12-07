(function (root, factory) {
  const model = factory();
  if (typeof module === 'object' && module.exports) module.exports = model;
  else root.CraModel = model;
})(globalThis, function () {
  'use strict';

  // Original simulator prompts, not a transcription of the FS2Crew checklist.
  const phases = [
    ['cockpit', 'Cockpit preparation', ['Simulator aircraft and scenario confirmed', 'Aircraft add-on references ready', 'Crew roles and session goals reviewed']],
    ['before-start', 'Before start', ['Departure plan reviewed', 'Simulator load and fuel plan cross-checked', 'Aircraft add-on before-start checks complete']],
    ['after-start', 'After start', ['Engine-start practice complete', 'Simulator taxi plan reviewed', 'Aircraft add-on after-start checks complete']],
    ['before-takeoff', 'Before takeoff', ['Departure runway and procedure confirmed in the simulator', 'Takeoff briefing reviewed', 'Aircraft add-on before-takeoff checks complete']],
    ['after-takeoff', 'After takeoff', ['Simulated departure and initial climb reviewed', 'Aircraft add-on after-takeoff checks complete']],
    ['cruise', 'Cruise', ['Flight progress reviewed', 'Destination weather and arrival plan noted']],
    ['descent', 'Descent preparation', ['Arrival and approach selected for the scenario', 'Approach briefing generated and reviewed', 'Missed approach and alternate discussed']],
    ['approach', 'Approach', ['Approach and runway match the simulator scenario', 'Minima and landing configuration reviewed', 'Aircraft add-on approach checks complete']],
    ['landing', 'Landing', ['Landing configuration reviewed using aircraft add-on reference', 'Stabilisation and go-around considerations reviewed']],
    ['after-landing', 'After landing', ['Runway exit and taxi-in plan reviewed', 'Aircraft add-on after-landing checks complete']],
    ['parking', 'Parking and securing', ['Stand and parking confirmed in the simulator', 'Aircraft add-on parking and securing checks complete', 'Session debrief recorded']],
  ].map(([id, name, prompts]) => ({ id, name, items: prompts.map((label, index) => ({ id: id + '-' + (index + 1), label })) }));

  const yesNo = ['Yes', 'No'];
  const groups = [
    ['Flight & procedure', [
      ['flight', 'Flight number'], ['departure', 'Departure airport (ICAO)'], ['arrival', 'Arrival airport (ICAO)'],
      ['runway', 'Runway'], ['route', 'Planned route', 'long'],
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
  ];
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
    const body = groups.flatMap(([name, fields]) => {
      const lines = fields.flatMap(([id, label]) => {
        const value = values[id]?.trim();
        return value ? [label + ': ' + value] : [];
      });
      return lines.length ? [name.toUpperCase() + '\n' + lines.join('\n')] : [];
    });
    return body.length ? ['CROWN & ROSE AIRWAYS — APPROACH BRIEFING', 'MSFS simulator only · Crew-entered data', ...body].join('\n\n') : '';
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

  function readSimbriefPlan(plan) {
    const val = value => typeof value === 'string' ? value.trim()
      : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
    const icao = value => /^[A-Z]{4}$/.test(val(value).toUpperCase()) ? val(value).toUpperCase() : '';
    const origin = icao(plan?.origin?.icao_code);
    const destination = icao(plan?.destination?.icao_code);
    if (!origin || !destination || /^error/i.test(val(plan?.fetch?.status))) {
      throw new Error('SimBrief did not return a usable plan. Check your Alias or Pilot ID and generate a flight plan in SimBrief first.');
    }

    const general = plan.general ?? {};
    const arrival = plan.destination;
    const units = { kg: 'kg', kgs: 'kg', lb: 'lb', lbs: 'lb' }[val(plan.params?.units).toLowerCase()];
    const fuel = val(plan.fuel?.plan_landing);
    const flightNumber = val(general.flight_number);
    const star = val(general.star_ident);
    const transition = val(general.star_trans);
    const runway = val(arrival.plan_rwy).toUpperCase();
    const alternate = Array.isArray(plan.alternate) ? plan.alternate[0] : plan.alternate;
    const values = {
      flight: flightNumber ? val(general.icao_airline) + flightNumber : val(plan.atc?.callsign),
      departure: origin,
      arrival: destination,
      route: val(general.route),
      runway: /^(0?[1-9]|[12][0-9]|3[0-6])[LCR]?$/.test(runway) ? runway : '',
      star: star && star !== 'NONE' ? [star, transition === 'NONE' ? '' : transition].filter(Boolean).join(' / ') : '',
      elevation: val(arrival.elevation),
      alternate: icao(alternate?.icao_code),
      fuel: units && typeof units === 'string' && /^\d+(?:\.\d+)?$/.test(fuel) ? Number(fuel) + ' ' + units : '',
    };
    return Object.fromEntries(Object.entries(values).filter(([, value]) => value)
      .map(([key, value]) => [key, value.slice(0, key === 'route' ? 1500 : 160)]));
  }

  return { phases, groups, items, storageKey, normalise, clearPhase, nextIncompletePhase, briefingText, simbriefUrl, readSimbriefPlan };
});
