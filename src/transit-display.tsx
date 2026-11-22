import { useEffect, useState } from 'react';
import { remote } from './remote';
import { departureChange, departureTime, nextTransitDepartures, routeCodes, transitStopParams, maxWidgetRoutes } from './transit';
import type { Departure, TransitProfile, TransitWidgetSettings } from './transit';

type TransitDisplayProps = { now: number; format: '12' | '24' } & (
  { variant?: 'alarm'; settings: TransitProfile } | { variant: 'widget'; settings: TransitWidgetSettings }
);

export function DepartureCard({ departure, now, format, walk }: {
  departure: Departure; now: number; format: '12' | '24'; walk: number | null;
}) {
  const time = new Date(departureTime(departure));
  const remaining = Math.max(0, Math.ceil((+time - now) / 60_000));
  const change = departureChange(departure);
  const departureLabel = time.toLocaleTimeString([], {
    hour: format === '24' ? '2-digit' : 'numeric', minute: '2-digit', hourCycle: format === '24' ? 'h23' : 'h12',
  });
  return <div className="transit-card" role="group" aria-label={`${departure.mode} ${departure.route}`}>
    <div className="transit-card-details">
      <div className="transit-card-route">
        <strong>{departure.route}</strong>
        {walk !== null && <span className="transit-card-walk" aria-label={`${walk} minute walk`}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="9" cy="2.4" r="1" />
            <path d="m6 6 2.5-1.5 2 2.5 2 .5M8.5 4.5 7.6 9 11 11l1 3M7.6 9 6 11l-3 3" />
          </svg>{walk}m
        </span>}
      </div>
      {change && <span className="transit-card-change">
        {change.minutes}m {change.early ? 'early' : 'late'}{change.severe ? '!' : ''}
      </span>}
      <time className="transit-card-departure" dateTime={time.toISOString()}>{departureLabel}</time>
    </div>
    <strong className="transit-card-countdown">{remaining}<small>min</small></strong>
  </div>;
}

export function TransitDisplay(props: TransitDisplayProps) {
  const { now, settings, format } = props;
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

  const rows = nextTransitDepartures(departures ?? [], routes, settings.destination, now, settings.prep);
  const status = message || (departures === undefined ? 'Checking departures…' : 'No departures');

  return <section className="transit-cards" data-multiple={rows.length > 1}
    aria-label={props.variant === 'widget' ? 'Departure widget' : 'Upcoming bus and train departures'}>
    {rows.length ? rows.map(departure => <DepartureCard key={JSON.stringify([departure.route, departure.mode, departure.destination, departure.scheduled])} departure={departure}
      now={now} format={format} walk={settings.walk} />) : <span className="transit-cards-status">{status}</span>}
  </section>;
}
