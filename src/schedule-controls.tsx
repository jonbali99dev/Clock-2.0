import { AlarmSoundControl } from './alarm-sound-control';
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { calendarDate, dayNames, everyDay, localDate } from './bedside';
import type { Alarm, AlarmSettings, Place, Weather } from './bedside';
import type { Period } from './features';
import { remote } from './remote';

export function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog?.showModal) dialog.showModal();
    else dialog?.setAttribute('open', '');
    return () => { if (dialog?.open && dialog.close) dialog.close(); };
  }, []);
  return createPortal(
    <dialog ref={ref} className="time-dialog" aria-labelledby={heading} onCancel={event => { event.preventDefault(); close(); }}>
      <header><h2 id={heading}>{title}</h2><button type="button" className="secondary-button" onClick={close} aria-label="Close settings">×</button></header>
      {children}
    </dialog>,
    document.body,
  );
}

const numberOptions = (count: number) => Array.from({ length: count }, (_, i) => String(i).padStart(2, '0'));

function TimePicker({ title, value, change }: { title: string; value: string; change: (value: string) => void }) {
  const [hour, minute] = value.split(':');
  return <fieldset className="time-picker"><legend>{title}</legend>
    <label>Hour<select aria-label="Hour" value={hour} onChange={e => change(e.target.value + ':' + minute)}>
      {numberOptions(24).map(n => <option key={n}>{n}</option>)}
    </select></label>
    <label>Minute<select aria-label="Minute" value={minute} onChange={e => change(hour + ':' + e.target.value)}>
      {numberOptions(60).map(n => <option key={n}>{n}</option>)}
    </select></label>
  </fieldset>;
}

function Weekdays({ days, change }: { days: number[]; change: (days: number[]) => void }) {
  return <fieldset><legend>Days</legend><div className="weekday-picker">{dayNames.map((day, index) =>
    <button type="button" key={day} aria-pressed={days.includes(index)} onClick={() => change(days.includes(index)
      ? days.filter(value => value !== index) : [...days, index].sort())}>{day}</button>)}</div></fieldset>;
}

function daySummary(days = everyDay) {
  return days.length === 7 ? 'Every day' : days.length ? days.map(day => dayNames[day]).join(', ') : 'No days selected';
}

export function PeriodControl({ title, value, change }: { title: string; value: Period; change: (period: Period) => void }) {
  const [draft, setDraft] = useState<Period>();
  const summary = `${value.start === value.end ? 'All day' : value.start + '–' + value.end} · ${daySummary(value.days)}`;
  return <footer className="timing-row">
    <div><strong>Active period</strong><small>{summary}</small></div>
    <button type="button" className="secondary-button" onClick={() => setDraft(value)}>Edit timing</button>
    {draft && <Dialog title={title + ' timing'} close={() => setDraft(undefined)}>
      <div className="dialog-fields">
        <div className="time-pair">
          <TimePicker title="Starts at" value={draft.start} change={start => setDraft({ ...draft, start })} />
          <TimePicker title="Ends at" value={draft.end} change={end => setDraft({ ...draft, end })} />
        </div>
        <Weekdays days={draft.days ?? everyDay} change={days => setDraft({ ...draft, days })} />
        <small>Uses the display device time. Matching times mean all day.</small>
      </div>
      <footer><button type="button" className="button" disabled={draft.days?.length === 0}
        onClick={() => { change(draft); setDraft(undefined); }}>Apply timing</button></footer>
    </Dialog>}
  </footer>;
}

export function AlarmControls({ settings, change }: { settings: AlarmSettings; change: (value: AlarmSettings) => void }) {
  const [draft, setDraft] = useState<Alarm>();
  const [date, setDate] = useState('');
  const edit = (alarm: Alarm) => { setDraft(alarm); setDate(''); };
  function update(alarm: Alarm) {
    change({ ...settings, items: settings.items.some(item => item.id === alarm.id)
      ? settings.items.map(item => item.id === alarm.id ? alarm : item) : [...settings.items, alarm] });
  }
  return <>
    <div className="alarm-list">
      {settings.items.map(item => <div className="alarm-row" key={item.id}>
        <div><strong>{item.time}</strong><span>{item.name || 'Alarm'}</span>
          <small>{item.mode === 'dates' ? item.dates.join(', ') : daySummary(item.days)} · {item.snooze ? item.snooze + ' min snooze' : 'Snooze off'}</small></div>
        <input type="checkbox" aria-label={`Enable ${item.name || 'alarm at ' + item.time}`} checked={item.enabled}
          onChange={e => update({ ...item, enabled: e.target.checked })} />
        <button type="button" className="secondary-button" onClick={() => edit(item)}>Edit</button>
      </div>)}
    </div>
    <footer className="timing-row"><small>Alarm times use the display device clock.</small>
      <button type="button" className="secondary-button" disabled={settings.items.length >= 20} onClick={() => edit({
        id: window.crypto?.randomUUID?.() ?? 'alarm-' + Date.now(), name: '', enabled: true, time: '07:00',
        mode: 'weekly', days: [...everyDay], dates: [], snooze: 9, tone: 'classic',
      })}>Add alarm</button>
    </footer>
    {draft && <Dialog title={settings.items.some(item => item.id === draft.id) ? 'Edit alarm' : 'New alarm'} close={() => setDraft(undefined)}>
      <div className="dialog-fields">
        <TimePicker title="Alarm time" value={draft.time} change={time => setDraft({ ...draft, time })} />
        <label className="name-field">Label<input maxLength={48} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
        <label className="name-field">Schedule<select value={draft.mode} onChange={e => setDraft({ ...draft, mode: e.target.value as Alarm['mode'] })}>
          <option value="weekly">Repeat on selected days</option><option value="dates">Specific dates</option>
        </select></label>
        {draft.mode === 'weekly' ? <Weekdays days={draft.days} change={days => setDraft({ ...draft, days })} />
          : <div><div className="date-pick"><label className="name-field">Date<input type="date" min={localDate(new Date())} value={date} onChange={e => setDate(e.target.value)} /></label>
            <button type="button" className="secondary-button" disabled={!calendarDate(date) || date < localDate(new Date()) ||
              draft.dates.includes(date) || draft.dates.length >= 24}
              onClick={() => { setDraft({ ...draft, dates: [...draft.dates, date].sort() }); setDate(''); }}>Add date</button></div>
            <div className="weekday-picker">{draft.dates.map(value =>
              <button type="button" key={value} aria-label={`Remove date ${value}`} onClick={() => setDraft({ ...draft, dates: draft.dates.filter(day => day !== value) })}>{value} ×</button>)}</div>
          </div>}
        <AlarmSoundControl tone={draft.tone} change={tone => setDraft({ ...draft, tone })} />
        <label className="name-field">Snooze in minutes (0 to turn off)
          <input type="number" min="0" max="60" value={draft.snooze} onChange={e => setDraft({ ...draft, snooze: Number(e.target.value) })} />
        </label>
      </div>
      <footer>
        {settings.items.some(item => item.id === draft.id) && <button type="button" className="reset"
          onClick={() => { change({ ...settings, items: settings.items.filter(item => item.id !== draft.id) }); setDraft(undefined); }}>Delete alarm</button>}
        <button type="button" className="button" disabled={!(draft.mode === 'weekly' ? draft.days.length : draft.dates.length) ||
          !Number.isInteger(draft.snooze) || draft.snooze < 0 || draft.snooze > 60}
          onClick={() => { update(draft); setDraft(undefined); }}>Apply alarm</button>
      </footer>
    </Dialog>}
  </>;
}

export function WeatherControls({ weather, alarms, change }: { weather: Weather; alarms: Alarm[]; change: (patch: Partial<Weather>) => void }) {
  const [query, setQuery] = useState(weather.name);
  const [places, setPlaces] = useState<Place[]>([]);
  const [notice, setNotice] = useState('');
  async function find() {
    setPlaces([]);
    setNotice('Searching…');
    try {
      const results = await remote<Place[]>('/api/weather?q=' + encodeURIComponent(query.trim()));
      setPlaces(results);
      setNotice(results.length ? '' : 'No matching city.');
    } catch (error) { setNotice((error as Error).message); }
  }
  return <>
    <div className="date-pick"><label className="name-field">Forecast city<input maxLength={80} value={query}
      onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (query.trim().length >= 2) void find(); } }} /></label>
      <button type="button" className="secondary-button" disabled={query.trim().length < 2} onClick={() => void find()}>Find city</button></div>
    {weather.name && <small>Selected: {weather.name}</small>}
    {notice && <small role="status">{notice}</small>}
    {places.length > 0 && <div className="place-results">{places.map(place => <button type="button" className="secondary-button"
      key={place.lat + ':' + place.lon} onClick={() => { change(place); setQuery(place.name); setPlaces([]); }}>{place.name}</button>)}</div>}
    <div className="photo-options">
      <label className="name-field">Side of clock<select value={weather.side} onChange={e => change({ side: e.target.value as Weather['side'] })}>
        <option value="left">Left</option><option value="right">Right</option></select></label>
      <label className="name-field">Temperature<select value={weather.units} onChange={e => change({ units: e.target.value as Weather['units'] })}>
        <option value="c">Celsius</option><option value="f">Fahrenheit</option></select></label>
    </div>
    <label className="feature-toggle"><input type="checkbox" checked={weather.clothing} onChange={e => change({ clothing: e.target.checked })} /> Clothing tips</label>
    <label className="feature-toggle"><input type="checkbox" checked={weather.scheduled} onChange={e => change({ scheduled: e.target.checked })} /> Show during active period</label>
    <label className="name-field">Show with alarm<select value={weather.onAlarm} onChange={e => change({ onAlarm: e.target.value as Weather['onAlarm'] })}>
      <option value="off">Off</option><option value="ring">When it rings</option><option value="dismiss">When stopped</option><option value="both">When it rings and stops</option>
    </select></label>
    {weather.onAlarm !== 'off' && <div className="photo-options">
      <label className="name-field">Linked alarm<select aria-label="Linked alarm" value={weather.alarmId} onChange={e => change({ alarmId: e.target.value })}>
        <option value="">Any alarm</option>{alarms.map(alarm => <option key={alarm.id} value={alarm.id}>{alarm.name || alarm.time}</option>)}</select></label>
      <label className="name-field">Visible minutes<input type="number" min="1" max="60" value={weather.minutes} required
        onChange={e => change({ minutes: Number(e.target.value) })} /></label>
    </div>}
    <small>Forecast data by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></small>
  </>;
}
