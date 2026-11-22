import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { authClient, SignIn } from './account';
import { defaults, parseSettings, storageKey } from './clock';
import { DisplayStage } from './display-stage';
import { Editor, loadSettings } from './editor';
import { isInstanceId, requestInstances } from './instances';
import type { Instance } from './instances';
import { clockApi, clockPath, clocksPath, remote } from './remote';
import type { ClockDetail, SavedClock } from './remote';
import { isSlug } from './features';
import './style.css';

type User = { id: string; email: string };

function TopBar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="topbar">
      <a href="/control" className="brand"><span className="mark" aria-hidden="true">◷</span> Room Clock <span className="brand-extra">& Display</span></a>
      <div className="top-actions">{children}</div>
    </header>
  );
}

function DisplayGestureGuide() {
  return (
    <details className="gesture-guide">
      <summary>Display gesture cheat sheet</summary>
      <dl>
        <dt>2 taps on the clock</dt><dd>Enter OLED standby. Double-tap anywhere on the standby screen to return.</dd>
        <dt>2 taps on the date or forecast</dt><dd>Open or close Weather when configured.</dd>
        <dt>3 taps on the date</dt><dd>Refresh the display and load saved settings.</dd>
        <dt>3 taps on the clock</dt><dd>Toggle display dimming.</dd>
        <dt>3 taps elsewhere</dt><dd>Show or hide the enabled photo carousel, even outside its scheduled hours.</dd>
      </dl>
    </details>
  );
}

function NamedDisplay({ slug }: { slug: string }) {
  const [item, setItem] = useState<ClockDetail>();
  const [notice, setNotice] = useState('Loading clock…');
  useEffect(() => {
    let current = true;
    remote<ClockDetail>(clockApi(slug)).then(data => {
      if (current) { setItem(data); setNotice(''); }
    }).catch((error: Error) => { if (current) setNotice(error.message); });
    return () => { current = false; };
  }, [slug]);
  if (!item) return <main className="display display-loading"><p className="display-notice" role="status">{notice}</p></main>;
  return <DisplayStage key={item.id} item={item} />;
}

function LegacyDisplay() {
  const [link, setLink] = useState(() => window.location.hash.slice(1));
  useEffect(() => {
    const update = () => setLink(window.location.hash.slice(1));
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return <LegacyClock key={link} link={link} />;
}

function LegacyClock({ link }: { link: string }) {
  const cacheKey = link && isInstanceId(link) ? storageKey + '.' + link : storageKey;
  const [settings, setSettings] = useState(() => loadSettings(cacheKey));
  const [notice, setNotice] = useState(link ? 'Loading display…' : '');
  useEffect(() => {
    if (!link) {
      const sync = (event: StorageEvent) => {
        if (event.key === storageKey || event.key === null) setSettings(loadSettings());
      };
      window.addEventListener('storage', sync);
      return () => window.removeEventListener('storage', sync);
    }
    if (!isInstanceId(link)) {
      setNotice('Display link not found.');
      return;
    }
    const aborter = new AbortController();
    requestInstances<{ settings: unknown }>({ credentials: 'omit', headers: { 'X-Clock-Display': link }, signal: aborter.signal })
      .then(data => {
        if (aborter.signal.aborted) return;
        const parsed = parseSettings(JSON.stringify(data.settings));
        setSettings(parsed);
        setNotice('');
        try { localStorage.setItem(cacheKey, JSON.stringify(parsed)); } catch { /* Clock still works. */ }
      }).catch(() => {
        if (!aborter.signal.aborted) setNotice('This link is unavailable. If the clock moved to an account, open its new link.');
      });
    return () => aborter.abort();
  }, [cacheKey, link]);
  return <DisplayStage legacySettings={settings} notice={notice} />;
}

function CopyLink({ slug }: { slug: string }) {
  const [status, setStatus] = useState('');
  const link = new URL(clockPath(slug), window.location.origin).href;
  return <>
    <button className="secondary-button" onClick={async () => {
      try { await navigator.clipboard.writeText(link); setStatus('Copied'); }
      catch { setStatus('Show'); }
    }}>{status === 'Copied' ? 'Link copied' : 'Copy link'}</button>
    {status === 'Show' && <input className="share-link" aria-label="Clock link" value={link} readOnly onFocus={e => e.target.select()} />}
  </>;
}

function AccountControl({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [clocks, setClocks] = useState<SavedClock[]>();
  const [legacy, setLegacy] = useState<Instance[]>([]);
  const [selection, setSelection] = useState(() => window.location.hash.slice(1));
  const [detail, setDetail] = useState<ClockDetail>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const selected = clocks?.find(clock => clock.slug === selection);
  const importClock = legacy.find(clock => 'previous:' + clock.id === selection);
  const creating = selection === 'new:';
  const slug = selected?.slug;
  useEffect(() => {
    let current = true;
    remote<SavedClock[]>(clocksPath).then(items => {
      if (current) setClocks(items);
    }).catch((error: Error) => { if (current) setNotice(error.message); });
    requestInstances<Instance[]>().then(items => { if (current) setLegacy(items); }).catch(() => {});
    return () => { current = false; };
  }, []);
  useEffect(() => {
    if (!slug) return;
    let current = true;
    remote<ClockDetail>(clockApi(slug)).then(item => {
      if (current) setDetail(item);
    }).catch((error: Error) => { if (current) setNotice(error.message); });
    return () => { current = false; };
  }, [slug]);

  function select(value: string) {
    setSelection(value);
    setNotice('');
    const url = new URL(window.location.href);
    url.hash = value.includes(':') ? '' : value;
    window.history.replaceState(null, '', url);
  }
  function saved(clock: SavedClock) {
    setClocks(previous => previous?.some(item => item.id === clock.id)
      ? previous.map(item => item.id === clock.id ? clock : item)
      : [...(previous ?? []), clock]);
    setLegacy(items => items.filter(item => item.id !== clock.id));
    if (clock.slug !== slug) select(clock.slug);
  }

  return <>
    <TopBar>
      {slug && <a href={clockPath(slug)} className="button">Open display ↗</a>}
      <button className="secondary-button" disabled={busy} onClick={onSignOut}>Sign out</button>
    </TopBar>
    <main className="workspace">
      <h1>Your clocks</h1>
      <p className="subtitle">{user.email}</p>
      <DisplayGestureGuide />
      <section className="instance-picker" aria-label="Saved clocks">
        <label>Clock
          <select disabled={!clocks || busy}
            value={creating || selected || importClock ? selection : ''} onChange={e => select(e.target.value)}>
            <option value="">Choose a clock</option>
            {clocks?.map(clock => <option key={clock.id} value={clock.slug}>{clock.name}</option>)}
            {legacy.length > 0 && <optgroup label="From this browser">{legacy.map(clock =>
              <option key={clock.id} value={'previous:' + clock.id}>Move {clock.name} to account</option>)}</optgroup>}
            {creating && <option value="new:">New clock</option>}
          </select>
        </label>
        <button className="button" disabled={!clocks || busy || creating || clocks.length >= 10} onClick={() => select('new:')}>New clock</button>
        {slug && <CopyLink key={slug} slug={slug} />}
        {clocks && <span>{clocks.length}/10 clocks</span>}
        {clocks?.length === 10 && <small>Delete a clock to make room for another.</small>}
      </section>
      {notice && <p role="status">{notice}</p>}
      {creating && <Editor key="new" creating onSave={saved} setBusy={setBusy} />}
      {importClock && <Editor key={importClock.id} legacy={importClock} onSave={saved} setBusy={setBusy} />}
      {slug && detail?.slug === slug && <Editor key={slug} item={detail} onSave={saved} setBusy={setBusy}
        onDelete={() => { setClocks(items => items?.filter(item => item.slug !== slug)); setDetail(undefined); select(''); }} />}
      {slug && detail?.slug !== slug && !notice && <p role="status">Loading clock…</p>}
      {clocks && selection && !creating && !selected && !importClock && <p role="status">Choose a clock from your account.</p>}
    </main>
  </>;
}

function AccountApp({ slug }: { slug?: string }) {
  const [user, setUser] = useState<User | null>();
  const [notice, setNotice] = useState('');
  const load = async () => {
    try {
      const { data, error } = await authClient.getSession();
      if (error) throw new Error(error.message);
      setUser(data?.user ?? null);
      setNotice('');
    } catch (error) {
      setUser(null);
      setNotice((error as Error).message || 'Unable to check sign-in.');
    }
  };
  useEffect(() => { void load(); }, []);

  if (user && slug) return <NamedDisplay slug={slug} />;
  if (user) return <AccountControl key={user.id} user={user} onSignOut={async () => {
    try {
      const { error } = await authClient.signOut();
      if (error) throw new Error(error.message);
      setUser(null);
    } catch (error) { window.alert((error as Error).message || 'Sign-out failed.'); }
  }} />;
  return <>
    <TopBar><a className="secondary-button" href="/control?local=1">Local clock</a></TopBar>
    <main className="workspace">
      <h1>{slug ? 'Open your clock' : 'Clock setup'}</h1>
      <p className="subtitle">Sign in to access your saved clocks on this device.</p>
      {notice && <p role="status">{notice}</p>}
      {user === undefined ? <p role="status">Checking sign-in…</p> : <SignIn onSignedIn={() => void load()} />}
    </main>
  </>;
}

const path = window.location.pathname.replace(/\/$/, '');
if (path === '/display' || path.startsWith('/display/')) {
  document.documentElement.classList.add('clock-display-page');
  document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1.0, viewport-fit=cover');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#000000');
}
const slug = path.startsWith('/display/') ? path.slice('/display/'.length) : undefined;
const local = new URLSearchParams(window.location.search).has('local');

createRoot(document.getElementById('root')!).render(
  path === '/display' ? <LegacyDisplay />
    : slug && !isSlug(slug) ? <DisplayStage notice="Clock not found." />
      : !slug && local ? <>
        <TopBar><a className="button" href="/control">Saved clocks</a><a className="secondary-button" href="/display">Open display</a></TopBar>
        <main className="workspace"><h1>Local clock</h1><DisplayGestureGuide /><Editor /></main>
      </>
        : <AccountApp slug={slug} />,
);
