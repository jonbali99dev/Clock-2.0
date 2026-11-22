import { useState } from 'react';
import type { Alarm } from './bedside';
import { remote } from './remote';
import type { TransitSettings, TransitStop } from './transit';

export function TransitControls({ settings, alarms, change }: {
  settings: TransitSettings; alarms: Alarm[]; change: (patch: Partial<TransitSettings>) => void;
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
    {settings.stop && <small>Selected stop: {settings.stop.name} ({settings.stop.id})</small>}
    <label className="name-field">Route codes, up to four
      <input placeholder="333, 380, T1" value={settings.routes} maxLength={80} onChange={event => change({ routes: event.target.value })} />
    </label>
    <label className="name-field">Destination filter (optional)
      <input placeholder="Bondi Junction" value={settings.destination} maxLength={80} onChange={event => change({ destination: event.target.value })} />
    </label>
    <label className="name-field">Trigger alarm
      <select value={settings.alarmId} onChange={event => change({ alarmId: event.target.value })}>
        <option value="">Any enabled alarm</option>
        {alarms.map(alarm => <option key={alarm.id} value={alarm.id}>{alarm.time} · {alarm.name || 'Alarm'}{!alarm.enabled && ' (off)'}</option>)}
        {settings.alarmId && !alarms.some(alarm => alarm.id === settings.alarmId) && <option value={settings.alarmId}>Removed alarm</option>}
      </select>
    </label>
    <label className="name-field">Walk to stop (minutes)
      <input type="number" min={0} max={60} value={settings.walk} onChange={event => change({ walk: Number(event.target.value) })} />
    </label>
    <label className="name-field">Show after alarm (minutes)
      <input type="number" min={5} max={120} value={settings.duration} onChange={event => change({ duration: Number(event.target.value) })} />
    </label>
    <small>Departure data from Transport for NSW.</small>
  </>;
}
