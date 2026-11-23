import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { activeAt } from './features';
import { flightAirline, flightAirlineCode, flightAircraftModel, flightHeadline } from './flights';
import type { Aircraft, FlightDetails, FlightRoute, FlightSettings } from './flights';

type Pass = { aircraft: Aircraft; started: number; expires: number; route?: FlightRoute | null };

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
          setPass({ aircraft, started: time, expires: Math.max(time, passTime) + settings.seconds * 1000 });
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
  return <FlightOverlay key={pass.started} aircraft={pass.aircraft} route={pass.route}
    duration={pass.expires - pass.started} started={pass.started} details={settings.details} size={settings.size} />;
}

function AirlineLogo({ code }: { code: string }) {
  const [failed, setFailed] = useState(false);
  return <span className="flight-logo" aria-hidden="true">{failed ? code :
    <img src={`https://images.kiwi.com/airlines/64/${code}.png`} alt="" referrerPolicy="no-referrer"
      onError={() => setFailed(true)} />}
  </span>;
}

export function FlightOverlay({ aircraft, route, duration, started, details, size, sample = false }: {
  aircraft: Pick<Aircraft, 'callsign' | 'registration' | 'type' | 'model' | 'altitude' | 'distance'>;
  route?: FlightRoute | null; duration: number; started?: number; details: FlightDetails; size: number; sample?: boolean;
}) {
  const [elapsed] = useState(() => started === undefined ? 0 : Math.max(0, Date.now() - started));
  const visibleRoute = details.route ? route : undefined;
  const flightCode = details.code ? route?.flightCode || aircraft.callsign || aircraft.registration : '';
  const headline = flightHeadline(flightCode || 'Aircraft overhead', visibleRoute);
  const airline = flightAirline(aircraft.callsign, route);
  const showCode = visibleRoute && flightCode;
  const model = details.aircraft && flightAircraftModel(aircraft.type, aircraft.model);
  const logo = flightAirlineCode(aircraft.callsign, route);
  const style = { '--flight-scale': size / 100, '--flight-duration': `${duration}ms`,
    '--flight-delay': `-${elapsed}ms` } as CSSProperties;
  return <aside className="flight-overlay" style={style} aria-label={sample ? 'Aircraft overhead preview' : 'Aircraft overhead'}>
    <div className="flight-plane-lane" aria-hidden="true">
      <span className="flight-plane-track"><span className="flight-plane">✈︎</span></span>
    </div>
    {airline !== headline && <p className="flight-airline">
      {logo && <AirlineLogo key={logo} code={logo} />}
      <span>{airline}</span>
    </p>}
    <h2>{headline}</h2>
    {visibleRoute && <p className="flight-estimate">Estimated route</p>}
    {(showCode || model || details.altitude || details.distance) && <dl>
      {showCode && <div><dt>Flight</dt><dd>{flightCode}</dd></div>}
      {model && <div><dt>Aircraft</dt><dd>{model}</dd></div>}
      {details.altitude && <div><dt>Altitude</dt><dd>{aircraft.altitude.toLocaleString()} m</dd></div>}
      {details.distance && <div><dt>Closest pass</dt><dd>{aircraft.distance < .1
        ? Math.round(aircraft.distance * 1000) + ' m' : aircraft.distance.toFixed(1) + ' km'}</dd></div>}
    </dl>}
    {sample ? <small>Sample flight</small>
      : <small><a href="https://adsb.lol/" target="_blank" rel="noreferrer">adsb.lol</a> · ODbL
        {route?.source === 'adsbdb' && <> · <a href="https://adsbdb.com/" target="_blank" rel="noreferrer">adsbdb.com</a></>}
      </small>}
  </aside>;
}
