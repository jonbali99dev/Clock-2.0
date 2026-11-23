import { useEffect, useRef, useState } from 'react';
import { activeAt } from './features';
import { flightAirline, flightHeadline } from './flights';
import type { Aircraft, FlightDetails, FlightRoute, FlightSettings } from './flights';

type Pass = { aircraft: Aircraft; pass: number; expires: number; route?: FlightRoute | null };

export function FlightDisplay({ settings, now, paused = false }: { settings: FlightSettings; now: Date; paused?: boolean }) {
  const [pass, setPass] = useState<Pass>();
  const shown = useRef(new Map<string, number>());
  const enabled = !paused && settings.enabled && activeAt(settings.period, now);
  useEffect(() => {
    if (!enabled || settings.lat === null || settings.lon === null) return;
    const coords = `lat=${settings.lat}&lon=${settings.lon}`;
    const controller = new AbortController();
    let timer = 0;
    let inflight = false;
    let backoff = 15_000;
    async function poll() {
      if (document.visibilityState !== 'visible' || inflight || controller.signal.aborted) return;
      window.clearTimeout(timer);
      inflight = true;
      try {
        const reply = await fetch(`/api/flights?${coords}&radius=${settings.radius}`, { signal: controller.signal });
        if (!reply.ok) throw new Error('Flight feed unavailable');
        const candidates: Aircraft[] = await reply.json();
        if (controller.signal.aborted) return;
        const time = Date.now();
        for (const [id, timeShown] of shown.current) if (time - timeShown > 30 * 60_000) shown.current.delete(id);
        const aircraft = candidates.find(item => !shown.current.has(item.id));
        if (aircraft) {
          shown.current.set(aircraft.id, time);
          const passTime = time + aircraft.seconds * 1000;
          setPass({ aircraft, pass: passTime, expires: Math.max(time, passTime) + settings.seconds * 1000 });
          if (settings.details.route && /^[A-Z0-9]{3,10}$/.test(aircraft.callsign)) {
            fetch(`/api/flights?${coords}&route=${encodeURIComponent(aircraft.callsign)}`, { signal: controller.signal })
              .then(response => response.ok ? response.json() : null)
              .then(result => {
                const route: FlightRoute | undefined = result?.routeDetails;
                if (route && !controller.signal.aborted) {
                  setPass(current => current?.aircraft.id === aircraft.id ? { ...current, route } : current);
                }
              }).catch(() => {});
          }
        }
        backoff = 15_000;
      } catch { backoff = Math.min(backoff * 2, 120_000); }
      finally {
        inflight = false;
        if (!controller.signal.aborted && document.visibilityState === 'visible') timer = window.setTimeout(poll, backoff);
      }
    }
    const visibility = () => {
      if (document.visibilityState === 'visible') void poll();
      else window.clearTimeout(timer);
    };
    void poll();
    document.addEventListener('visibilitychange', visibility);
    return () => { controller.abort(); window.clearTimeout(timer); document.removeEventListener('visibilitychange', visibility); };
  }, [enabled, settings.lat, settings.lon, settings.radius, settings.seconds, settings.details.route]);

  if (!enabled || !pass || +now > pass.expires) return null;
  return <FlightOverlay aircraft={pass.aircraft} route={pass.route} relative={Math.round((pass.pass - +now) / 1000)}
    details={settings.details} />;
}

export function FlightOverlay({ aircraft, route, relative, details, sample = false }: {
  aircraft: Pick<Aircraft, 'callsign' | 'registration' | 'type' | 'altitude' | 'distance'>;
  route?: FlightRoute | null; relative: number; details: FlightDetails; sample?: boolean;
}) {
  const status = relative > 7 ? 'Approaching' : relative < -15 ? 'Recently overhead' : 'Passing overhead';
  const showAircraft = details.aircraft && !!aircraft.type;
  const visibleRoute = details.route ? route : undefined;
  const identifier = aircraft.callsign || aircraft.registration || 'Unidentified flight';
  return <aside className="flight-overlay" aria-label={sample ? 'Aircraft overhead preview' : 'Aircraft overhead'}>
    <p className="flight-airline">{flightAirline(aircraft.callsign, visibleRoute)}</p>
    <h2>{flightHeadline(identifier, visibleRoute)}</h2>
    {(visibleRoute || details.status) && <p className="flight-status">
      {visibleRoute && 'Estimated route'}{visibleRoute && details.status && ' · '}{details.status && status}
    </p>}
    {(showAircraft || details.altitude || details.distance) && <dl>
      {showAircraft && <div><dt>Aircraft</dt><dd>{aircraft.type}</dd></div>}
      {details.altitude && <div><dt>Altitude</dt><dd>{aircraft.altitude.toLocaleString()} m</dd></div>}
      {details.distance && <div><dt>Closest pass</dt><dd>{aircraft.distance < .1
        ? Math.round(aircraft.distance * 1000) + ' m' : aircraft.distance.toFixed(1) + ' km'}</dd></div>}
    </dl>}
    {sample ? <small>Sample flight</small>
      : <small><a href="https://adsb.lol/" target="_blank" rel="noreferrer">adsb.lol</a> · ODbL
        {visibleRoute?.source === 'adsbdb' && <> · <a href="https://adsbdb.com/" target="_blank" rel="noreferrer">adsbdb.com</a></>}
      </small>}
  </aside>;
}
