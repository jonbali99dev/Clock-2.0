import { AlarmOverlay } from './alarm-overlay';
import { StandbyClock } from './standby';
import { upcomingAlarm } from './bedside';
import { FlightDisplay } from './flight-display';
import { useEffect, useRef, useState } from 'react';
import { activeAt } from './features';
import { alarmBrightnessUntil, clockOpacity, defaults } from './clock';
import { useDisplayGestures } from './display-gestures';
import type { Settings } from './clock';
import { ClockView } from './clock-view';
import type { ClockDetail } from './remote';
import { useWakeLock } from './wake-lock';
import { useAlarms, useAlarmSound } from './alarm-runtime';
import { WeatherDisplay } from './weather-display';
import { TransitDisplay } from './transit-display';
import { transitProfileForAlarm, transitWidgetActive } from './transit';

type FullscreenNode = HTMLElement & { webkitRequestFullscreen?: () => void; webkitRequestFullScreen?: () => void };
type FullscreenDocument = Document & { webkitFullscreenElement?: Element };

function fullscreenElement() {
  return document.fullscreenElement || (document as FullscreenDocument).webkitFullscreenElement;
}

export function DisplayStage({ item, notice, legacySettings }: { item?: ClockDetail; notice?: string; legacySettings?: Settings }) {
  const settings = item?.settings ?? legacySettings ?? defaults;
  const stage = useRef<FullscreenNode>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [weatherUntil, setWeatherUntil] = useState(0);
  const alarmScope = item?.id ?? window.location.hash;
  const brightnessKey = 'room-clock.alarm-brightness.' + alarmScope;
  const [brightUntil, setBrightUntil] = useState(() => {
    try { return Number(sessionStorage.getItem(brightnessKey)) || 0; } catch { return 0; }
  });
  function setAlarmBrightness(until: number) {
    setBrightUntil(until);
    try { sessionStorage.setItem(brightnessKey, String(until)); } catch { /* Brightness still updates in this tab. */ }
  }
  const transitKey = item ? 'room-clock.transit.' + item.id : '';
  const [transitTrigger, setTransitTrigger] = useState<{ id: string; time: number } | null>(() => {
    try { return transitKey ? JSON.parse(sessionStorage.getItem(transitKey) ?? 'null') : null; }
    catch { return null; }
  });
  const [photoToggle, setPhotoToggle] = useState(0);
  const [dimmerOverride, setDimmerOverride] = useState<boolean>();
  const [weatherOverride, setWeatherOverride] = useState<boolean>();
  const [standbyState, setStandby] = useState<{ started: number; restoreFullscreen: boolean }>();
  const standby = standbyState !== undefined;
  const wake = useWakeLock();
  const weather = settings.weather;
  const transit = settings.transit;
  const forecastEnabled = weather.enabled && weather.lat !== null && weather.lon !== null;
  const weatherScheduled = weather.scheduled && activeAt(weather.period, now);
  const weatherFromAlarm = +now < weatherUntil;
  useEffect(() => { setWeatherOverride(undefined); }, [weatherScheduled, weatherUntil, weatherFromAlarm]);

  const alarm = useAlarms(settings.alarms, alarmScope, (event, id, started) => {
    if (event === 'ring') setAlarmBrightness(alarmBrightnessUntil(settings.dimmer, new Date(started)));
    if (transitKey && event === 'ring' && transitProfileForAlarm(transit, id)) {
      const trigger = { id, time: Date.now() };
      setTransitTrigger(trigger);
      try { sessionStorage.setItem(transitKey, JSON.stringify(trigger)); } catch { /* The current tab can still show transit. */ }
    }
    const { weather } = settings;
    if (weather.enabled && (!weather.alarmId || weather.alarmId === id) &&
        (weather.onAlarm === event || weather.onAlarm === 'both')) {
      setWeatherUntil(Date.now() + weather.minutes * 60_000);
    }
  });
  const sound = useAlarmSound(alarm.ring?.alarm.tone);
  const hasAlarm = settings.alarms.enabled && settings.alarms.items.some(item => item.enabled);
  const nextAlarm = upcomingAlarm(settings.alarms, now);
  const timeLabel = (value: number) => new Date(value).toLocaleTimeString([], {
    hour: 'numeric', minute: '2-digit', hour12: settings.format === '12',
  });
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    const trackFullscreen = () => setFullscreen(!!fullscreenElement());
    document.addEventListener('fullscreenchange', trackFullscreen);
    document.addEventListener('webkitfullscreenchange', trackFullscreen);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('fullscreenchange', trackFullscreen);
      document.removeEventListener('webkitfullscreenchange', trackFullscreen);
    };
  }, []);

  async function start() {
    wake.request();
    const element = stage.current;
    if (!element) return;
    setRunning(true);
    try {
      if (fullscreenElement() ||
          window.matchMedia('(display-mode: standalone)').matches) return;
      setMessage('');
      if (element.requestFullscreen) await element.requestFullscreen();
      else if (element.webkitRequestFullscreen) element.webkitRequestFullscreen();
      else if (element.webkitRequestFullScreen) element.webkitRequestFullScreen();
      else setMessage('For a fullscreen display on this device, add this page to your Home Screen.');
    } catch { setMessage('Fullscreen is unavailable. Try your browser’s fullscreen or Home Screen option.'); }
  }

  const showWeather = !standby && forecastEnabled && (weatherOverride ?? (weatherScheduled || weatherFromAlarm));
  const transitProfile = item && !standby && transitTrigger ? transitProfileForAlarm(transit, transitTrigger.id) : undefined;
  const showTransit = transitProfile && transitTrigger && +now < transitTrigger.time + transitProfile.duration * 60_000;
  const showWidget = !!item && !standby && !alarm.ring && !showTransit && transitWidgetActive(transit.widget, now);
  const overlay = <WeatherDisplay settings={weather} now={now} visible={showWeather} shadow={settings.clock.shadow}
    onClose={() => setWeatherOverride(false)} />;

  const scheduledDim = settings.dimmer.enabled && activeAt(settings.dimmer.period, now);
  useEffect(() => { setDimmerOverride(undefined); }, [scheduledDim]);
  const alarmBright = +now < brightUntil;
  const fullIntensity = alarmBright ? 1 : dimmerOverride === undefined
    ? clockOpacity(settings, now) : dimmerOverride ? settings.dimmer.level / 100 : 1;
  const enterStandby = () => {
    const time = Date.now();
    setNow(new Date(time));
    setStandby({ started: time, restoreFullscreen: !!fullscreenElement() });
  };
  const restoreStandbyFullscreen = () => {
    if (standbyState?.restoreFullscreen && !fullscreenElement()) void start();
  };
  const leaveStandby = () => {
    restoreStandbyFullscreen();
    setStandby(undefined);
  };
  const gestures = useDisplayGestures(target => {
    if (target === 'standby') setStandby(undefined);
    else if (target === 'clock') enterStandby();
    else if (target === 'date' && forecastEnabled) setWeatherOverride(true);
    else if (target === 'forecast') setWeatherOverride(false);
  }, target => {
    if (target === 'date') window.location.reload();
    else if (target === 'clock' || target === 'standby') {
      if (alarmBright) setAlarmBrightness(0);
      setDimmerOverride(current => alarmBright || !(current ?? scheduledDim));
    }
    else setPhotoToggle(current => current + 1);
  }, target => {
    // Fullscreen needs the pointer-up activation, before waiting for a possible third tap.
    if (target === 'standby') restoreStandbyFullscreen();
  });

  const clockStatus = alarm.snoozedUntil ? <>
    <span>Snoozed until {timeLabel(alarm.snoozedUntil)}</span>
    <button type="button" onClick={alarm.cancelSnooze} aria-label="Cancel snooze">×</button>
  </> : nextAlarm !== undefined ? <span>Alarm at {timeLabel(nextAlarm)}</span> : undefined;

  return (
    <main className="display" ref={stage}
      onPointerDown={event => { if (hasAlarm && event.pointerType === 'mouse') sound.activate(); }}
      onPointerDownCapture={gestures.onPointerDownCapture}
      onPointerUpCapture={event => { wake.request(); if (hasAlarm) sound.activate(); gestures.onPointerUpCapture(event); }}
      onPointerCancel={gestures.onPointerCancel}
      onKeyDown={() => { if (hasAlarm) sound.activate(); }}>
      <video ref={wake.video} className="wake-video" muted loop playsInline preload="none" aria-hidden="true">
        <source src="/media/keep-awake.webm" type="video/webm" />
        <source src="/media/keep-awake.mp4" type="video/mp4" />
      </video>
      <audio ref={sound.audio} preload="none" />
      <ClockView settings={settings} photos={item?.photos} overlay={overlay} weatherVisible={showWeather} clockStatus={clockStatus}
        dateStatus={showTransit ? <TransitDisplay format={settings.format} key={transitProfile.id} settings={transitProfile} now={+now} /> : undefined}
        widgetStatus={showWidget ? <TransitDisplay format={settings.format} variant="widget" settings={transit.widget} now={+now} /> : undefined}
        onWeather={forecastEnabled ? () => setWeatherOverride(true) : undefined} photoToggle={photoToggle}
        hidden={standby} onStandby={enterStandby} />
      {standbyState && <StandbyClock started={standbyState.started} now={now} format={settings.format} leave={leaveStandby} />}
      <FlightDisplay settings={settings.flights} now={now} paused={standby} />
      {!standby && !fullscreen && (!running || !window.matchMedia('(display-mode: standalone)').matches) &&
        <div className="display-tools">
          <button type="button" onClick={() => { if (hasAlarm) sound.activate(); void start(); }}>Fullscreen</button>
        </div>}
      {!standby && !alarm.ring && wake.status === 'unavailable' && <p className="wake-warning" role="status">Tap to try keep awake</p>}
      {!standby && notice && <p className="display-notice" role="status">{notice}</p>}
      {!standby && !notice && message && <p className="display-notice" role="status">{message}
        <button type="button" onClick={() => setMessage('')} aria-label="Hide fullscreen instructions">×</button>
      </p>}
      {alarm.ring && <AlarmOverlay key={alarm.ring.key} alarm={alarm.ring.alarm} count={alarm.count}
        sound={sound} stop={() => alarm.resolve(false)} snooze={() => alarm.resolve(true)} />}
      <div className="display-dimmer" aria-hidden="true" style={{ opacity: 1 - fullIntensity }} />
    </main>
  );
}
