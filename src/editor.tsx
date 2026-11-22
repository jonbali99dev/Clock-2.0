import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { defaults, layouts, parseSettings, storageKey, themes } from './clock';
import type { Settings } from './clock';
import { effects, fits, shadowModes, slugFor } from './features';
import type { Period } from './features';
import type { Instance } from './instances';
import { clockApi, clockPath, clocksPath, orderedPhotos, remote } from './remote';
import type { ClockDetail, Photo, SavedClock } from './remote';
import { ClockView } from './clock-view';
import { photoUpload } from './photo-upload';

export function loadSettings(key = storageKey) {
  try { return parseSettings(localStorage.getItem(key)); } catch { return defaults; }
}

function Feature({ title, enabled, onToggle, period, onPeriod, children }: {
  title: string; enabled: boolean; onToggle: (enabled: boolean) => void;
  period: Period; onPeriod: (period: Period) => void; children: ReactNode;
}) {
  return (
    <section className="feature">
      <label className="feature-toggle"><input type="checkbox" checked={enabled} onChange={e => onToggle(e.target.checked)} /> {title}</label>
      {enabled && <details open>
        <summary>{title} settings</summary>
        <fieldset className="period">
          <legend>Active period · device time</legend>
          <label>From <input type="time" required value={period.start} onChange={e => onPeriod({ ...period, start: e.target.value })} /></label>
          <label>Until <input type="time" required value={period.end} onChange={e => onPeriod({ ...period, end: e.target.value })} /></label>
          <small>{period.start === period.end ? 'All day' : 'Repeats daily'}</small>
        </fieldset>
        {children}
      </details>}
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
  const local = !item && !creating && !legacy;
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

  async function upload(file: File) {
    if (!item || busy) return;
    pending(true);
    try {
      const data = await photoUpload(file);
      const photo = await remote<Photo>(clockApi(item.slug) + '&photos=1', 'POST', { data });
      setPhotos(current => [...current, photo].sort((a, b) => a.position - b.position));
      setMessage('Photo uploaded. Refresh an open display to load it.');
    } catch (error) { setMessage((error as Error).message); }
    finally { pending(false); }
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
    <div className="grid">
      <section className="preview" aria-labelledby="preview-title">
        <header className="panel-heading"><h2 id="preview-title">Live preview</h2></header>
        <div className="preview-frame"><ClockView settings={settings} photos={photos} /></div>
        <div className="preview-footer"><span>Uses this device’s local time</span><span>{themes[settings.theme].label}</span></div>
      </section>
      <form className="settings" onSubmit={save}>
        <header className="panel-heading"><h2>Appearance</h2><button type="button" className="reset" disabled={busy} onClick={() => update(defaults)}>Reset</button></header>
        <fieldset className="fields" disabled={busy}>
          {!local && <label className="name-field">Clock name<input value={name} maxLength={60} required onChange={e => { setName(e.target.value); setDirty(true); setMessage(''); }} />
            {(item || slugFor(name)) && <small>{clockPath(item?.slug ?? slugFor(name))}</small>}
          </label>}
          <Feature title="Clock" enabled={settings.clock.enabled} onToggle={enabled => clockUpdate({ enabled })}
            period={settings.clock.period} onPeriod={period => clockUpdate({ period })}>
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
          {!local && <Feature title="Photo carousel" enabled={settings.photos.enabled} onToggle={enabled => photoUpdate({ enabled })}
            period={settings.photos.period} onPeriod={period => photoUpdate({ period })}>
            <div className="photo-options">
              <label className="name-field">Movement<select value={settings.photos.effect} onChange={e => photoUpdate({ effect: e.target.value as Settings['photos']['effect'] })}>
                {effects.map(value => <option key={value}>{value}</option>)}
              </select></label>
              <label className="name-field">Photo fit<select value={settings.photos.fit} onChange={e => photoUpdate({ fit: e.target.value as Settings['photos']['fit'] })}>
                {fits.map(value => <option key={value}>{value}</option>)}
              </select></label>
            </div>
            <label className="name-field">Seconds per photo (0 for manual)<input type="number" min="0" max="300" required
              value={settings.photos.interval} onChange={e => photoUpdate({ interval: Number(e.target.value) })} /></label>
            <Range label="Photo dimming" min={0} max={85} value={settings.photos.dim} unit="%" onChange={dim => photoUpdate({ dim })} />
            {item ? <>
              <label className="name-field">Upload photo ({photos.length}/12)<input type="file" accept="image/jpeg,image/png,image/webp" disabled={photos.length >= 12}
                onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void upload(file); }} /></label>
              {photos.length > 0 && <ol className="photo-list">{ordered.map((photo, index) => <li key={photo.id}>
                <img src={photo.url} alt={photo.caption || `Photo ${index + 1}`} />
                <div className="photo-order">
                  <button type="button" disabled={index === 0} aria-label={`Move photo ${index + 1} earlier`} onClick={() => movePhoto(index, -1)}>‹</button>
                  <button type="button" disabled={index === ordered.length - 1} aria-label={`Move photo ${index + 1} later`} onClick={() => movePhoto(index, 1)}>›</button>
                </div><button type="button" className="reset" aria-label={`Remove photo ${index + 1}`} onClick={() => void deletePhoto(photo.id)}>Remove</button>
              </li>)}</ol>}
            </> : <small>Save the clock before uploading photos.</small>}
          </Feature>}
        </fieldset>
        <div className="settings-footer">
          {!local && <button className="button" disabled={busy || !name.trim() || (!!item && !dirty)}>
            {busy ? 'Working…' : creating ? 'Create clock' : legacy ? 'Move to account' : 'Save changes'}
          </button>}
          {item && <button type="button" className="reset" disabled={busy} onClick={() => void deleteClock()}>Delete clock</button>}
          <span role="status">{message || (local ? 'Changes save in this browser.' : item && dirty ? 'Unsaved changes' : '')}</span>
        </div>
      </form>
    </div>
  );
}
