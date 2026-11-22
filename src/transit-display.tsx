import { useEffect, useState } from 'react';
import { remote } from './remote';
import { departureChange, departureTime, routeCodes, transitOptions, transitStopParams } from './transit';
import type { Departure, TransitProfile } from './transit';

export function TransitDisplay({ settings, now }: { settings: TransitProfile; now: number }) {
  const [departures, setDepartures] = useState<Departure[]>();
  const [message, setMessage] = useState('');
  const routes = routeCodes(settings.routes);
  const params = new URLSearchParams({
    ...(settings.stop ? transitStopParams(settings.stop) : {}), routes: routes.join(','),
  }).toString();

  useEffect(() => {
    let stopped = false;
    let pending = false;
    let timer = 0;
    async function refresh() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const results = await remote<Departure[]>('/api/transit?' + params);
        if (!stopped) { setDepartures(results); setMessage(''); }
      } catch (error) {
        if (!stopped) { setDepartures(undefined); setMessage((error as Error).message); }
      } finally {
        pending = false;
        if (!stopped && !document.hidden) timer = window.setTimeout(refresh, 60_000);
      }
    }
    function visibility() {
      window.clearTimeout(timer);
      if (!document.hidden) void refresh();
    }
    void refresh();
    document.addEventListener('visibilitychange', visibility);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [params]);

  const rows = transitOptions(departures ?? [], routes, settings.destination, settings.walk, now);
  const empty = departures?.length && settings.destination.trim()
    ? `No upcoming ${routes.join(', ')} departures matching “${settings.destination.trim()}”`
    : `No upcoming ${routes.join(', ')} departures at this stop`;
  const inMinutes = (milliseconds: number) => Math.max(0, Math.ceil(milliseconds / 60_000));

  return <section className="transit-status" aria-label="Upcoming bus and train departures">
    {rows.length ? rows.map(({ next, backup }) => {
      const until = departureTime(next) - now;
      const walk = until - settings.walk * 60_000;
      const change = departureChange(next);
      return <div key={next.route}>
        <div className="transit-departure">
          <strong>{next.mode} {next.route} in {inMinutes(until)} min</strong>
          {next.estimated === null && <span className="transit-tagline"> · Scheduled</span>}
          {change && <span className={change.severe ? 'transit-disruption' : undefined}>
            {' · '}{change.minutes} min {change.early ? 'early' : 'late'}{change.severe ? ' !' : ''}
          </span>}
        </div>
        <div className="transit-tagline">
          {settings.walk} min walk · {walk < 0 ? 'Too soon for the walk' : walk < 60_000 ? 'Leave now' : `Leave in ${Math.floor(walk / 60_000)} min`}
          {backup ? ` · Next ${backup.route} in ${inMinutes(departureTime(backup) - now)} min` : ' · No later service listed'}
        </div>
      </div>;
    }) : <span className="transit-tagline">{message || (departures ? empty : 'Checking departures…')}</span>}
  </section>;
}
