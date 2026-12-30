(function () {
  'use strict';

  const form = document.getElementById('descent-form');
  const dashboardKeys = window.CraDashboardModel.keys;
  const mode = document.getElementById('descent-mode');
  const constraint = document.getElementById('descent-constraint');
  const constraintLabel = document.getElementById('constraint-label');
  const constraintUnit = document.getElementById('constraint-unit');
  const feedback = document.getElementById('performance-feedback');
  const results = document.getElementById('performance-results');
  const crosschecks = document.getElementById('performance-crosschecks');
  const resultTitle = document.getElementById('performance-results-title');
  const caution = document.getElementById('performance-caution');
  const number = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });

  const modes = {
    angle: { label: 'Descent angle', unit: 'degrees', value: '3', min: '0.1', step: '0.1', max: '14.9' },
    distance: { label: 'Available distance to target', unit: 'NM', value: '90', min: '0.1', step: '0.1', max: '999' },
    'vertical-speed': { label: 'Planned vertical speed', unit: 'ft/min', value: '2000', min: '50', step: '50', max: '9950' },
  };

  function configureMode(replaceValue) {
    const config = modes[mode.value];
    constraintLabel.textContent = config.label;
    constraintUnit.textContent = config.unit;
    constraint.min = config.min;
    constraint.step = config.step;
    constraint.max = config.max;
    if (replaceValue) constraint.value = config.value;
  }

  function value(id) {
    return document.getElementById(id).value;
  }

  function svgElement(name, attributes, content) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', name);
    Object.entries(attributes || {}).forEach(([key, value]) => element.setAttribute(key, value));
    if (content !== undefined) element.textContent = content;
    return element;
  }

  function renderProfile(output, input) {
    const svg = document.getElementById('descent-profile');
    const startAltitude = Number(input.startAltitude);
    const targetAltitude = Number(input.targetAltitude);
    const left = 70;
    const right = 690;
    const top = 28;
    const bottom = 248;
    const plotWidth = right - left;
    const plotHeight = bottom - top;
    const altitudeMaximum = Math.max(5000, Math.ceil(startAltitude / 5000) * 5000);
    const y = altitude => bottom - altitude / altitudeMaximum * plotHeight;
    const children = [];

    const title = svgElement('title', { id: 'profile-svg-title' }, 'Estimated descent from ' + number.format(startAltitude) + ' feet to ' + number.format(targetAltitude) + ' feet');
    const description = svgElement('desc', { id: 'profile-svg-description' }, 'A straight estimated descent beginning ' + output.distance.toFixed(1) + ' nautical miles before the target at an angle of ' + output.angle.toFixed(2) + ' degrees.');
    children.push(title, description);
    svg.setAttribute('aria-labelledby', 'profile-svg-title profile-svg-description');

    for (let index = 0; index <= 4; index += 1) {
      const gridY = bottom - index / 4 * plotHeight;
      const altitude = altitudeMaximum * index / 4;
      children.push(svgElement('line', { class: 'profile-grid-line', x1: left, y1: gridY, x2: right, y2: gridY }));
      children.push(svgElement('text', { class: 'profile-axis-label', x: left - 10, y: gridY + 4, 'text-anchor': 'end' }, number.format(altitude)));

      const gridX = left + index / 4 * plotWidth;
      const distance = output.distance * (1 - index / 4);
      children.push(svgElement('line', { class: 'profile-grid-line', x1: gridX, y1: top, x2: gridX, y2: bottom }));
      children.push(svgElement('text', { class: 'profile-axis-label', x: gridX, y: bottom + 22, 'text-anchor': 'middle' }, distance.toFixed(index === 4 ? 0 : 1)));
    }

    children.push(svgElement('text', { class: 'profile-axis-title', x: 18, y: (top + bottom) / 2, transform: 'rotate(-90 18 ' + ((top + bottom) / 2) + ')', 'text-anchor': 'middle' }, 'Altitude (ft)'));
    children.push(svgElement('text', { class: 'profile-axis-title', x: (left + right) / 2, y: 294, 'text-anchor': 'middle' }, 'Distance to target (NM)'));
    children.push(svgElement('polygon', { class: 'profile-area', points: left + ',' + y(startAltitude) + ' ' + right + ',' + y(targetAltitude) + ' ' + right + ',' + bottom + ' ' + left + ',' + bottom }));
    children.push(svgElement('line', { class: 'profile-path', x1: left, y1: y(startAltitude), x2: right, y2: y(targetAltitude) }));
    children.push(svgElement('circle', { class: 'profile-marker', cx: left, cy: y(startAltitude), r: 6 }));
    children.push(svgElement('circle', { class: 'profile-marker', cx: right, cy: y(targetAltitude), r: 6 }));
    children.push(svgElement('text', { class: 'profile-point-label', x: left + 10, y: y(startAltitude) - 10 }, 'TOD · ' + number.format(startAltitude) + ' ft'));
    children.push(svgElement('text', { class: 'profile-point-label', x: right - 10, y: y(targetAltitude) - 10, 'text-anchor': 'end' }, 'TARGET · ' + number.format(targetAltitude) + ' ft'));
    svg.replaceChildren(...children);

    document.getElementById('profile-summary').textContent = output.distance.toFixed(1) + ' NM · −' + output.angle.toFixed(2) + '° · −' + number.format(Math.round(output.verticalSpeed)) + ' ft/min · ' + output.timeMinutes.toFixed(1) + ' min';
  }

  function renderCrosschecks(output, input) {
    const targetAltitude = Number(input.targetAltitude);
    const groundSpeed = Number(input.groundSpeed);
    const gradient = output.altitudeLoss / output.distance;
    document.getElementById('crosscheck-gradient').textContent = number.format(Math.round(gradient)) + ' ft/NM';
    document.getElementById('crosscheck-distance-minute').textContent = (groundSpeed / 60).toFixed(1) + ' NM/min';

    const tenThousand = document.getElementById('crosscheck-ten-thousand');
    if (Number(input.startAltitude) > 10000 && targetAltitude < 10000) {
      const crossingDistance = output.distance * (10000 - targetAltitude) / output.altitudeLoss;
      const crossingTime = crossingDistance / groundSpeed * 60;
      tenThousand.textContent = crossingDistance.toFixed(1) + ' NM remaining · ' + crossingTime.toFixed(1) + ' min';
    } else {
      tenThousand.textContent = 'Not crossed in profile';
    }

    [75, 50, 25].forEach(percent => {
      const fraction = percent / 100;
      const distance = output.distance * fraction;
      const altitude = targetAltitude + output.altitudeLoss * fraction;
      const time = distance / groundSpeed * 60;
      document.getElementById('checkpoint-distance-' + percent).textContent = distance.toFixed(1) + ' NM';
      document.getElementById('checkpoint-altitude-' + percent).textContent = number.format(Math.round(altitude)) + ' ft';
      document.getElementById('checkpoint-time-' + percent).textContent = time.toFixed(1) + ' min';
    });
    crosschecks.hidden = false;
  }

  function showResult(output, input) {
    document.getElementById('result-altitude').textContent = number.format(Math.round(output.altitudeLoss)) + ' ft';
    document.getElementById('result-distance').textContent = output.distance.toFixed(1) + ' NM';
    document.getElementById('result-angle').textContent = '−' + output.angle.toFixed(2) + '°';
    document.getElementById('result-vs').textContent = '−' + number.format(Math.round(output.verticalSpeed)) + ' ft/min';
    document.getElementById('result-time').textContent = output.timeMinutes.toFixed(1) + ' min';
    caution.textContent = output.cautions.join(' ');
    caution.hidden = output.cautions.length === 0;
    feedback.textContent = '';
    renderProfile(output, input);
    renderCrosschecks(output, input);
    try {
      const portal = JSON.parse(window.localStorage.getItem('crown-rose-portal.v1')) || {};
      window.localStorage.setItem(dashboardKeys.performance, JSON.stringify({
        flight: portal.briefing?.flight || '', calculatedAt: new Date().toISOString(),
        startAltitude: Number(input.startAltitude), targetAltitude: Number(input.targetAltitude),
        distance: output.distance, angle: output.angle, verticalSpeed: output.verticalSpeed, timeMinutes: output.timeMinutes,
      }));
    } catch { /* optional dashboard status */ }
    results.hidden = false;
    resultTitle.focus({ preventScroll: true });
  }

  const windForm = document.getElementById('wind-form');
  const windRunway = document.getElementById('wind-runway');
  const windHeading = document.getElementById('wind-runway-heading');
  const windFeedback = document.getElementById('wind-feedback');
  const windPlanSource = document.getElementById('wind-plan-source');
  const windWeatherSource = document.getElementById('wind-weather-source');
  const windSimbriefForm = document.getElementById('wind-simbrief-form');
  const windSimbriefIdentity = document.getElementById('wind-simbrief-identity');
  const loadSimbriefButton = document.getElementById('wind-load-simbrief');
  const importRunwayButton = document.getElementById('wind-import-runway');
  const refreshWeatherButton = document.getElementById('wind-refresh-weather');
  const windResultTitle = document.getElementById('wind-results-title');
  const landingWindForm = document.getElementById('landing-wind-form');
  const landingWindRunway = document.getElementById('landing-wind-runway');
  const landingWindHeading = document.getElementById('landing-wind-runway-heading');
  const landingWindResultTitle = document.getElementById('landing-wind-results-title');
  const landingImportRunwayButton = document.getElementById('landing-import-runway');
  const landingRefreshWeatherButton = document.getElementById('landing-refresh-weather');
  const landingPlanSource = document.getElementById('landing-plan-source');
  const landingWeatherSource = document.getElementById('landing-weather-source');
  const departureRunwayDataButton = document.getElementById('wind-refresh-runway-data');
  const arrivalRunwayDataButton = document.getElementById('landing-refresh-runway-data');
  const ourAirportsUrl = 'https://davidmegginson.github.io/ourairports-data/runways.csv';
  const departureAirportCode = document.getElementById('wind-departure-airport');
  const arrivalAirportCode = document.getElementById('wind-arrival-airport');
  let ourAirportsCsvPromise;
  let latestPlanData;

  function component(value, positive, negative) {
    const rounded = Math.round(Math.abs(value));
    if (rounded === 0) return '0 kt';
    return rounded + ' kt ' + (value >= 0 ? positive : negative);
  }

  function windAngleLabel(angle) {
    const absolute = Math.round(Math.abs(angle));
    if (absolute === 0) return '0° · aligned';
    if (absolute === 180) return '180° · opposite direction';
    return absolute + '° · from ' + (angle > 0 ? 'right' : 'left');
  }

  function renderWindTool(prefix, runwayInput, headingInput, resultTitleNode, showError, focusResult) {
    try {
      const output = window.CraPerformance.calculateWindComponents({
        runwayHeading: headingInput.value,
        windDirection: value(prefix + '-direction'),
        windSpeed: value(prefix + '-speed'),
        gustSpeed: value(prefix + '-gust'),
      });
      const runwayLabel = runwayInput.value.trim().toUpperCase() || 'RWY ' + Math.round(output.runwayHeading);
      resultTitleNode.textContent = runwayLabel + ' wind';
      document.getElementById(prefix + '-headwind').textContent = component(output.headwind, 'headwind', 'tailwind');
      document.getElementById(prefix + '-crosswind').textContent = component(output.crosswind, 'from right', 'from left');
      document.getElementById(prefix + '-gust-headwind').textContent = component(output.gustHeadwind, 'headwind', 'tailwind');
      document.getElementById(prefix + '-gust-crosswind').textContent = component(output.gustCrosswind, 'from right', 'from left');
      document.getElementById(prefix + '-angle').textContent = windAngleLabel(output.relativeAngle);
      document.getElementById(prefix + '-summary').textContent =
        component(output.headwind, 'headwind', 'tailwind') + ' · ' + component(output.crosswind, 'right crosswind', 'left crosswind') +
        (output.gustSpeed > output.windSpeed ? '. Gust: ' + component(output.gustHeadwind, 'headwind', 'tailwind') + ' · ' + component(output.gustCrosswind, 'right crosswind', 'left crosswind') + '.' : '.');
      windFeedback.textContent = '';
      if (focusResult) resultTitleNode.focus({ preventScroll: true });
    } catch (error) {
      if (showError) windFeedback.textContent = error.message;
    }
  }

  const renderWind = (showError, focusResult) => renderWindTool('wind', windRunway, windHeading, windResultTitle, showError, focusResult);
  const renderLandingWind = (showError, focusResult) => renderWindTool('landing-wind', landingWindRunway, landingWindHeading, landingWindResultTitle, showError, focusResult);

  function bindWindForm(formNode, runwayInput, headingInput, render) {
    runwayInput.addEventListener('input', () => {
      const heading = window.CraPerformance.parseRunwayDesignator(runwayInput.value);
      if (heading !== undefined) headingInput.value = String(heading);
      render(false, false);
    });
    formNode.addEventListener('input', event => {
      if (event.target !== runwayInput) render(true, false);
    });
    formNode.addEventListener('submit', event => {
      event.preventDefault();
      render(true, true);
    });
    formNode.addEventListener('reset', () => window.setTimeout(() => render(false, false)));
  }

  bindWindForm(windForm, windRunway, windHeading, renderWind);
  bindWindForm(landingWindForm, landingWindRunway, landingWindHeading, renderLandingWind);

  function storedSimbriefIdentity() {
    let identity = windSimbriefIdentity.value.trim();
    if (identity) return identity;
    try {
      identity = window.localStorage.getItem('crown-rose-portal.v1.simbrief-identity') ||
        window.localStorage.getItem('cra.private.simbriefPilot') || '';
    } catch { /* storage is optional */ }
    return identity.trim();
  }

  function storedPerformanceData() {
    let dashboardPlan = {}, portal = {};
    try {
      dashboardPlan = JSON.parse(window.localStorage.getItem(dashboardKeys.plan)) || {};
      portal = JSON.parse(window.localStorage.getItem('crown-rose-portal.v1')) || {};
    } catch { /* return any data read before the error */ }
    const briefing = portal.briefing || {};
    return {
      flight: dashboardPlan.flight || briefing.flight || '',
      departure: dashboardPlan.departure || briefing.departure || '',
      arrival: dashboardPlan.arrival || briefing.arrival || '',
      runway: dashboardPlan.departureRunway || briefing.departureRunway || '',
      landingRunway: dashboardPlan.arrivalRunway || briefing.runway || '',
      metar: briefing.departureMetar || '',
      arrivalMetar: briefing.arrivalMetar || '',
    };
  }

  async function fetchLatestSimbrief() {
    const identity = storedSimbriefIdentity();
    if (!identity) throw new Error('No SimBrief identity is saved. Import a flight plan on the Before Flight or Flight Plan page first.');
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    loadSimbriefButton.disabled = true;
    importRunwayButton.disabled = true;
    refreshWeatherButton.disabled = true;
    landingImportRunwayButton.disabled = true;
    landingRefreshWeatherButton.disabled = true;
    try {
      const url = new URL('https://www.simbrief.com/api/xml.fetcher.php');
      url.searchParams.set(/^\d+$/.test(identity) ? 'userid' : 'username', identity);
      url.searchParams.set('client', 'crown-rose-flight-portal');
      url.searchParams.set('json', 'v2');
      const response = await fetch(url, {
        signal: controller.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      });
      if (!response.ok) throw new Error(response.status === 400 ? 'No generated SimBrief plan was found.' : 'SimBrief is temporarily unavailable.');
      const data = window.CraPerformance.simbriefPerformanceData(await response.json());
      latestPlanData = data;
      departureAirportCode.textContent = data.departure || '----';
      arrivalAirportCode.textContent = data.arrival || '----';
      try {
        window.localStorage.setItem('crown-rose-portal.v1.simbrief-identity', identity);
        if (/^\d+$/.test(identity)) window.localStorage.setItem('cra.private.simbriefPilot', identity);
      } catch { /* identity persistence is optional */ }
      return data;
    } catch (error) {
      if (controller.signal.aborted) throw new Error('SimBrief did not respond in time.');
      if (error instanceof TypeError) throw new Error('Could not connect to SimBrief. Check your internet connection.');
      throw error;
    } finally {
      window.clearTimeout(timeout);
      loadSimbriefButton.disabled = false;
      importRunwayButton.disabled = false;
      refreshWeatherButton.disabled = false;
      landingImportRunwayButton.disabled = false;
      landingRefreshWeatherButton.disabled = false;
    }
  }

  function generatedLabel(value) {
    if (!value) return '';
    const raw = String(value);
    const numeric = /^\d{10,13}$/.test(raw) ? Number(raw) * (raw.length === 10 ? 1000 : 1) : NaN;
    const date = new Date(Number.isFinite(numeric) ? numeric : raw);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-GB', {
      dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
    }) + ' UTC';
  }

  function loadOurAirportsCsv(forceRefresh) {
    if (forceRefresh || !ourAirportsCsvPromise) {
      ourAirportsCsvPromise = fetch(ourAirportsUrl, {
        credentials: 'omit', cache: forceRefresh ? 'no-store' : 'default', referrerPolicy: 'no-referrer',
      }).then(response => {
        if (!response.ok) throw new Error('OurAirports runway data is temporarily unavailable.');
        return response.text();
      }).catch(error => {
        ourAirportsCsvPromise = undefined;
        throw error instanceof TypeError ? new Error('Could not connect to OurAirports. Manual runway inputs remain available.') : error;
      });
    }
    return ourAirportsCsvPromise;
  }

  function runwayValue(value, suffix = '') {
    return value === undefined ? '—' : Number(value).toLocaleString('en-GB', { maximumFractionDigits: 1 }) + suffix;
  }

  function surfaceName(value) {
    return ({ ASP: 'Asphalt', ASPH: 'Asphalt', CON: 'Concrete', CONC: 'Concrete', GRS: 'Grass', GRASS: 'Grass',
      TURF: 'Turf', GRE: 'Gravel', GRVL: 'Gravel', WATER: 'Water', UNK: 'Unknown' })[String(value || '').toUpperCase()] || value || '—';
  }

  function applyOurAirportsRunway(side, record) {
    const prefix = side === 'departure' ? 'wind' : 'landing';
    const headingInput = side === 'departure' ? windHeading : landingWindHeading;
    const render = side === 'departure' ? renderWind : renderLandingWind;
    const panel = document.getElementById(prefix + '-runway-data');
    document.getElementById(prefix + '-runway-data-heading').textContent = runwayValue(record.headingTrue, '°T');
    document.getElementById(prefix + '-runway-data-dimensions').textContent = record.lengthFt === undefined ? '—'
      : runwayValue(record.lengthFt, ' ft') + (record.widthFt === undefined ? '' : ' × ' + runwayValue(record.widthFt, ' ft'));
    document.getElementById(prefix + '-runway-data-surface').textContent = surfaceName(record.surface);
    document.getElementById(prefix + '-runway-data-lighting').textContent = record.lighted ? 'Lighted' : 'Not reported lighted';
    document.getElementById(prefix + '-runway-data-elevation').textContent = runwayValue(record.elevationFt, ' ft MSL');
    document.getElementById(prefix + '-runway-data-displaced').textContent = record.displacedThresholdFt ? runwayValue(record.displacedThresholdFt, ' ft') : 'None reported';
    panel.hidden = false;
    if (Number.isFinite(record.headingTrue)) {
      headingInput.value = String(Number(record.headingTrue.toFixed(1)) || 360);
      render(false, false);
    }
    document.getElementById(prefix + '-runway-data-status').textContent = 'OurAirports daily dataset · ' + record.airport + ' runway ' + record.ident +
      (Number.isFinite(record.headingTrue) ? ' · true heading applied to the calculator.' : ' · true heading unavailable; approximate heading retained.');
  }

  async function refreshOurAirportsRunways(data, sides, forceRefresh = false) {
    const requested = sides || ['departure', 'arrival'];
    const contexts = {
      departure: { airport: data?.departure, runway: windRunway.value.trim() || data?.runway, prefix: 'wind' },
      arrival: { airport: data?.arrival, runway: landingWindRunway.value.trim() || data?.landingRunway, prefix: 'landing' },
    };
    requested.forEach(side => {
      document.getElementById(contexts[side].prefix + '-runway-data-status').textContent = 'Loading OurAirports runway data…';
    });
    departureRunwayDataButton.disabled = true;
    arrivalRunwayDataButton.disabled = true;
    try {
      const airports = requested.map(side => contexts[side].airport).filter(Boolean);
      if (!airports.length) throw new Error('Load a SimBrief plan before requesting runway data.');
      const lookup = window.CraPerformance.ourAirportsRunways(await loadOurAirportsCsv(forceRefresh), airports);
      requested.forEach(side => {
        const context = contexts[side];
        const record = window.CraPerformance.findOurAirportsRunway(lookup, context.airport, context.runway);
        if (record) applyOurAirportsRunway(side, record);
        else document.getElementById(context.prefix + '-runway-data-status').textContent = context.airport && context.runway
          ? 'OurAirports has no matching open runway for ' + context.airport + ' ' + context.runway + '. Approximate heading retained.'
          : 'The SimBrief plan does not specify this runway.';
      });
    } catch (error) {
      requested.forEach(side => { document.getElementById(contexts[side].prefix + '-runway-data-status').textContent = error.message; });
    } finally {
      departureRunwayDataButton.disabled = false;
      arrivalRunwayDataButton.disabled = false;
    }
  }

  function applyRunway(data, source) {
    const runway = String(data.runway || '').trim().toUpperCase();
    const heading = window.CraPerformance.parseRunwayDesignator(runway);
    if (heading === undefined) throw new Error('The latest flight plan does not contain a valid takeoff runway.');
    departureAirportCode.textContent = data.departure || '----';
    windRunway.value = runway;
    windHeading.value = String(heading);
    windPlanSource.textContent = [data.flight, data.departure, 'runway ' + runway].filter(Boolean).join(' · ') + ' imported from ' + source + '. Verify the exact magnetic heading against the chart.';
    windFeedback.textContent = '';
    renderWind(false, false);
  }

  function applyWeather(data, source) {
    const weather = window.CraPerformance.parseMetarWind(data.metar);
    if (!weather) throw new Error('The flight plan does not contain a readable departure wind group.');
    const station = data.departure || 'Departure';
    if (weather.variable) {
      windWeatherSource.textContent = station + ' METAR reports variable wind' + (weather.issue ? ', issued ' + weather.issue : '') + ': ' + data.metar + '. Manual direction retained.';
    } else {
      if (weather.direction !== undefined) document.getElementById('wind-direction').value = String(weather.direction);
      document.getElementById('wind-speed').value = String(weather.speed);
      document.getElementById('wind-gust').value = weather.gust === undefined ? '' : String(weather.gust);
      windWeatherSource.textContent = station + ' METAR' + (weather.issue ? ', issued ' + weather.issue : '') + ' · ' + source + ': ' + data.metar +
        (weather.calm ? ' Direction retained because the reported wind is calm.' : '');
      renderWind(false, false);
    }
    windFeedback.textContent = '';
  }

  function applyLandingRunway(data, source) {
    const runway = String(data.landingRunway || '').trim().toUpperCase();
    const heading = window.CraPerformance.parseRunwayDesignator(runway);
    if (heading === undefined) throw new Error('The latest flight plan does not contain a valid landing runway.');
    arrivalAirportCode.textContent = data.arrival || '----';
    landingWindRunway.value = runway;
    landingWindHeading.value = String(heading);
    landingPlanSource.textContent = [data.flight, data.arrival, 'runway ' + runway].filter(Boolean).join(' · ') + ' imported from ' + source + '. Verify the exact magnetic heading against the chart.';
    windFeedback.textContent = '';
    renderLandingWind(false, false);
  }

  function applyArrivalWeather(data, source) {
    const weather = window.CraPerformance.parseMetarWind(data.arrivalMetar);
    if (!weather) throw new Error('The flight plan does not contain a readable arrival wind group.');
    const station = data.arrival || 'Arrival';
    if (weather.variable) {
      landingWeatherSource.textContent = station + ' METAR reports variable wind' + (weather.issue ? ', issued ' + weather.issue : '') + ': ' + data.arrivalMetar + '. Manual direction retained.';
    } else {
      if (weather.direction !== undefined) document.getElementById('landing-wind-direction').value = String(weather.direction);
      document.getElementById('landing-wind-speed').value = String(weather.speed);
      document.getElementById('landing-wind-gust').value = weather.gust === undefined ? '' : String(weather.gust);
      landingWeatherSource.textContent = station + ' METAR' + (weather.issue ? ', issued ' + weather.issue : '') + ' · ' + source + ': ' + data.arrivalMetar +
        (weather.calm ? ' Direction retained because the reported wind is calm.' : '');
      renderLandingWind(false, false);
    }
    windFeedback.textContent = '';
  }

  windSimbriefForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!windSimbriefIdentity.value.trim()) return;
    windFeedback.textContent = '';
    windPlanSource.textContent = 'Loading the latest SimBrief plan…';
    windWeatherSource.textContent = 'Loading the departure METAR…';
    landingPlanSource.textContent = 'Loading the landing runway…';
    landingWeatherSource.textContent = 'Loading the arrival METAR…';
    try {
      const data = await fetchLatestSimbrief();
      const imported = [], problems = [];
      try { applyRunway(data, 'the latest SimBrief OFP'); imported.push('takeoff runway'); }
      catch (error) { windPlanSource.textContent = ''; problems.push(error.message); }
      try { applyWeather(data, 'SimBrief latest OFP'); imported.push('departure weather'); }
      catch (error) { windWeatherSource.textContent = ''; problems.push(error.message); }
      try { applyLandingRunway(data, 'the latest SimBrief OFP'); imported.push('landing runway'); }
      catch (error) { landingPlanSource.textContent = ''; problems.push(error.message); }
      try { applyArrivalWeather(data, 'SimBrief latest OFP'); imported.push('arrival weather'); }
      catch (error) { landingWeatherSource.textContent = ''; problems.push(error.message); }
      await refreshOurAirportsRunways(data, ['departure', 'arrival']);
      const generated = generatedLabel(data.generatedAt);
      const route = data.departure && data.arrival ? data.departure + ' → ' + data.arrival : data.departure || data.arrival;
      const flight = [data.flight, route].filter(Boolean).join(' · ');
      windFeedback.textContent = imported.length
        ? [flight, 'Imported ' + imported.join(' and '), generated && 'OFP generated ' + generated].filter(Boolean).join(' · ') + (problems.length ? '. ' + problems.join(' ') : '')
        : problems.join(' ');
    } catch (error) {
      windPlanSource.textContent = '';
      windWeatherSource.textContent = '';
      landingPlanSource.textContent = '';
      landingWeatherSource.textContent = '';
      windFeedback.textContent = error.message;
    }
  });

  importRunwayButton.addEventListener('click', async () => {
    windFeedback.textContent = '';
    windPlanSource.textContent = 'Requesting the takeoff runway from the latest SimBrief flight plan…';
    try {
      const data = await fetchLatestSimbrief();
      applyRunway(data, 'the latest SimBrief OFP');
      await refreshOurAirportsRunways(data, ['departure']);
    } catch (error) {
      const stored = storedPerformanceData();
      try {
        applyRunway(stored, 'the saved flight plan');
        await refreshOurAirportsRunways(stored, ['departure']);
        windFeedback.textContent = error.message + ' Used the saved flight plan instead.';
      } catch {
        windPlanSource.textContent = '';
        windFeedback.textContent = error.message;
      }
    }
  });

  refreshWeatherButton.addEventListener('click', async () => {
    windFeedback.textContent = '';
    windWeatherSource.textContent = 'Requesting the departure METAR from the latest SimBrief flight plan…';
    try {
      applyWeather(await fetchLatestSimbrief(), 'SimBrief latest OFP');
    } catch (error) {
      const stored = storedPerformanceData();
      try {
        applyWeather(stored, 'saved briefing snapshot');
        windFeedback.textContent = error.message + ' Used the saved briefing weather instead.';
      } catch {
        windWeatherSource.textContent = '';
        windFeedback.textContent = error.message;
      }
    }
  });

  landingImportRunwayButton.addEventListener('click', async () => {
    windFeedback.textContent = '';
    landingPlanSource.textContent = 'Requesting the landing runway from the latest SimBrief flight plan…';
    try {
      const data = await fetchLatestSimbrief();
      applyLandingRunway(data, 'the latest SimBrief OFP');
      await refreshOurAirportsRunways(data, ['arrival']);
    } catch (error) {
      const stored = storedPerformanceData();
      try {
        applyLandingRunway(stored, 'the saved flight plan');
        await refreshOurAirportsRunways(stored, ['arrival']);
        windFeedback.textContent = error.message + ' Used the saved flight plan instead.';
      } catch {
        landingPlanSource.textContent = '';
        windFeedback.textContent = error.message;
      }
    }
  });

  landingRefreshWeatherButton.addEventListener('click', async () => {
    windFeedback.textContent = '';
    landingWeatherSource.textContent = 'Requesting the arrival METAR from the latest SimBrief flight plan…';
    try {
      applyArrivalWeather(await fetchLatestSimbrief(), 'SimBrief latest OFP');
    } catch (error) {
      const stored = storedPerformanceData();
      try {
        applyArrivalWeather(stored, 'saved briefing snapshot');
        windFeedback.textContent = error.message + ' Used the saved briefing weather instead.';
      } catch {
        landingWeatherSource.textContent = '';
        windFeedback.textContent = error.message;
      }
    }
  });

  departureRunwayDataButton.addEventListener('click', async () => {
    const data = latestPlanData || storedPerformanceData();
    await refreshOurAirportsRunways(data, ['departure'], true);
  });

  arrivalRunwayDataButton.addEventListener('click', async () => {
    const data = latestPlanData || storedPerformanceData();
    await refreshOurAirportsRunways(data, ['arrival'], true);
  });

  mode.addEventListener('change', () => configureMode(true));
  document.getElementById('three-degree').addEventListener('click', () => {
    mode.value = 'angle';
    configureMode(true);
    constraint.focus();
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    try {
      const input = {
        startAltitude: value('start-altitude'),
        targetAltitude: value('target-altitude'),
        groundSpeed: value('ground-speed'),
        mode: mode.value,
        constraint: constraint.value,
      };
      showResult(window.CraPerformance.calculateDescent(input), input);
    } catch (error) {
      results.hidden = true;
      crosschecks.hidden = true;
      feedback.textContent = error.message;
    }
  });

  form.addEventListener('reset', () => {
    window.setTimeout(() => {
      configureMode(false);
      results.hidden = true;
      crosschecks.hidden = true;
      feedback.textContent = '';
    });
  });

  configureMode(false);
  try {
    windSimbriefIdentity.value = window.localStorage.getItem('crown-rose-portal.v1.simbrief-identity') ||
      window.localStorage.getItem('cra.private.simbriefPilot') || '';
  } catch { /* identity preference is optional */ }
  renderWind(false, false);
  renderLandingWind(false, false);
})();
