import { defaultFlightSample, FlightPreviewControls } from './flight-preview-controls';
import { FlightOverlay } from './flight-display';
import { widgetAppearanceStyle } from './widget-appearance';
import { DepartureCard } from './transit-display';
import { PrepTime, TransitControls, TransitSourceControls } from './transit-controls';
import { FlightControls } from './flight-controls';
import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { defaults, layouts, parseSettings, storageKey, themes } from './clock';
import type { Settings } from './clock';
import { effects, fits, shadowModes, slugFor } from './features';
import type { Instance } from './instances';
import { clockApi, clockPath, clocksPath, orderedPhotos, remote } from './remote';
import type { ClockDetail, Photo, SavedClock } from './remote';
import { ClockPreview } from './clock-preview';
import type { PreviewOrientation } from './clock-preview';
import { maxWidgetRoutes, transitConfigured, transitProfileFrom } from './transit';
import { photoUpload } from './photo-upload';
import { AlarmControls, PeriodControl, WeatherControls } from './schedule-controls';
import { AlarmOverlay } from './alarm-overlay';
import { useAlarmSound } from './alarm-runtime';
import { wallTime } from './bedside';
import type { Alarm } from './bedside';

const exampleDepartureTime = new Date(2026, 0, 1, 11).getTime();

export function loadSettings(key = storageKey) {
  try { return parseSettings(localStorage.getItem(key)); } catch { return defaults; }
}

function Feature({ title, enabled, open, onToggle, onOpen, children, timing }: {
  title: string; enabled: boolean; open: boolean; onToggle: (enabled: boolean) => void;
  onOpen: () => void; children: ReactNode; timing?: ReactNode;
}) {
  return (
    <section className="feature">
      <header>
        <label className="feature-toggle"><input type="checkbox" checked={enabled} onChange={e => onToggle(e.target.checked)} /> {title}</label>
        <button type="button" className="secondary-button" onClick={onOpen} disabled={!enabled} aria-expanded={enabled && open}
          aria-label={`${open ? 'Collapse' : 'Expand'} ${title} settings`}>{open && enabled ? 'Hide' : 'Settings'}</button>
      </header>
      {enabled && open && <div className="feature-fields">{children}</div>}
      {enabled && timing}
    </section>
  );
}

function Range({ label, value, min, max, unit, onChange }: {
  label: string; value: number; min: number; max: number; unit: string; onChange: (value: number) => void;
}) {
  return <label className="range"><span>{label} <span aria-hidden="true">{value}{unit}</span></span>
    <input type="range" aria-label={label} min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))} />
  </label>;
}

export function Editor({ item, legacy, creating = false, onSave, onDelete, setBusy }: {
  item?: ClockDetail; legacy?: Instance; creating?: boolean;
  onSave?: (clock: SavedClock) => void; onDelete?: () => void; setBusy?: (busy: boolean) => void;
}) {
  const [settings, setSettings] = useState(() => item ? parseSettings(JSON.stringify(item.settings))
    : legacy ? parseSettings(JSON.stringify(legacy.settings)) : loadSettings());
  const [name, setName] = useState(item?.name ?? legacy?.name ?? '');
  const [photos, setPhotos] = useState<Photo[]>(item?.photos ?? []);
  const [revision, setRevision] = useState(item?.revision);
  const [busy, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const [dirty, setDirty] = useState(false);
  const [previewWithoutPhotos, setPreviewWithoutPhotos] = useState(false);
  const [previewOrientation, setPreviewOrientation] = useState<PreviewOrientation>('landscape');
  const [developerPreview, setDeveloperPreview] = useState<{ weather: boolean; transit: boolean; widget: boolean; flight: boolean; profileId: string }>();
  const [flightSample, setFlightSample] = useState(defaultFlightSample);
  const [testAlarm, setTestAlarm] = useState<Alarm>();
  const [testAlarmId, setTestAlarmId] = useState('');
  const testSound = useAlarmSound(testAlarm?.tone);
  const selectedTestAlarm = settings.alarms.items.find(alarm => alarm.id === testAlarmId) ?? settings.alarms.items[0];
  const [open, setOpen] = useState({ clock: true, photos: true, alarms: true, weather: true, flights: true, dimmer: true, transit: true, widget: true });
  const expanded = Object.values(open).some(Boolean);
  const toggle = (key: keyof typeof open) => setOpen(current => ({ ...current, [key]: !current[key] }));
  const show = (key: keyof typeof open) => setOpen(current => ({ ...current, [key]: true }));
  const local = !item && !creating && !legacy;
  const widget = settings.transit.widget;
  const widgetAppearance = settings.widgetAppearance;
  const canPreviewWidget = !local && transitConfigured(widget);
  const canPreviewWeather = settings.weather.lat !== null && settings.weather.lon !== null;
  const previewProfiles = local ? [] : settings.transit.profiles.filter(transitConfigured);
  const previewTransit = previewProfiles.find(profile => profile.id === developerPreview?.profileId) ?? previewProfiles[0];
  const pending = (value: boolean) => { setWorking(value); setBusy?.(value); };

  useEffect(() => {
    if (!local) return;
    try { localStorage.setItem(storageKey, JSON.stringify(settings)); }
    catch { setMessage('Local storage is unavailable.'); }
  }, [local, settings]);

  const update = (patch: Partial<Settings>) => {
    setSettings(current => ({ ...current, ...patch }));
    setDirty(true);
    setMessage('');
  };
  const clockUpdate = (patch: Partial<Settings['clock']>) => update({ clock: { ...settings.clock, ...patch } });
  const photosOffUpdate = (patch: Partial<Settings['clock']['photosOff']>) =>
    clockUpdate({ photosOff: { ...settings.clock.photosOff, ...patch } });
  const dimmerUpdate = (patch: Partial<Settings['dimmer']>) => update({ dimmer: { ...settings.dimmer, ...patch } });
  const widgetAppearanceUpdate = (patch: Partial<Settings['widgetAppearance']>) =>
    update({ widgetAppearance: { ...widgetAppearance, ...patch } });
  const widgetUpdate = (patch: Partial<Settings['transit']['widget']>) =>
    update({ transit: { ...settings.transit, widget: { ...widget, ...patch } } });
  const photoUpdate = (patch: Partial<Settings['photos']>) => update({ photos: { ...settings.photos, ...patch } });

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (local || busy || !name.trim()) return;
    pending(true);
    try {
      const url = item ? clockApi(item.slug) : legacy ? '/api/instances' : clocksPath;
      const saved = await remote<SavedClock>(url, item ? 'PATCH' : 'POST', { name, settings, revision, id: legacy?.id });
      setRevision(saved.revision);
      setName(saved.name);
      setDirty(false);
      setMessage('Saved. Refresh an open display to apply changes.');
      onSave?.(saved);
    } catch (error) { setMessage((error as Error).message); }
    finally { pending(false); }
  }

  async function upload(files: File[]) {
    if (!item || busy || !files.length) return;
    pending(true);
    const errors: string[] = [];
    let count = 0;
    try {
      for (const [index, file] of files.entries()) {
        if (photos.length + count >= 12) {
          errors.push(`${files.length - index} skipped (12-photo limit)`);
          break;
        }
        setMessage(`Uploading photo ${index + 1} of ${files.length}…`);
        try {
          const data = await photoUpload(file);
          const photo = await remote<Photo>(clockApi(item.slug) + '&photos=1', 'POST', { data });
          setPhotos(current => [...current, photo].sort((a, b) => a.position - b.position));
          count++;
        } catch (error) { errors.push(`${file.name}: ${(error as Error).message}`); }
      }
      const prefix = count ? `${count} photo${count === 1 ? '' : 's'} uploaded. Refresh an open display to load them.` : 'No photos uploaded.';
      setMessage([prefix, ...errors].join(' '));
    } finally { pending(false); }
  }

  const ordered = orderedPhotos(photos, settings.photos.order);
  function movePhoto(index: number, direction: -1 | 1) {
    const order = ordered.map(photo => photo.id);
    const target = index + direction;
    [order[index], order[target]] = [order[target], order[index]];
    photoUpdate({ order });
  }

  async function deletePhoto(id: string) {
    if (!item || busy || !window.confirm('Remove this photo from the carousel?')) return;
    pending(true);
    try {
      await remote(clockApi(item.slug) + '&photos=1', 'DELETE', { id });
      setPhotos(current => current.filter(photo => photo.id !== id));
      setMessage('Photo removed.');
    } catch (error) { setMessage((error as Error).message); }
    finally { pending(false); }
  }

  async function deleteClock() {
    if (!item || busy || !window.confirm(`Delete “${item.name}” and its photos?`)) return;
    pending(true);
    try {
      await remote(clockApi(item.slug), 'DELETE', { revision });
      onDelete?.();
    } catch (error) { setMessage((error as Error).message); }
    finally { pending(false); }
  }

  return (
    <form className="clock-editor grid" onSubmit={save}>
      {!local && <label className="name-field editor-identity">Clock name
        <input value={name} maxLength={60} required disabled={busy} onChange={e => { setName(e.target.value); setDirty(true); setMessage(''); }} />
        {(item || slugFor(name)) && <small>{clockPath(item?.slug ?? slugFor(name))}</small>}
      </label>}
      <section className="preview" aria-labelledby="preview-title">
        <header className="panel-heading"><h2 id="preview-title">Live preview</h2>
          {settings.clock.photosOff.enabled && photos.length > 0 && <button type="button" className="secondary-button"
            aria-pressed={previewWithoutPhotos} onClick={() => setPreviewWithoutPhotos(current => !current)}>Hide preview photos</button>}
        </header>
        <label className="preview-orientation">Preview orientation
          <select value={previewOrientation} onChange={event => setPreviewOrientation(event.target.value as PreviewOrientation)}>
            <option value="landscape">Landscape · 16:9</option>
            <option value="portrait">Portrait · 9:16</option>
          </select>
        </label>
        <ClockPreview settings={settings} photos={photos} withoutPhotos={settings.clock.photosOff.enabled && previewWithoutPhotos}
          weather={canPreviewWeather && !!developerPreview?.weather} transit={developerPreview?.transit ? previewTransit : undefined}
          orientation={previewOrientation} widget={canPreviewWidget ? widget : undefined} forceWidget={!!developerPreview?.widget}
          flightPreview={developerPreview?.flight ? <FlightOverlay
            aircraft={{ ...flightSample, registration: '' }} duration={settings.flights.seconds * 1000}
            route={flightSample.from.trim() && flightSample.to.trim() ? {
              origin: flightSample.from.trim(), destination: flightSample.to.trim(), direction: flightSample.direction || undefined,
            } : undefined}
            details={settings.flights.details} size={settings.flights.size} sample /> : undefined}
          alarmPreview={testAlarm ? <AlarmOverlay alarm={testAlarm} test sound={testSound} stop={() => setTestAlarm(undefined)} /> : undefined} />
        <audio ref={testSound.audio} preload="none" />
        <div className="preview-footer"><span>Uses this device’s local time</span><span>{themes[settings.theme].label}</span></div>
        <fieldset className="developer-preview">
          <label className="feature-toggle">
            <input type="checkbox" role="switch" checked={!!developerPreview}
              onChange={event => {
                setDeveloperPreview(event.target.checked ? { weather: false, transit: false, widget: false, flight: false, profileId: '' } : undefined);
                if (!event.target.checked) setTestAlarm(undefined);
              }} />
            Developer mode
          </label>
          {developerPreview && <div className="developer-preview-options">
            <small>Preview only. Uses your current settings and live data.</small>
            <label className="feature-toggle">
              <input type="checkbox" checked={canPreviewWeather && developerPreview.weather} disabled={!canPreviewWeather}
                onChange={event => setDeveloperPreview({ ...developerPreview, weather: event.target.checked })} />
              Force Weather
            </label>
            {!canPreviewWeather && <small>Choose a weather location first.</small>}
            <label className="feature-toggle">
              <input type="checkbox" checked={!!previewTransit && developerPreview.transit} disabled={!previewTransit}
                onChange={event => setDeveloperPreview({ ...developerPreview, transit: event.target.checked, widget: event.target.checked ? false : developerPreview.widget })} />
              Force Transit
            </label>
            {developerPreview.transit && previewProfiles.length > 1 && <label className="name-field">Transit setup to preview
              <select value={previewTransit?.id} onChange={event => setDeveloperPreview({ ...developerPreview, profileId: event.target.value })}>
                {previewProfiles.map(profile => <option key={profile.id} value={profile.id}>
                  {profile.name || profile.stop?.name} · {profile.routes}
                </option>)}
              </select>
            </label>}
            {!previewTransit && <small>{local ? 'Transit preview is available in the signed-in controller.' : 'Choose a transit stop and enter route codes first.'}</small>}
            {!local && <label className="feature-toggle">
              <input type="checkbox" checked={canPreviewWidget && developerPreview.widget} disabled={!canPreviewWidget}
                onChange={event => setDeveloperPreview({ ...developerPreview, widget: event.target.checked,
                  transit: event.target.checked ? false : developerPreview.transit })} />
              Force departure widget
            </label>}
            <label className="feature-toggle">
              <input type="checkbox" checked={developerPreview.flight}
                onChange={event => setDeveloperPreview({ ...developerPreview, flight: event.target.checked })} />
              Show flight preview
            </label>
            {developerPreview.flight && <FlightPreviewControls sample={flightSample}
              change={patch => setFlightSample(current => ({ ...current, ...patch }))} />}
            {settings.alarms.items.length > 1 && <label className="name-field">Alarm to test
              <select value={selectedTestAlarm?.id} disabled={!!testAlarm} onChange={event => setTestAlarmId(event.target.value)}>
                {settings.alarms.items.map(alarm => <option value={alarm.id} key={alarm.id}>
                  {alarm.time} · {alarm.name || 'Alarm'}
                </option>)}
              </select>
            </label>}
            <button type="button" className="secondary-button" disabled={!!testAlarm} onClick={() => {
              const alarm: Alarm = selectedTestAlarm ?? {
                id: 'test', name: 'Alarm', time: wallTime(new Date()), enabled: true,
                mode: 'weekly', days: [], dates: [], snooze: 0, tone: 'classic-phone',
              };
              testSound.startFromButton(alarm.tone);
              setTestAlarm(alarm);
            }}>Test alarm</button>
          </div>}
        </fieldset>
      </section>
      <section className="settings" aria-labelledby="setup-title">
        <header className="panel-heading"><h2 id="setup-title">Display setup</h2><div className="setup-actions">
          <button type="button" className="reset" disabled={busy} onClick={() => setOpen({ clock: !expanded, photos: !expanded, alarms: !expanded, weather: !expanded, flights: !expanded, dimmer: !expanded, transit: !expanded, widget: !expanded })}>{expanded ? 'Collapse all' : 'Expand all'}</button>
          <button type="button" className="reset" disabled={busy} onClick={() => update(defaults)}>Reset</button>
        </div></header>
        <fieldset className="fields" disabled={busy}>
          <Feature title="Clock" enabled={settings.clock.enabled} open={open.clock} onOpen={() => toggle('clock')}
            onToggle={enabled => { clockUpdate({ enabled }); if (enabled) show('clock'); }}
            timing={<PeriodControl title="Clock" value={settings.clock.period} change={period => clockUpdate({ period })} />}>
            <fieldset><legend>Theme</legend><div className="themes">
              {Object.entries(themes).map(([key, theme]) => <button type="button" key={key} className="theme" aria-pressed={settings.theme === key}
                onClick={() => update({ theme: key as Settings['theme'], foreground: theme.foreground, background: theme.background })}>
                <span className="swatch" style={{ color: theme.foreground, background: theme.background }} aria-hidden="true">Aa</span>{theme.label}
              </button>)}
            </div></fieldset>
            <fieldset><legend>Layout</legend><div className="segments">
              {Object.entries(layouts).map(([key, label]) => <button type="button" key={key} aria-pressed={settings.layout === key}
                onClick={() => update({ layout: key as Settings['layout'] })}>{label}</button>)}
            </div></fieldset>
            <fieldset><legend>Time format</legend><div className="segments">
              {(['12', '24'] as const).map(format => <button type="button" key={format} aria-pressed={settings.format === format}
                onClick={() => update({ format })}>{format}-hour</button>)}
            </div></fieldset>
            <Range label="Clock size" value={settings.clock.size} min={35} max={150} unit="%" onChange={size => clockUpdate({ size })} />
            <Range label="Horizontal position" value={settings.clock.x} min={0} max={100} unit="%" onChange={x => clockUpdate({ x })} />
            <Range label="Vertical position" value={settings.clock.y} min={0} max={100} unit="%" onChange={y => clockUpdate({ y })} />
            {!local && <fieldset className="photo-free-controls">
              <legend>Clock without photos</legend>
              <label className="feature-toggle"><input type="checkbox" checked={settings.clock.photosOff.enabled}
                onChange={e => photosOffUpdate({ enabled: e.target.checked })} /> Use a separate layout</label>
              {settings.clock.photosOff.enabled && <>
                <label className="name-field">Photo-free layout
                  <select value={settings.clock.photosOff.layout} onChange={e => photosOffUpdate({ layout: e.target.value as Settings['layout'] })}>
                    {Object.entries(layouts).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                  </select>
                </label>
                <Range label="Photo-free clock size" value={settings.clock.photosOff.size} min={35} max={180} unit="%" onChange={size => photosOffUpdate({ size })} />
                <Range label="Photo-free horizontal position" value={settings.clock.photosOff.x} min={0} max={100} unit="%" onChange={x => photosOffUpdate({ x })} />
                <Range label="Photo-free vertical position" value={settings.clock.photosOff.y} min={0} max={100} unit="%" onChange={y => photosOffUpdate({ y })} />
              </>}
            </fieldset>}
            <label className="name-field">Text shadow<select value={settings.clock.shadow} onChange={e => clockUpdate({ shadow: e.target.value as Settings['clock']['shadow'] })}>
              {shadowModes.map(value => <option key={value}>{value}</option>)}
            </select></label>
            <div className="custom">
              <label>Text <input type="color" value={settings.foreground} onChange={e => update({ foreground: e.target.value })} /></label>
              <label>Background <input type="color" value={settings.background} onChange={e => update({ background: e.target.value })} /></label>
            </div>
            <div className="toggles">
              <label><input type="checkbox" checked={settings.date} onChange={e => update({ date: e.target.checked })} /> Show date</label>
              <label><input type="checkbox" checked={settings.seconds} onChange={e => update({ seconds: e.target.checked })} /> Show seconds</label>
            </div>
          </Feature>
          <Feature title="Timed dimmer" enabled={settings.dimmer.enabled} open={open.dimmer} onOpen={() => toggle('dimmer')}
            onToggle={enabled => { dimmerUpdate({ enabled }); if (enabled) show('dimmer'); }}
            timing={<PeriodControl title="Timed dimmer" value={settings.dimmer.period} change={period => dimmerUpdate({ period })} />}>
            <Range label="Display intensity" value={settings.dimmer.level} min={5} max={100} unit="%" onChange={level => dimmerUpdate({ level })} />
            <small>Dims the whole display during the active period. Triple-tap the clock to override.</small>
          </Feature>
          {!local && <Feature title="Photo carousel" enabled={settings.photos.enabled} open={open.photos} onOpen={() => toggle('photos')}
            onToggle={enabled => { photoUpdate({ enabled }); if (enabled) show('photos'); }}
            timing={<PeriodControl title="Photo carousel" value={settings.photos.period} change={period => photoUpdate({ period })} />}>
            <div className="photo-options">
              <label className="name-field">Movement<select value={settings.photos.effect} onChange={e => photoUpdate({ effect: e.target.value as Settings['photos']['effect'] })}>
                {effects.map(value => <option key={value}>{value}</option>)}
              </select></label>
              <label className="name-field">Photo fit<select value={settings.photos.fit} onChange={e => photoUpdate({ fit: e.target.value as Settings['photos']['fit'] })}>
                {fits.map(value => <option key={value}>{value}</option>)}
              </select></label>
            </div>
            <label className="name-field">Seconds per photo (0 keeps first photo)<input type="number" min="0" max="300" required
              value={settings.photos.interval} onChange={e => photoUpdate({ interval: Number(e.target.value) })} /></label>
            <label className="feature-toggle"><input type="checkbox" checked={settings.photos.forceMotion}
              onChange={e => photoUpdate({ forceMotion: e.target.checked })} /> Use transitions with reduced motion</label>
            <Range label="Photo dimming" min={0} max={85} value={settings.photos.dim} unit="%" onChange={dim => photoUpdate({ dim })} />
            {item ? <>
              <label className="name-field">Upload photos ({photos.length}/12)<input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={photos.length >= 12}
                onChange={e => { const files = Array.from(e.target.files ?? []); e.target.value = ''; void upload(files); }} /></label>
              {photos.length > 0 && <ol className="photo-list">{ordered.map((photo, index) => <li key={photo.id}>
                <img src={photo.url} alt={photo.caption || `Photo ${index + 1}`} />
                <div className="photo-order">
                  <button type="button" disabled={index === 0} aria-label={`Move photo ${index + 1} earlier`} onClick={() => movePhoto(index, -1)}>‹</button>
                  <button type="button" disabled={index === ordered.length - 1} aria-label={`Move photo ${index + 1} later`} onClick={() => movePhoto(index, 1)}>›</button>
                </div><button type="button" className="reset" aria-label={`Remove photo ${index + 1}`} onClick={() => void deletePhoto(photo.id)}>Remove</button>
              </li>)}</ol>}
            </> : <small>Save the clock before uploading photos.</small>}
          </Feature>}
          <Feature title="Alarms" enabled={settings.alarms.enabled} open={open.alarms} onOpen={() => toggle('alarms')}
            onToggle={enabled => { update({ alarms: { ...settings.alarms, enabled } }); if (enabled) show('alarms'); }}
            timing={<footer className="timing-row"><div><strong>Alarm times</strong><small>{settings.alarms.items
              .filter(alarm => alarm.enabled).map(alarm => alarm.time).sort().join(' · ') || 'No alarms enabled'}</small></div></footer>}>
            <AlarmControls settings={settings.alarms} change={alarms => update({ alarms })} />
          </Feature>
          {!local && <Feature title="Transit after alarm" enabled={settings.transit.enabled} open={open.transit} onOpen={() => toggle('transit')}
            onToggle={enabled => {
              const profiles = enabled && !settings.transit.profiles.length
                ? [transitProfileFrom(undefined, crypto.randomUUID())] : settings.transit.profiles;
              update({ transit: { ...settings.transit, enabled, profiles } });
              if (enabled) show('transit');
            }}>
            <TransitControls profiles={settings.transit.profiles} alarms={settings.alarms.items}
              change={profiles => update({ transit: { ...settings.transit, profiles } })} />
          </Feature>}
          {!local && <Feature title="Departure widget" enabled={widget.enabled} open={open.widget} onOpen={() => toggle('widget')}
            onToggle={enabled => { widgetUpdate({ enabled }); if (enabled) show('widget'); }}
            timing={widget.scheduled && <PeriodControl title="Departure widget" value={widget.period}
              change={period => widgetUpdate({ period })} />}>
            <label className="name-field">Show departures
              <select value={widget.scheduled ? 'scheduled' : 'always'}
                onChange={event => widgetUpdate({ scheduled: event.target.value === 'scheduled' })}>
                <option value="always">Always</option>
                <option value="scheduled">Active hours</option>
              </select>
            </label>
            <TransitSourceControls settings={widget} change={widgetUpdate} limit={maxWidgetRoutes} />
            <label className="name-field">Walk to stop (minutes, optional)
              <input type="number" min={0} max={60} value={widget.walk ?? ''}
                onChange={event => widgetUpdate({ walk: event.target.value === '' ? null : Number(event.target.value) })} />
            </label>
            <PrepTime value={widget.prep} change={prep => widgetUpdate({ prep })} />
          </Feature>}
          <Feature title="Weather" enabled={settings.weather.enabled} open={open.weather} onOpen={() => toggle('weather')}
            onToggle={enabled => { update({ weather: { ...settings.weather, enabled } }); if (enabled) show('weather'); }}
            timing={settings.weather.scheduled && <PeriodControl title="Weather" value={settings.weather.period}
              change={period => update({ weather: { ...settings.weather, period } })} />}>
            <WeatherControls weather={settings.weather} alarms={settings.alarms.items}
              change={patch => update({ weather: { ...settings.weather, ...patch } })} />
          </Feature>
          <Feature title="Overhead flights" enabled={settings.flights.enabled} open={open.flights} onOpen={() => toggle('flights')}
            onToggle={enabled => { update({ flights: { ...settings.flights, enabled } }); if (enabled) show('flights'); }}
            timing={<PeriodControl title="Overhead flights" value={settings.flights.period}
              change={period => update({ flights: { ...settings.flights, period } })} />}>
            <FlightControls settings={settings.flights} weather={settings.weather}
              change={patch => update({ flights: { ...settings.flights, ...patch } })} />
          </Feature>
          <section className="feature" aria-labelledby="widget-appearance-title">
            <header><h3 id="widget-appearance-title">Widget appearance</h3></header>
            <div className="feature-fields">
              <div className="custom">
                <label>Block colour<input type="color" value={widgetAppearance.background}
                  onChange={event => widgetAppearanceUpdate({ background: event.target.value })} /></label>
                <label>Text colour<input type="color" value={widgetAppearance.text}
                  onChange={event => widgetAppearanceUpdate({ text: event.target.value })} /></label>
              </div>
              <Range label="Block opacity" value={widgetAppearance.opacity} min={0} max={100} unit="%"
                onChange={opacity => widgetAppearanceUpdate({ opacity })} />
              <Range label="Background blur" value={widgetAppearance.blur} min={0} max={24} unit=" px"
                onChange={blur => widgetAppearanceUpdate({ blur })} />
              <Range label="Widget text size" value={widgetAppearance.fontSize} min={75} max={140} unit="%"
                onChange={fontSize => widgetAppearanceUpdate({ fontSize })} />
              <div className="widget-appearance-example" style={widgetAppearanceStyle(widgetAppearance)}>
                <strong>Example</strong>
                <div className="transit-cards">
                  <DepartureCard departure={{
                    mode: 'Bus', route: '333', destination: '', scheduled: exampleDepartureTime - 240_000, estimated: exampleDepartureTime,
                  }} now={exampleDepartureTime - 720_000} format={settings.format} walk={6} />
                </div>
              </div>
              <small>Applies to Weather and both transit views. Times and countdowns stay white.</small>
            </div>
          </section>
        </fieldset>
        <div className="settings-footer">
          {!local && <button className="button" disabled={busy || !name.trim() || (!!item && !dirty)}>
            {busy ? 'Working…' : creating ? 'Create clock' : legacy ? 'Move to account' : 'Save changes'}
          </button>}
          {item && <button type="button" className="reset" disabled={busy} onClick={() => void deleteClock()}>Delete clock</button>}
          <span role="status">{message || (local ? 'Changes save in this browser.' : item && dirty ? 'Unsaved changes' : '')}</span>
        </div>
      </section>
    </form>
  );
}
