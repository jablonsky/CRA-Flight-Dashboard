(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CraFuelModel = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function number(value) {
    if (value === '' || value == null) return undefined;
    const parsed = Number(String(value).replace(/,/g, ''));
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  function durationSeconds(value) {
    if (value === '' || value == null) return undefined;
    if (typeof value === 'number' || /^\d+$/.test(String(value))) return Number(value);
    const parts = String(value).split(':').map(Number);
    if (parts.some(part => !Number.isFinite(part))) return undefined;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 3600 + parts[1] * 60;
    return undefined;
  }

  function slug(value) {
    return String(value || 'fix').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'fix';
  }

  function utcClock(value) {
    if (value === '' || value == null) return undefined;
    const text = String(value);
    const clock = text.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (clock && Number(clock[1]) < 24 && Number(clock[2]) < 60) {
      return String(Number(clock[1])).padStart(2, '0') + ':' + clock[2];
    }
    const numeric = /^\d{9,13}$/.test(text) ? Number(text) : undefined;
    const date = new Date(numeric === undefined ? text : numeric * (text.length <= 10 ? 1000 : 1));
    if (Number.isNaN(date.getTime())) return undefined;
    return String(date.getUTCHours()).padStart(2, '0') + ':' + String(date.getUTCMinutes()).padStart(2, '0');
  }

  function addUtcMinutes(value, minutes) {
    const start = clockMinutes(value);
    if (start === undefined || !Number.isFinite(Number(minutes))) return undefined;
    const total = ((start + Math.round(Number(minutes))) % 1440 + 1440) % 1440;
    return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
  }

  function clockDifferenceMinutes(actual, planned) {
    const actualMinutes = clockMinutes(actual), plannedMinutes = clockMinutes(planned);
    if (actualMinutes === undefined || plannedMinutes === undefined) return undefined;
    let difference = actualMinutes - plannedMinutes;
    if (difference > 720) difference -= 1440;
    if (difference < -720) difference += 1440;
    return difference;
  }

  function punctualityStatus(value) {
    if (!Number.isFinite(value)) return { category: 'neutral', label: 'No time recorded' };
    if (value < -15) return { category: 'early', label: 'Very early — check stand availability' };
    if (value < 0) return { category: 'good', label: 'Ahead of schedule' };
    if (value < 15) return { category: 'good', label: 'On time' };
    if (value < 30) return { category: 'caution', label: 'Delayed' };
    return { category: 'danger', label: 'Significantly delayed' };
  }

  // SimBrief ICAO identifiers and common aircraft display names.
  function aircraftFamily(value) {
    const text = String(value || '').toUpperCase().trim();
    const token = text.replace(/[^A-Z0-9]/g, '');
    if (/E75L|E75S|E175|ERJ175|ERJ170200|EMBRAER175/.test(token)) return 'E175';
    if (/A320|A20N|A32NX/.test(token)) return 'A320';
    return 'OTHER';
  }

  function fuelPlan(raw) {
    if (!raw?.origin?.icao_code || !raw?.destination?.icao_code) throw new Error('SimBrief did not return a usable flight plan.');
    const general = raw.general || {};
    const fuel = raw.fuel || {};
    const params = raw.params || {};
    const times = raw.times || {};
    const flight = general.icao_airline && general.flight_number
      ? String(general.icao_airline) + String(general.flight_number)
      : String(general.flight_number || raw.atc?.callsign || '');
    const units = /lb/i.test(params.units || '') ? 'lb' : 'kg';
    const generatedAt = String(params.time_generated || '');
    const planRamp = number(fuel.plan_ramp);
    const planTakeoff = number(fuel.plan_takeoff);
    const planLanding = number(fuel.plan_landing);
    const reserve = number(fuel.reserve) || 0;
    const alternate = number(fuel.alternate_burn) || 0;
    const referenceMinimum = reserve + alternate || reserve || undefined;
    const taxiOutSeconds = durationSeconds(times.taxi_out);
    const taxiInSeconds = durationSeconds(times.taxi_in);
    const enrouteSeconds = durationSeconds(times.est_time_enroute);
    const plannedOutUtc = utcClock(times.est_out || times.sched_out);
    const plannedTakeoffUtc = utcClock(times.est_off || times.sched_off) ||
      addUtcMinutes(plannedOutUtc, taxiOutSeconds === undefined ? undefined : taxiOutSeconds / 60);
    const plannedLandingUtc = utcClock(times.est_on || times.sched_on) ||
      addUtcMinutes(plannedTakeoffUtc, enrouteSeconds === undefined ? undefined : enrouteSeconds / 60);
    const plannedInUtc = utcClock(times.est_in || times.sched_in) ||
      addUtcMinutes(plannedLandingUtc, taxiInSeconds === undefined ? undefined : taxiInSeconds / 60);
    const checkpoints = [];

    if (planRamp !== undefined) checkpoints.push({
      id: 'block', label: 'Engine start / block', phase: 'PRE', plannedFuel: planRamp,
      minimumFuel: number(fuel.min_takeoff), plannedElapsedSeconds: undefined, plannedUtc: plannedOutUtc,
    });
    if (planTakeoff !== undefined) checkpoints.push({
      id: 'takeoff', label: 'After taxi / takeoff', phase: 'TO', plannedFuel: planTakeoff,
      minimumFuel: number(fuel.min_takeoff), plannedElapsedSeconds: 0, plannedUtc: plannedTakeoffUtc,
    });

    const navlog = Array.isArray(raw.navlog) ? raw.navlog : Array.isArray(raw.navlog?.fix) ? raw.navlog.fix : [];
    navlog.forEach((fix, index) => {
      const label = String(fix.ident || fix.name || '').trim();
      if (!label) return;
      const plannedFuel = number(fix.fuel_plan_onboard);
      const minimumFuel = number(fix.fuel_min_onboard);
      if (plannedFuel === undefined) return;
      checkpoints.push({
        id: 'fix-' + index + '-' + slug(label), label,
        phase: String(fix.stage || fix.type || 'ENR').toUpperCase(),
        plannedFuel, minimumFuel, plannedElapsedSeconds: durationSeconds(fix.time_total),
        plannedUtc: addUtcMinutes(plannedTakeoffUtc, durationSeconds(fix.time_total) / 60),
      });
    });

    const last = checkpoints.at(-1);
    if (planLanding !== undefined && (!last || last.label !== raw.destination.icao_code || last.plannedFuel !== planLanding)) {
      checkpoints.push({
        id: 'landing', label: 'Arrival / landing', phase: 'ARR', plannedFuel: planLanding,
        minimumFuel: referenceMinimum, plannedElapsedSeconds: enrouteSeconds, plannedUtc: plannedLandingUtc,
      });
    }
    if (checkpoints.length < 2) throw new Error('This SimBrief plan does not contain a fuelled navigation log. Generate it with a detailed navlog and try again.');

    return {
      signature: [flight, raw.origin.icao_code, raw.destination.icao_code, generatedAt || params.request_id || 'latest'].join('|'),
      flight, departure: String(raw.origin.icao_code), arrival: String(raw.destination.icao_code),
      aircraft: String(raw.aircraft?.icaocode || raw.aircraft?.name || ''), units, generatedAt,
      planRamp, planTakeoff, planLanding, referenceMinimum, reserve, alternate, checkpoints,
      plannedOutUtc, plannedTakeoffUtc, plannedLandingUtc, plannedInUtc, taxiInSeconds, enrouteSeconds,
    };
  }

  function clockMinutes(value) {
    const match = String(value || '').match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return undefined;
    const hours = Number(match[1]), minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return undefined;
    return hours * 60 + minutes;
  }

  function timeVarianceMinutes(takeoffTime, actualTime, plannedElapsedSeconds) {
    const start = clockMinutes(takeoffTime), current = clockMinutes(actualTime);
    if (start === undefined || current === undefined || plannedElapsedSeconds === undefined) return undefined;
    let elapsed = current - start;
    if (elapsed < 0) elapsed += 24 * 60;
    return elapsed - plannedElapsedSeconds / 60;
  }

  function analyseFuel(plan, entries) {
    const takeoffTime = entries?.takeoff?.actualTime;
    let previous;
    const rows = plan.checkpoints.map(checkpoint => {
      const entry = entries?.[checkpoint.id] || {};
      const actualFuel = number(entry.actualFuel);
      const deviation = actualFuel !== undefined && checkpoint.plannedFuel !== undefined
        ? actualFuel - checkpoint.plannedFuel : undefined;
      const plannedUtc = checkpoint.plannedUtc || addUtcMinutes(takeoffTime,
        checkpoint.plannedElapsedSeconds === undefined ? undefined : checkpoint.plannedElapsedSeconds / 60);
      const row = {
        ...checkpoint, actualFuel, actualTime: entry.actualTime || '', note: entry.note || '', deviation,
        plannedUtc,
        projectedLanding: deviation !== undefined && plan.planLanding !== undefined ? plan.planLanding + deviation : undefined,
        timeVariance: clockDifferenceMinutes(entry.actualTime, plannedUtc),
      };
      if (actualFuel !== undefined && previous) {
        row.actualBurn = previous.actualFuel - actualFuel;
        if (previous.plannedFuel !== undefined && checkpoint.plannedFuel !== undefined) {
          row.plannedBurn = previous.plannedFuel - checkpoint.plannedFuel;
          row.burnVariance = row.actualBurn - row.plannedBurn;
        }
      }
      if (actualFuel !== undefined) previous = row;
      return row;
    });
    const recorded = rows.filter(row => row.actualFuel !== undefined);
    const latest = recorded.at(-1);
    const previousRecorded = recorded.at(-2);
    const timed = rows.filter(row => row.timeVariance !== undefined);
    const latestTime = timed.at(-1);
    const previousTime = timed.at(-2);
    const landing = [...rows].reverse().find(row => row.plannedElapsedSeconds !== undefined);
    const remainingMinutes = latestTime && landing && latestTime.plannedElapsedSeconds !== undefined
      ? Math.max(0, landing.plannedElapsedSeconds - latestTime.plannedElapsedSeconds) / 60 : undefined;
    const projectedLandingUtc = latestTime ? addUtcMinutes(latestTime.actualTime, remainingMinutes) : undefined;
    const projectedInUtc = projectedLandingUtc && plan.taxiInSeconds !== undefined
      ? addUtcMinutes(projectedLandingUtc, plan.taxiInSeconds / 60)
      : latestTime && plan.plannedInUtc ? addUtcMinutes(plan.plannedInUtc, latestTime.timeVariance) : undefined;
    const timeChange = latestTime && previousTime ? latestTime.timeVariance - previousTime.timeVariance : undefined;
    let timeLevel = 'neutral';
    let timeStatus = 'No time recorded';
    let timeMessage = 'Enter actual takeoff UTC and waypoint UTC times to monitor progress against the SimBrief plan.';
    if (latestTime) {
      const absolute = Math.abs(latestTime.timeVariance);
      const timing = absolute === 0 ? 'on time' : absolute + ' min ' + (latestTime.timeVariance < 0 ? 'early' : 'late');
      const punctuality = punctualityStatus(latestTime.timeVariance);
      timeLevel = punctuality.category;
      timeStatus = punctuality.label;
      timeMessage = latestTime.label + ' is ' + timing + '. ' + punctuality.label + '.';
      if (timeChange !== undefined && Math.abs(timeChange) >= 1) {
        timeMessage += ' ' + Math.abs(timeChange) + ' min ' + (timeChange < 0 ? 'recovered' : 'lost') + ' since the previous time check.';
      }
    }
    const margin = latest?.projectedLanding !== undefined && plan.referenceMinimum !== undefined
      ? latest.projectedLanding - plan.referenceMinimum : undefined;
    const threshold = Math.max(50, (plan.planRamp || 0) * 0.005);
    let level = 'neutral';
    let message = 'Enter actual fuel at a checkpoint to compare it with the SimBrief plan.';
    if (latest) {
      const direction = latest.deviation >= 0 ? 'above' : 'below';
      message = Math.abs(Math.round(latest.deviation)).toLocaleString('en-GB') + ' ' + plan.units + ' ' + direction + ' plan at ' + latest.label + '.';
      if (latest.projectedLanding !== undefined) message += ' Projected landing fuel: ' + Math.round(latest.projectedLanding).toLocaleString('en-GB') + ' ' + plan.units + '.';
      if (margin !== undefined && margin < 0) {
        level = 'danger';
        message += ' Projection is below the SimBrief alternate-plus-reserve reference.';
      } else if (latest.deviation < -threshold) {
        level = 'caution';
        message += ' Fuel is materially below the planned profile.';
      } else level = 'good';
      if (previousRecorded && latest.deviation < previousRecorded.deviation - threshold) message += ' The deviation has worsened since the previous recorded checkpoint.';
    }
    return {
      rows, latest, recordedCount: recorded.length, margin, level, message,
      latestTime, timeRecordedCount: timed.length, projectedLandingUtc, projectedInUtc,
      timeChange, timeLevel, timeStatus, timeMessage,
    };
  }

  return {
    fuelPlan, analyseFuel, durationSeconds, timeVarianceMinutes, aircraftFamily,
    utcClock, addUtcMinutes, clockDifferenceMinutes, punctualityStatus,
  };
});
