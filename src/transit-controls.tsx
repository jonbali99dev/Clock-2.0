import { useEffect, useState } from 'react';
import type { Alarm } from './bedside';
import { remote } from './remote';
import { maxTransitProfiles, maxTransitRoutes, routeCodes, transitProfileFrom, transitStopParams } from './transit';
import type { TransitLine, TransitProfile, TransitSource, TransitStop } from './transit';

export function TransitControls({ profiles, alarms, change }: {
  profiles: TransitProfile[]; alarms: Alarm[]; change: (profiles: TransitProfile[]) => void;
}) {
  return <>
    {profiles.map((profile, index) => <details className="transit-setup" key={profile.id} open={index === 0 || undefined}>
      <summary>{profile.name || profile.stop?.name || `Transit setup ${index + 1}`}</summary>
      <div className="transit-setup-fields">
        <TransitSetup settings={profile} alarms={alarms}
          assignedAlarms={profiles.filter(item => item.id !== profile.id).flatMap(item => item.alarmIds)}
          change={patch => change(profiles.map(item => item.id === profile.id ? { ...item, ...patch } : item))} />
        <button type="button" className="reset" onClick={() => change(profiles.filter(item => item.id !== profile.id))}>
          Remove transit setup
        </button>
      </div>
    </details>)}
    <button type="button" className="secondary-button" disabled={profiles.length >= maxTransitProfiles}
      onClick={() => change([...profiles, transitProfileFrom(undefined, crypto.randomUUID())])}>Add transit setup</button>
    <small>Departure data from Transport for NSW.</small>
  </>;
}

function TransitSetup({ settings, alarms, assignedAlarms, change }: {
  settings: TransitProfile; alarms: Alarm[]; assignedAlarms: string[];
  change: (patch: Partial<TransitProfile>) => void;
}) {
  const linkedAlarms = [
    ...alarms.map(alarm => ({ id: alarm.id, label: `${alarm.time} · ${alarm.name || 'Alarm'}${alarm.enabled ? '' : ' (off)'}` })),
    ...settings.alarmIds.filter(id => !alarms.some(alarm => alarm.id === id)).map(id => ({ id, label: 'Removed alarm' })),
  ];
  return <>
    <label className="name-field">Setup name (optional)
      <input value={settings.name} maxLength={60} onChange={event => change({ name: event.target.value })} />
    </label>
    <TransitSourceControls settings={settings} change={change} />
    <fieldset className="transit-alarm-options">
      <legend>Trigger alarms</legend>
      <small>Choose any number of alarms. A setup with no selected alarms is the fallback.</small>
      {linkedAlarms.map(alarm => {
        const selected = settings.alarmIds.includes(alarm.id);
        return <label className="feature-toggle" key={alarm.id}>
          <input type="checkbox" checked={selected} disabled={!selected && assignedAlarms.includes(alarm.id)}
            onChange={event => change({ alarmIds: event.target.checked
              ? [...settings.alarmIds, alarm.id] : settings.alarmIds.filter(id => id !== alarm.id) })} />
          {alarm.label}
        </label>;
      })}
      {!linkedAlarms.length && <small>Add alarms to select individual triggers.</small>}
    </fieldset>
    <label className="name-field">Walk to stop (minutes)
      <input type="number" min={0} max={60} value={settings.walk} onChange={event => change({ walk: Number(event.target.value) })} />
    </label>
    <PrepTime value={settings.prep} change={prep => change({ prep })} />
    <label className="name-field">Show after alarm (minutes)
      <input type="number" min={5} max={120} value={settings.duration} onChange={event => change({ duration: Number(event.target.value) })} />
    </label>
  </>;
}

export function PrepTime({ value, change }: { value: number; change: (value: number) => void }) {
  return <label className="name-field">Prep time (minutes)
    <input type="number" min={0} max={120} value={value} onChange={event => change(Number(event.target.value))} />
    <small>Hide departures that leave before you’re ready. Use 0 to show the soonest.</small>
  </label>;
}

export function TransitSourceControls({ settings, change, limit = maxTransitRoutes }: {
  settings: TransitSource; change: (patch: Partial<TransitSource>) => void; limit?: number;
}) {
  const [query, setQuery] = useState('');
  const [stops, setStops] = useState<TransitStop[]>([]);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState('');

  async function search() {
    if (searching || query.trim().length < 2) return;
    setSearching(true);
    setStops([]);
    setMessage('');
    try {
      const results = await remote<TransitStop[]>('/api/transit?q=' + encodeURIComponent(query.trim()));
      setStops(results);
      if (!results.length) setMessage('No stops found. Try a suburb, station name, or stop number.');
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setSearching(false);
    }
  }

  return <>
    <label className="name-field">Find a stop or station
      <input value={query} maxLength={80} onChange={event => setQuery(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void search(); } }} />
    </label>
    <button type="button" className="secondary-button" disabled={searching || query.trim().length < 2}
      onClick={() => void search()}>{searching ? 'Searching…' : 'Find stops'}</button>
    {message && <small role="status">{message}</small>}
    {stops.length > 0 && <div className="place-results">{stops.map(stop =>
      <button type="button" key={stop.id} className="secondary-button" onClick={() => {
        change({ stop }); setStops([]); setQuery('');
      }}>{stop.name} · {stop.id}</button>
    )}</div>}
    {settings.stop && <>
      <small>Selected stop: {settings.stop.name} ({settings.stop.id})</small>
      <TransitLinePicker key={settings.stop.id + ':' + settings.stop.platform} stop={settings.stop} routes={settings.routes} limit={limit}
        change={routes => change({ routes })} />
    </>}
    <label className="name-field">Route codes, up to {limit === 2 ? 'two' : 'four'}
      <input placeholder="333, 380, T1" value={settings.routes} maxLength={80} onChange={event => change({ routes: event.target.value })} />
      <small>Use the short code: 333 for a bus, T1 for a train, or M1 for Metro. Separate multiple codes with commas.</small>
    </label>
    <label className="name-field">Destination filter (optional)
      <input placeholder="Bondi Junction" value={settings.destination} maxLength={80} onChange={event => change({ destination: event.target.value })} />
      <small>Matches the destination listed for the service.</small>
    </label>
  </>;
}

function TransitLinePicker({ stop, routes, change, limit }: { stop: TransitStop; routes: string; change: (routes: string) => void; limit: number }) {
  const [opened, setOpened] = useState(false);
  const [request, setRequest] = useState(0);
  const [result, setResult] = useState<{ lines: TransitLine[]; message?: string }>();
  const params = new URLSearchParams({ ...transitStopParams(stop), lines: '1' }).toString();
  const selected = routeCodes(routes, limit);

  useEffect(() => {
    if (!opened) return;
    let current = true;
    remote<TransitLine[]>('/api/transit?' + params).then(lines => {
      if (current) setResult({ lines });
    }).catch((error: Error) => {
      if (current) setResult({ lines: [], message: error.message });
    });
    return () => { current = false; };
  }, [opened, params, request]);

  return <details className="transit-line-picker" onToggle={event => setOpened(event.currentTarget.open)}>
    <summary>Choose routes from this stop</summary>
    {opened && <div className="transit-line-options">
      <small>Bus and train routes in the upcoming timetable. You can enter other codes below.</small>
      {!result && <small role="status">Looking up routes…</small>}
      {result?.message && <small role="status">{result.message}</small>}
      {result && !result.message && !result.lines.length && <small role="status">No routes found in the upcoming timetable.</small>}
      {result?.lines.map(line => {
        const checked = selected.includes(line.route);
        return <label key={line.mode + ':' + line.route} className="transit-line-option">
          <input type="checkbox" checked={checked} disabled={!checked && selected.length >= limit}
            onChange={event => change((event.target.checked ? [...selected, line.route] : selected.filter(code => code !== line.route)).join(', '))} />
          <span>{line.mode} {line.route}{line.destinations.length > 0 && <small>{line.destinations.join(' · ')}</small>}</span>
        </label>;
      })}
      {result && <button type="button" className="secondary-button"
        onClick={() => { setResult(undefined); setRequest(current => current + 1); }}>Reload routes</button>}
    </div>}
  </details>;
}
