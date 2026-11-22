import { upcomingAlarm } from './bedside';
import { FlightDisplay } from './flight-display';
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
  const sound = useAlarmSound(alarm.ring?.alarm.tone, settings.alarms.items.find(item => item.enabled)?.tone ?? 'classic');
  const hasAlarm = settings.alarms.enabled && settings.alarms.items.some(item => item.enabled);
  const nextAlarm = upcomingAlarm(settings.alarms, now);
  const timeLabel = (value: number) => new Date(value).toLocaleTimeString([], {
    hour: 'numeric', minute: '2-digit', hour12: settings.format === '12',
  });
  const canRetry = sound.state === 'blocked' || sound.state === 'error';
  const audioMessage = sound.state === 'blocked' ? 'Chrome blocked automatic sound. Tap Play alarm to hear it.'
    : 'The alarm sound could not play. Check Chrome’s sound setting and the device audio output.';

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

  const clockStatus = alarm.snoozedUntil ? <>
    <span>Snoozed until {timeLabel(alarm.snoozedUntil)}</span>
    <button type="button" onClick={alarm.cancelSnooze} aria-label="Cancel snooze">×</button>
  </> : nextAlarm !== undefined ? <span>Alarm at {timeLabel(nextAlarm)}</span> : undefined;

  return (
    <main className="display" ref={stage}>
      <audio ref={sound.audio} preload="none" />
      <ClockView settings={settings} photos={item?.photos} overlay={overlay} weatherVisible={showWeather} clockStatus={clockStatus} />
      <FlightDisplay settings={settings.flights} now={now} />
      <div className="display-tools">
        {hasAlarm && !alarm.ring && (!fullscreen || sound.state !== 'ready') && <button type="button" onClick={sound.test}>Test alarm sound</button>}
        {!fullscreen && (!running || !window.matchMedia('(display-mode: standalone)').matches) &&
          <button type="button" onClick={() => { if (hasAlarm && sound.state !== 'ready') sound.test(); void start(); }}>
            {hasAlarm && sound.state !== 'ready' ? 'Fullscreen & test sound' : 'Fullscreen'}
          </button>}
      </div>
      {!alarm.ring && canRetry && <p className="display-audio-status" role="status">Sound blocked or unavailable. Tap Test alarm sound.</p>}
      {notice && <p className="display-notice" role="status">{notice}</p>}
      {!notice && message && <p className="display-notice" role="status">{message}
        <button type="button" onClick={() => setMessage('')} aria-label="Hide fullscreen instructions">×</button>
      </p>}
      {alarm.ring && <section className="alarm-overlay" role="alertdialog" aria-label="Alarm ringing" aria-modal="true" key={alarm.ring.key}>
        <div className="alarm-card">
          <span>{alarm.count > 1 ? `Alarm · ${alarm.count} ringing` : 'Alarm'}</span>
          <strong className="ringing-time">{alarm.ring.alarm.time}</strong>
          <h2>{alarm.ring.alarm.name || 'Alarm'}</h2>
          {canRetry && <p role="status">{audioMessage}</p>}
          <div className="alarm-actions">
            {canRetry && <button type="button" className="secondary-button" onClick={sound.test}>Play alarm</button>}
            {alarm.ring.alarm.snooze > 0 && <button type="button" className="secondary-button" onClick={() => alarm.resolve(true)}>Snooze · {alarm.ring.alarm.snooze} min</button>}
            <button type="button" className="button" autoFocus onClick={() => alarm.resolve(false)}>Stop alarm</button>
          </div>
        </div>
      </section>}
    </main>
  );
}
