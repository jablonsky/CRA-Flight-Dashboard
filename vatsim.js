(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const model = window.CraVatsimModel;
  const dataUrl = 'https://data.vatsim.net/v3/vatsim-data.json';
  const metarBase = 'https://metar.vatsim.net/';
  const refreshInterval = 15000;
  let timer, controller;

  const el = {
    routeForm: $('vatsim-route-form'), simbriefForm: $('vatsim-simbrief-form'),
    departure: $('vatsim-departure'), arrival: $('vatsim-arrival'), callsign: $('vatsim-callsign'), identity: $('vatsim-simbrief-identity'),
    auto: $('vatsim-auto-refresh'), status: $('vatsim-status'), dot: $('vatsim-network-dot'), state: $('vatsim-network-state'), time: $('vatsim-feed-time'),
    clients: $('vatsim-client-count'), flightState: $('vatsim-flight-state'), flightDetail: $('vatsim-flight-detail'), trafficCount: $('vatsim-traffic-count'), trafficBody: $('vatsim-traffic-body')
  };

  function textNode(tag, value, className) {
    const node = document.createElement(tag);
    node.textContent = value;
    if (className) node.className = className;
    return node;
  }
  function query() { return { departure: el.departure.value, arrival: el.arrival.value, callsign: el.callsign.value }; }
  function setState(label, kind) { el.state.textContent = label; el.dot.className = 'network-dot' + (kind ? ' is-' + kind : ''); }
  function schedule() { clearTimeout(timer); if (el.auto.checked) timer = setTimeout(refresh, refreshInterval); }
  function number(value) { return new Intl.NumberFormat().format(value); }

  function renderAirport(card, airport) {
    card.querySelector('.vatsim-airport-code').textContent = airport.code;
    const metar = card.querySelector('.vatsim-metar p');
    metar.textContent = airport.metar || 'No METAR returned.';
    const controllers = card.querySelector('.vatsim-controller-list');
    controllers.replaceChildren();
    if (!airport.controllers.length) controllers.append(textNode('p', 'No local airport controllers are currently shown online.', 'empty-state'));
    for (const item of airport.controllers) {
      const row = document.createElement('article');
      const head = document.createElement('div');
      head.append(textNode('strong', item.callsign), textNode('span', item.frequency));
      row.append(head, textNode('small', item.facility));
      if (item.information) row.append(textNode('p', item.information));
      controllers.append(row);
    }
    const atis = card.querySelector('.vatsim-atis-list');
    atis.replaceChildren();
    if (!airport.atis.length) atis.append(textNode('p', 'No published airport ATIS is currently shown online.', 'empty-state'));
    for (const item of airport.atis) {
      const row = document.createElement('article');
      const head = document.createElement('div');
      head.append(textNode('strong', item.callsign + (item.code ? ' · Information ' + item.code : '')), textNode('span', item.frequency));
      row.append(head, textNode('p', item.text || 'ATIS text not supplied.'));
      atis.append(row);
    }
  }

  function renderFlight(match, requested) {
    if (!requested) { el.flightState.textContent = 'Enter a callsign'; el.flightDetail.textContent = 'Optional live-flight lookup'; return; }
    if (!match) { el.flightState.textContent = 'Not found'; el.flightDetail.textContent = requested + ' is not online or prefiled.'; return; }
    const pilot = match.pilot, plan = pilot.flight_plan || {};
    el.flightState.textContent = match.state === 'online' ? 'Online now' : 'Plan prefiled';
    const position = match.state === 'online' ? ' · ' + number(Number(pilot.altitude) || 0) + ' ft · ' + number(Number(pilot.groundspeed) || 0) + ' kt' : '';
    el.flightDetail.textContent = pilot.callsign + ' · ' + (plan.departure || '—') + ' → ' + (plan.arrival || '—') + position;
  }

  function renderTraffic(items) {
    el.trafficBody.replaceChildren();
    if (!items.length) {
      const row = document.createElement('tr'), cell = document.createElement('td'); cell.colSpan = 5; cell.textContent = 'No matching online traffic is currently shown.'; row.append(cell); el.trafficBody.append(row); return;
    }
    for (const item of items) {
      const row = document.createElement('tr');
      [item.callsign, item.aircraft, item.departure + ' → ' + item.arrival, item.altitude == null ? '—' : number(item.altitude) + ' ft', item.groundspeed == null ? '—' : number(item.groundspeed) + ' kt'].forEach(value => row.append(textNode('td', value)));
      el.trafficBody.append(row);
    }
  }

  function render(summary) {
    el.clients.textContent = number(summary.connectedClients);
    el.trafficCount.textContent = String(summary.traffic.length);
    renderFlight(summary.ownFlight, model.callsign(el.callsign.value));
    document.querySelectorAll('.vatsim-airport').forEach((card, index) => renderAirport(card, summary.airports[index]));
    renderTraffic(summary.traffic);
    const updated = new Date(summary.updatedAt);
    el.time.textContent = Number.isNaN(updated.valueOf()) ? '' : 'Feed updated ' + updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  async function fetchJson(url, signal) {
    const response = await fetch(url, { signal, cache: 'no-store', credentials: 'omit' });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.json();
  }

  async function refresh(event) {
    event?.preventDefault();
    clearTimeout(timer); controller?.abort();
    const departure = model.airport(el.departure.value), arrival = model.airport(el.arrival.value);
    if (!departure || !arrival) { el.status.textContent = 'Enter valid four-character ICAO codes for both airports.'; setState('Route needed', 'error'); return; }
    el.departure.value = departure; el.arrival.value = arrival; el.callsign.value = model.callsign(el.callsign.value);
    const request = new AbortController(); controller = request; setState('Refreshing…', 'loading'); el.status.textContent = 'Requesting the current VATSIM feed…';
    const timeout = setTimeout(() => request.abort(), 20000);
    try {
      const [feed, metars] = await Promise.all([
        fetchJson(dataUrl, request.signal),
        fetchJson(metarBase + encodeURIComponent(departure + ',' + arrival) + '?format=json', request.signal).catch(() => [])
      ]);
      if (controller !== request) return;
      render(model.summarise(feed, query(), metars));
      setState('Live data loaded', 'online'); el.status.textContent = 'Network information refreshed. Automatic updates remain session-only.';
    } catch (error) {
      if (controller !== request) return;
      setState('Refresh failed', 'error');
      el.status.textContent = error.name === 'AbortError' ? 'The VATSIM request timed out or was cancelled.' : 'Could not load VATSIM data: ' + error.message + '. Check network access and try again.';
    } finally { clearTimeout(timeout); if (controller === request) { controller = undefined; schedule(); } }
  }

  el.routeForm.addEventListener('submit', refresh);
  el.auto.addEventListener('change', schedule);
  el.simbriefForm.addEventListener('submit', async event => {
    event.preventDefault();
    const identity = el.identity.value.trim();
    if (!identity) return;
    el.status.textContent = 'Importing the latest SimBrief route…';
    try {
      const plan = await fetchJson(window.CraModel.simbriefUrl(identity));
      const values = window.CraModel.readSimbriefPlan(plan);
      el.departure.value = values.departure || '';
      el.arrival.value = values.arrival || '';
      if (values.flight) el.callsign.value = values.flight;
      el.status.textContent = 'Imported ' + values.departure + ' → ' + values.arrival + ' from SimBrief.';
      await refresh();
    } catch (error) { el.status.textContent = 'Could not import SimBrief route: ' + error.message; }
  });
})();
