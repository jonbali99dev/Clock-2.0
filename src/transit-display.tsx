import { useEffect, useState } from 'react';
import { remote } from './remote';
import { departureChange, departureTime, nextTransitDepartures, routeCodes, transitStopParams, maxWidgetRoutes } from './transit';
import type { Departure, TransitProfile, TransitWidgetSettings } from './transit';

type TransitDisplayProps = { now: number; format: '12' | '24' } & (
  { variant?: 'alarm'; settings: TransitProfile } | { variant: 'widget'; settings: TransitWidgetSettings }
);

function DepartureCard({ departure, now, format, walk }: {
  departure: Departure; now: number; format: '12' | '24'; walk: number | null;
}) {
  const time = new Date(departureTime(departure));
  const remaining = Math.max(0, Math.ceil((+time - now) / 60_000));
  const change = departureChange(departure);
  const departureLabel = time.toLocaleTimeString([], {
    hour: format === '24' ? '2-digit' : 'numeric', minute: '2-digit', hourCycle: format === '24' ? 'h23' : 'h12',
  });
  return <div className="transit-card" role="group" aria-label={`${departure.mode} ${departure.route}`}>
    <strong className="transit-card-countdown">{remaining}<small>min</small></strong>
    <div className="transit-card-details">
      <div className="transit-card-route">
        <strong>{departure.route}</strong>
        {walk !== null && <span aria-label={`${walk} minute walk`}>({walk} min)</span>}
      </div>
      <div className="transit-card-departure">
        <time dateTime={time.toISOString()}>{departureLabel}</time>
        {change && <span className="transit-card-change">
          {change.minutes}m {change.early ? 'early' : 'late'}{change.severe ? '!' : ''}
        </span>}
      </div>
    </div>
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

  const rows = nextTransitDepartures(departures ?? [], routes, settings.destination, now);
  if (props.variant !== 'widget') rows.sort((a, b) => departureTime(a) - departureTime(b));
  const status = message || (departures === undefined ? 'Checking departures…' : 'No departures');

  return <section className="transit-cards" data-multiple={rows.length > 1}
    aria-label={props.variant === 'widget' ? 'Departure widget' : 'Upcoming bus and train departures'}>
    {rows.length ? rows.map(departure => <DepartureCard key={departure.route} departure={departure}
      now={now} format={format} walk={settings.walk} />) : <span className="transit-cards-status">{status}</span>}
  </section>;
}
