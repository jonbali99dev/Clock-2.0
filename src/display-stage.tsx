import { useEffect, useRef, useState } from 'react';
import { activeAt } from './features';
import { defaults } from './clock';
import type { Settings } from './clock';
import { ClockView } from './clock-view';
import type { ClockDetail } from './remote';
import { useWakeLock } from './wake-lock';
import { useAlarms, useAlarmSound } from './alarm-runtime';
import { WeatherDisplay } from './weather-display';

type FullscreenNode = HTMLElement & { webkitRequestFullscreen?: () => void; webkitRequestFullScreen?: () => void };
type FullscreenDocument = Document & { webkitFullscreenElement?: Element };

export function DisplayStage({ item, notice, legacySettings }: { item?: ClockDetail; notice?: string; legacySettings?: Settings }) {
  const settings = item?.settings ?? legacySettings ?? defaults;
  const stage = useRef<FullscreenNode>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [weatherUntil, setWeatherUntil] = useState(0);
  const wake = useWakeLock();

  const alarm = useAlarms(settings.alarms, item?.id ?? window.location.hash ?? 'local', (event, id) => {
    const { weather } = settings;
    if (weather.enabled && (!weather.alarmId || weather.alarmId === id) &&
        (weather.onAlarm === event || weather.onAlarm === 'both')) {
      setWeatherUntil(Date.now() + weather.minutes * 60_000);
    }
  });
  const sound = useAlarmSound(!!alarm.ring);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    const trackFullscreen = () => setFullscreen(!!(document.fullscreenElement || (document as FullscreenDocument).webkitFullscreenElement));
    document.addEventListener('fullscreenchange', trackFullscreen);
    document.addEventListener('webkitfullscreenchange', trackFullscreen);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('fullscreenchange', trackFullscreen);
      document.removeEventListener('webkitfullscreenchange', trackFullscreen);
    };
  }, []);

  async function start() {
    if (settings.alarms.enabled) sound.enableSound();
    wake();
    const element = stage.current;
    if (!element) return;
    setRunning(true);
    try {
      if (document.fullscreenElement || (document as FullscreenDocument).webkitFullscreenElement ||
          window.matchMedia('(display-mode: standalone)').matches) return;
      if (element.requestFullscreen) await element.requestFullscreen();
      else if (element.webkitRequestFullscreen) element.webkitRequestFullscreen();
      else if (element.webkitRequestFullScreen) element.webkitRequestFullScreen();
      else setMessage('For a fullscreen display on this device, add this page to your Home Screen.');
    } catch { setMessage('Fullscreen is unavailable. Try your browser’s fullscreen or Home Screen option.'); }
  }

  const weather = settings.weather;
  const showWeather = weather.enabled && weather.lat !== null && weather.lon !== null &&
    ((weather.scheduled && activeAt(weather.period, now)) || +now < weatherUntil);
  const overlay = <WeatherDisplay settings={weather} now={now} visible={showWeather} shadow={settings.clock.shadow} />;

  return (
    <main className="display" ref={stage}>
      <ClockView settings={settings} photos={item?.photos} overlay={overlay} weatherVisible={showWeather} />
      {!fullscreen && (!running || !window.matchMedia('(display-mode: standalone)').matches) &&
        <button type="button" className="display-start" onClick={() => void start()}>
          {settings.alarms.enabled && !sound.armed ? 'Fullscreen & enable alarm sound' : 'Fullscreen'}
        </button>}
      {notice && <p className="display-notice" role="status">{notice}</p>}
      {!notice && message && <p className="display-notice" role="status">{message}
        <button type="button" onClick={() => setMessage('')} aria-label="Hide fullscreen instructions">×</button>
      </p>}
      {alarm.ring && <section className="alarm-overlay" role="alertdialog" aria-label="Alarm ringing" key={alarm.ring.key}>
        <div className="alarm-card">
          <span>{alarm.count > 1 ? `Alarm · ${alarm.count} ringing` : 'Alarm'}</span>
          <strong>{alarm.ring.alarm.time}</strong>
          <h2>{alarm.ring.alarm.name || 'Alarm'}</h2>
          <div className="alarm-actions">
            {alarm.ring.alarm.snooze > 0 && <button type="button" className="secondary-button" onClick={() => alarm.resolve(true)}>Snooze · {alarm.ring.alarm.snooze} min</button>}
            <button type="button" className="button" autoFocus onClick={() => alarm.resolve(false)}>Stop alarm</button>
          </div>
        </div>
      </section>}
      {!alarm.ring && alarm.snoozedUntil && <small className="snooze-note">Snoozed until {new Date(alarm.snoozedUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>}
    </main>
  );
}
