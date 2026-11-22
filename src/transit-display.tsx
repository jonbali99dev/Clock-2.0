import { useEffect, useState } from 'react';
import { remote } from './remote';
import { departureChange, departureTime, routeCodes, transitOptions, transitStopParams, widgetDepartures, maxWidgetRoutes } from './transit';
import type { Departure, TransitProfile, TransitWidgetSettings } from './transit';

type TransitDisplayProps = { now: number } & (
  { variant?: 'alarm'; settings: TransitProfile } | { variant: 'widget'; settings: TransitWidgetSettings }
);

export function TransitDisplay(props: TransitDisplayProps) {
  const { now, settings } = props;
  const [departures, setDepartures] = useState<Departure[]>();
  const [message, setMessage] = useState('');
  const routes = routeCodes(settings.routes, props.variant === 'widget' ? maxWidgetRoutes : undefined);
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

  const empty = departures?.length && settings.destination.trim()
    ? `No upcoming ${routes.join(', ')} departures matching “${settings.destination.trim()}”`
    : `No upcoming ${routes.join(', ')} departures at this stop`;
  const inMinutes = (milliseconds: number) => Math.max(0, Math.ceil(milliseconds / 60_000));

  const status = message || (departures ? empty : 'Checking departures…');

  if (props.variant === 'widget') {
    const services = widgetDepartures(departures ?? [], routes, settings.destination, now);
    const minutes = (service: Departure) => inMinutes(departureTime(service) - now);
    return <section className="transit-widget" aria-label="Departure widget">
      {services.length ? services.map(([next, ...following]) => <div className="transit-widget-card" key={next.route} role="group"
        aria-label={`${next.mode} ${next.route}`}>
        <div className="transit-widget-heading">
          <span aria-hidden="true">{next.mode === 'Bus' ? '🚌' : '🚆'}</span><strong>{next.route}</strong>
        </div>
        <div className="transit-widget-times">
          <strong>{minutes(next)} <small>min</small></strong>
          {following.length > 0 && <span aria-label="Following departures">
            {following.map(service => minutes(service)).join(' · ')} min
          </span>}
        </div>
      </div>) : <span className="transit-tagline">{status}</span>}
    </section>;
  }

  const walkMinutes = props.settings.walk;
  const rows = transitOptions(departures ?? [], routes, settings.destination, walkMinutes, now);
  return <section className="transit-status" aria-label="Upcoming bus and train departures">
    {rows.length ? rows.map(({ next, backup }) => {
      const until = departureTime(next) - now;
      const walk = until - walkMinutes * 60_000;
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
          {walkMinutes} min walk · {walk < 0 ? 'Too soon for the walk' : walk < 60_000 ? 'Leave now' : `Leave in ${Math.floor(walk / 60_000)} min`}
          {backup ? ` · Next ${backup.route} in ${inMinutes(departureTime(backup) - now)} min` : ' · No later service listed'}
        </div>
      </div>;
    }) : <span className="transit-tagline">{status}</span>}
  </section>;
}
