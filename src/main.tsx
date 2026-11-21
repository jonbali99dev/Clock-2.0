import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { clockParts, defaults, layouts, parseSettings, storageKey, themes } from './clock';
import type { Settings } from './clock';
import { displayPath, isInstanceId, requestInstances } from './instances';
import type { Instance } from './instances';
import './style.css';

function loadSettings() {
  try {
    return parseSettings(localStorage.getItem(storageKey));
  } catch {
    return defaults;
  }
}

function Clock({ settings }: { settings: Settings }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 250);
    return () => window.clearInterval(timer);
  }, []);
  const [hour, minute, second, period] = clockParts(now, settings.format);
  const date = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const offset = Math.floor(now.getTime() / 60_000) % 5 - 2;

  return (
    <div className="clock" style={{ color: settings.foreground, background: settings.background }}>
      <div className="clock-face" style={settings.theme === 'oled' ? { transform: `translate(${offset * 3}px, ${offset * 2}px)` } : undefined}>
        <div className={`time time--${settings.layout}`} role="img" aria-label={`${hour}:${minute}${settings.seconds ? ':' + second : ''} ${period}`.trim()}>
          <span aria-hidden="true">{hour}</span>
          <span className="separator" aria-hidden="true">:</span>
          <span aria-hidden="true">{minute}</span>
          {(settings.seconds || period) && (
            <span className="time-detail" aria-hidden="true">
              {settings.seconds && <span>{second}</span>}
              {period && <span>{period}</span>}
            </span>
          )}
        </div>
        {settings.date && <div className="date">{date}</div>}
      </div>
    </div>
  );
}

function Display() {
  const [link, setLink] = useState(() => window.location.hash.slice(1));
  useEffect(() => {
    const update = () => setLink(window.location.hash.slice(1));
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return <DisplayClock key={link} link={link} />;
}

function DisplayClock({ link }: { link: string }) {
  const cacheKey = storageKey + '.' + link;
  const [settings, setSettings] = useState(() => {
    if (!link) return loadSettings();
    if (!isInstanceId(link)) return defaults;
    try {
      return parseSettings(localStorage.getItem(cacheKey));
    } catch {
      return defaults;
    }
  });
  const [notice, setNotice] = useState(link ? 'Loading display…' : '');
  useEffect(() => {
    if (link) {
      if (!isInstanceId(link)) {
        setNotice('Display link not found.');
        return;
      }
      const controller = new AbortController();
      requestInstances<{ settings: Settings }>({
        credentials: 'omit',
        headers: { 'X-Clock-Display': link },
        signal: controller.signal,
      }).then(result => {
        if (controller.signal.aborted) return;
        setSettings(result.settings);
        setNotice('');
        try {
          localStorage.setItem(cacheKey, JSON.stringify(result.settings));
        } catch {
          // The clock still works when storage is unavailable.
        }
      }).catch(() => {
        if (!controller.signal.aborted) setNotice('Could not load this display. Refresh to retry.');
      });
      return () => controller.abort();
    }

    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setSettings(loadSettings());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [link, cacheKey]);

  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let stopped = false;
    let requesting = false;
    async function keepAwake() {
      if (!navigator.wakeLock || document.visibilityState !== 'visible' || requesting || (lock && !lock.released)) return;
      requesting = true;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (stopped || document.visibilityState !== 'visible') await next.release();
        else lock = next;
      } catch {
        // The browser can reject wake lock when power saving is active.
      } finally {
        requesting = false;
      }
    }
    void keepAwake();
    document.addEventListener('visibilitychange', keepAwake);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', keepAwake);
      void lock?.release().catch(() => {});
    };
  }, []);

  return (
    <main className="display">
      <Clock settings={settings} />
      <a className="back" href="/control">← Controller</a>
      {notice && <p className="display-notice" role="status">{notice}</p>}
    </main>
  );
}

function Control() {
  const [instances, setInstances] = useState<Instance[]>([]);
  const [ready, setReady] = useState(false);
  const [listError, setListError] = useState('');
  const [selectedId, setSelectedId] = useState(() => window.location.hash.slice(1));
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    requestInstances<Instance[]>({ signal: controller.signal }).then(items => {
      if (!controller.signal.aborted) {
        setInstances(items);
        setReady(true);
      }
    }).catch(() => {
      if (!controller.signal.aborted) setListError('Saved displays are unavailable. Refresh to try again.');
    });
    return () => controller.abort();
  }, []);

  const selected = instances.find(instance => instance.id === selectedId);
  const choose = (id: string) => {
    setSelectedId(id);
    const url = new URL(window.location.href);
    url.hash = id;
    window.history.replaceState(null, '', url);
  };
  const onSaved = (item: Instance) => {
    setInstances(current => current.some(instance => instance.id === item.id)
      ? current.map(instance => instance.id === item.id ? item : instance)
      : [...current, item]);
    setCreating(false);
    choose(item.id);
  };

  return (
    <div className="shell">
      <header className="topbar">
        <a href="/control" className="brand"><span className="mark" aria-hidden="true">◷</span> Room Clock <span className="brand-extra">& Display</span></a>
        <a href={selected && !creating ? displayPath(selected.id) : '/display'} className="button button--open">Open display <span aria-hidden="true">↗</span></a>
      </header>
      <main className="workspace">
        <h1>Clock setup</h1>
        <p className="subtitle">Make a spare screen into a room clock.</p>
        <section className="instance-picker" aria-label="Saved displays">
          <label>Display
            <select disabled={saving} value={creating ? 'new' : selected?.id ?? ''} onChange={event => {
              setCreating(event.target.value === 'new');
              if (event.target.value !== 'new') choose(event.target.value);
            }}>
              <option value="">Local clock</option>
              {instances.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              {creating && <option value="new">New display</option>}
            </select>
          </label>
          <button className="button" disabled={!ready || creating || saving} onClick={() => setCreating(true)}>New display</button>
          {selected && !creating && <CopyLink key={selected.id} id={selected.id} />}
          {listError && <span role="status">{listError}</span>}
        </section>
        <Editor key={creating ? 'new' : selected?.id ?? 'local'} instance={creating ? undefined : selected}
          creating={creating} saving={saving} setSaving={setSaving} onSaved={onSaved} />
      </main>
    </div>
  );
}

function CopyLink({ id }: { id: string }) {
  const link = new URL(displayPath(id), window.location.origin).href;
  const [showLink, setShowLink] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <>
      <button className="secondary-button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(link);
          setCopied(true);
        } catch {
          setShowLink(true);
        }
      }}>{copied ? 'Link copied' : 'Copy display link'}</button>
      {showLink && <input className="share-link" aria-label="Display link" value={link} readOnly onFocus={event => event.target.select()} />}
    </>
  );
}

function Editor({ instance, creating, saving, setSaving, onSaved }: {
  instance?: Instance;
  creating: boolean;
  saving: boolean;
  setSaving: (saving: boolean) => void;
  onSaved: (instance: Instance) => void;
}) {
  const [settings, setSettings] = useState(() => instance?.settings ?? loadSettings());
  const [name, setName] = useState(instance?.name ?? '');
  const [saved, setSaved] = useState(instance);
  const [message, setMessage] = useState('');
  const remote = creating || !!instance;
  const [persisted, setPersisted] = useState(true);
  useEffect(() => {
    if (remote) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
      setPersisted(true);
    } catch {
      setPersisted(false);
    }
  }, [settings, remote]);
  const update = (patch: Partial<Settings>) => {
    setMessage('');
    setSettings(current => ({ ...current, ...patch }));
  };

  const dirty = !saved || name !== saved.name || settings !== saved.settings;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    setMessage('');
    try {
      const item = await requestInstances<Instance>({
        method: saved ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: saved?.id, revision: saved?.revision, name, settings }),
      });
      setSaved(item);
      setSettings(item.settings);
      setName(item.name);
      setMessage('Saved. Refresh the display to apply changes.');
      onSaved(item);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to save this display.');
    } finally {
      setSaving(false);
    }
  }

  return (
        <div className="grid">
          <section className="preview" aria-labelledby="preview-title">
            <header className="panel-heading"><h2 id="preview-title">Live preview</h2><span className="live"><span /> Live</span></header>
            <div className="preview-frame"><Clock settings={settings} /></div>
            <div className="preview-footer"><span>Uses your device’s local time</span><span>{themes[settings.theme].label}</span></div>
          </section>
          <form className="settings" aria-labelledby="settings-title" onSubmit={save}>
            <header className="panel-heading"><h2 id="settings-title">Appearance</h2><button type="button" className="reset" disabled={saving} onClick={() => update(defaults)}>Reset</button></header>
            <fieldset className="fields" disabled={saving}>
              {remote && <label className="name-field">Display name
                <input value={name} onChange={event => { setMessage(''); setName(event.target.value); }} maxLength={60} required />
              </label>}
              <fieldset><legend>Theme</legend>
                <div className="themes">{Object.entries(themes).map(([key, theme]) => (
                  <button type="button" key={key} className="theme" aria-pressed={settings.theme === key}
                    onClick={() => update({ theme: key as Settings['theme'], foreground: theme.foreground, background: theme.background })}>
                    <span className="swatch" style={{ color: theme.foreground, background: theme.background }} aria-hidden="true">Aa</span>
                    {theme.label}
                  </button>
                ))}</div>
              </fieldset>
              <fieldset><legend>Layout</legend>
                <div className="segments">{Object.entries(layouts).map(([key, label]) => (
                  <button type="button" key={key} aria-pressed={settings.layout === key} onClick={() => update({ layout: key as Settings['layout'] })}>{label}</button>
                ))}</div>
              </fieldset>
              <fieldset><legend>Time format</legend>
                <div className="segments">{(['12', '24'] as const).map(format => (
                  <button type="button" key={format} aria-pressed={settings.format === format} onClick={() => update({ format })}>{format}-hour</button>
                ))}</div>
              </fieldset>
              <div className="custom">
                <label>Text <input type="color" value={settings.foreground} onChange={event => update({ foreground: event.target.value })} /></label>
                <label>Background <input type="color" value={settings.background} onChange={event => update({ background: event.target.value })} /></label>
              </div>
              <div className="toggles">
                <label><input type="checkbox" checked={settings.date} onChange={event => update({ date: event.target.checked })} /> Show date</label>
                <label><input type="checkbox" checked={settings.seconds} onChange={event => update({ seconds: event.target.checked })} /> Show seconds</label>
              </div>
            </fieldset>
            <div className="settings-footer">
              {remote && <button type="submit" className="button" disabled={saving || !dirty || !name.trim()}>
                {saving ? 'Saving…' : creating ? 'Create display' : 'Save changes'}
              </button>}
              <span role="status">{remote
                ? (message || (saving ? '' : dirty ? 'Unsaved changes' : 'Refresh the display to load saved settings.'))
                : persisted ? 'Changes save in this browser.' : 'Browser storage is unavailable. Changes are temporary.'}</span>
            </div>
          </form>
        </div>
  );
}

createRoot(document.getElementById('root')!).render(
  window.location.pathname.replace(/\/$/, '') === '/display' ? <Display /> : <Control />,
);
