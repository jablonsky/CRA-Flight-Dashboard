(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CraVatsimModel = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const airport = value => {
    const code = String(value || '').trim().toUpperCase();
    return /^[A-Z0-9]{4}$/.test(code) ? code : '';
  };
  const callsign = value => String(value || '').trim().toUpperCase().replace(/\s+/g, '');

  function localPosition(item, icao) {
    const station = callsign(item?.callsign);
    return Boolean(icao && (station === icao || station.startsWith(icao + '_')));
  }

  function airportControllers(feed, icao) {
    const code = airport(icao);
    if (!code) return [];
    const facilityNames = new Map((feed?.facilities || []).map(item => [item.id, item.long_name]));
    return (feed?.controllers || [])
      .filter(item => localPosition(item, code))
      .map(item => ({
        callsign: callsign(item.callsign),
        frequency: String(item.frequency || '—'),
        facility: facilityNames.get(item.facility) || 'Controller',
        information: Array.isArray(item.text_atis) ? item.text_atis.filter(Boolean).join(' · ') : ''
      }))
      .sort((a, b) => a.callsign.localeCompare(b.callsign));
  }

  function airportAtis(feed, icao) {
    const code = airport(icao);
    if (!code) return [];
    return (feed?.atis || [])
      .filter(item => localPosition(item, code))
      .map(item => ({
        callsign: callsign(item.callsign),
        frequency: String(item.frequency || '—'),
        code: String(item.atis_code || '').trim().toUpperCase(),
        text: Array.isArray(item.text_atis) ? item.text_atis.filter(Boolean).join(' ') : ''
      }));
  }

  function routeTraffic(feed, departure, arrival, limit = 12) {
    const dep = airport(departure), arr = airport(arrival);
    if (!dep && !arr) return [];
    return (feed?.pilots || []).filter(pilot => {
      const plan = pilot.flight_plan || {};
      const from = airport(plan.departure), to = airport(plan.arrival);
      return from === dep || from === arr || to === dep || to === arr;
    }).map(pilot => ({
      callsign: callsign(pilot.callsign),
      aircraft: String(pilot.flight_plan?.aircraft_short || pilot.flight_plan?.aircraft || '—'),
      departure: airport(pilot.flight_plan?.departure) || '—',
      arrival: airport(pilot.flight_plan?.arrival) || '—',
      altitude: Number.isFinite(Number(pilot.altitude)) ? Number(pilot.altitude) : null,
      groundspeed: Number.isFinite(Number(pilot.groundspeed)) ? Number(pilot.groundspeed) : null
    })).sort((a, b) => a.callsign.localeCompare(b.callsign)).slice(0, Math.max(1, limit));
  }

  function ownFlight(feed, requestedCallsign) {
    const wanted = callsign(requestedCallsign);
    if (!wanted) return null;
    const live = (feed?.pilots || []).find(item => callsign(item.callsign) === wanted);
    if (live) return { state: 'online', pilot: live };
    const prefile = (feed?.prefiles || []).find(item => callsign(item.callsign) === wanted);
    return prefile ? { state: 'prefiled', pilot: prefile } : null;
  }

  function metarMap(rows) {
    const result = new Map();
    for (const row of Array.isArray(rows) ? rows : []) {
      const code = airport(row?.id);
      if (code && row?.metar) result.set(code, String(row.metar));
    }
    return result;
  }

  function summarise(feed, query, metars) {
    const departure = airport(query?.departure), arrival = airport(query?.arrival);
    if (!departure || !arrival) throw new Error('Enter valid four-character departure and arrival ICAO codes.');
    const weather = metarMap(metars);
    return {
      departure,
      arrival,
      updatedAt: feed?.general?.update_timestamp || '',
      connectedClients: Number(feed?.general?.connected_clients) || 0,
      ownFlight: ownFlight(feed, query?.callsign),
      traffic: routeTraffic(feed, departure, arrival),
      airports: [departure, arrival].map(code => ({
        code,
        controllers: airportControllers(feed, code),
        atis: airportAtis(feed, code),
        metar: weather.get(code) || ''
      }))
    };
  }

  return { airport, callsign, airportControllers, airportAtis, routeTraffic, ownFlight, metarMap, summarise };
});
