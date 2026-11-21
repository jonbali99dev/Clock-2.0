import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { clockParts, defaults, layouts, parseSettings, storageKey, themes } from './clock';
import type { Settings } from './clock';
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
  const [settings, setSettings] = useState(loadSettings);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setSettings(loadSettings());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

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

  return <main className="display"><Clock settings={settings} /><a className="back" href="/control">← Controller</a></main>;
}

function Control() {
  const [settings, setSettings] = useState(loadSettings);
  const [persisted, setPersisted] = useState(true);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
      setPersisted(true);
    } catch {
      setPersisted(false);
    }
  }, [settings]);
  const update = (patch: Partial<Settings>) => setSettings(current => ({ ...current, ...patch }));

  return (
    <div className="shell">
      <header className="topbar">
        <a href="/control" className="brand"><span className="mark" aria-hidden="true">◷</span> Room Clock <span className="brand-extra">& Display</span></a>
        <a href="/display" className="button button--open">Open display <span aria-hidden="true">↗</span></a>
      </header>
      <main className="workspace">
        <h1>Clock setup</h1>
        <p className="subtitle">Make a spare screen into a room clock.</p>
        <div className="grid">
          <section className="preview" aria-labelledby="preview-title">
            <header className="panel-heading"><h2 id="preview-title">Live preview</h2><span className="live"><span /> Live</span></header>
            <div className="preview-frame"><Clock settings={settings} /></div>
            <div className="preview-footer"><span>Uses your device’s local time</span><span>{themes[settings.theme].label}</span></div>
          </section>
          <section className="settings" aria-labelledby="settings-title">
            <header className="panel-heading"><h2 id="settings-title">Appearance</h2><button className="reset" onClick={() => setSettings(defaults)}>Reset</button></header>
            <div className="fields">
              <fieldset><legend>Theme</legend>
                <div className="themes">{Object.entries(themes).map(([key, theme]) => (
                  <button key={key} className="theme" aria-pressed={settings.theme === key}
                    onClick={() => update({ theme: key as Settings['theme'], foreground: theme.foreground, background: theme.background })}>
                    <span className="swatch" style={{ color: theme.foreground, background: theme.background }} aria-hidden="true">Aa</span>
                    {theme.label}
                  </button>
                ))}</div>
              </fieldset>
              <fieldset><legend>Layout</legend>
                <div className="segments">{Object.entries(layouts).map(([key, label]) => (
                  <button key={key} aria-pressed={settings.layout === key} onClick={() => update({ layout: key as Settings['layout'] })}>{label}</button>
                ))}</div>
              </fieldset>
              <fieldset><legend>Time format</legend>
                <div className="segments">{(['12', '24'] as const).map(format => (
                  <button key={format} aria-pressed={settings.format === format} onClick={() => update({ format })}>{format}-hour</button>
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
            </div>
            <div className="settings-footer" role="status">{persisted ? 'Changes save in this browser.' : 'Browser storage is unavailable. Changes are temporary.'}</div>
          </section>
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  window.location.pathname.replace(/\/$/, '') === '/display' ? <Display /> : <Control />,
);
