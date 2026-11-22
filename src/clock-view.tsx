import type { ReactNode } from 'react';
import { useEffect, useMemo, useState } from 'react';
import { clockParts } from './clock';
import type { Settings } from './clock';
import { activeAt } from './features';
import { orderedPhotos } from './remote';
import type { Photo } from './remote';

const noPhotos: Photo[] = [];

export function ClockView({ settings, photos = noPhotos, overlay, weatherVisible = false, clockStatus }: { settings: Settings; photos?: Photo[]; overlay?: ReactNode; weatherVisible?: boolean; clockStatus?: ReactNode }) {
  const [slide, setSlide] = useState(0);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 250);
    return () => window.clearInterval(timer);
  }, []);
  const [hour, minute, second, period] = clockParts(now, settings.format);
  const date = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const offset = Math.floor(now.getTime() / 60_000) % 5 - 2;

  const showPhotos = settings.photos.enabled && activeAt(settings.photos.period, now) && photos.length > 0;
  const showClock = settings.clock.enabled && activeAt(settings.clock.period, now);
  const ordered = useMemo(() => orderedPhotos(photos, settings.photos.order), [photos, settings.photos.order]);
  const current = ordered[slide % (ordered.length || 1)];
  useEffect(() => {
    if (!showPhotos || photos.length < 2 || settings.photos.interval === 0) return;
    const timer = window.setTimeout(() => setSlide(slide + 1), settings.photos.interval * 1000);
    return () => window.clearTimeout(timer);
  }, [showPhotos, photos.length, settings.photos.interval, slide]);

  return (
    <div className={`clock${settings.photos.forceMotion ? ' force-motion' : ''}`} style={{ color: settings.foreground, background: settings.background }}>
      {settings.photos.enabled && ordered.length > 0 && (
        <div className="photo-stage" hidden={!showPhotos}>
          {ordered.map(photo => {
            const visible = showPhotos && photo.id === current?.id;
            return <img key={photo.id} className={`photo-stage-image${visible ? ' photo-effect-' + settings.photos.effect : ''}`}
              hidden={!visible} src={photo.url} alt={photo.caption} style={{ objectFit: settings.photos.fit }} />;
          })}
          <div className="photo-dim" style={{ opacity: settings.photos.dim / 100 }} />
        </div>
      )}
      <div className={`clock-layout${weatherVisible ? ' with-weather weather-' + settings.weather.side : ''}`}>
        <div className="clock-area">
      {showClock && <div className="clock-scale positioned-clock" style={{ fontSize: settings.clock.size + '%',
        left: settings.clock.x + '%', top: settings.clock.y + '%',
        transform: `translate(-${settings.clock.x}%, -${settings.clock.y}%)` }}>
      <div className={`clock-face shadow-${settings.clock.shadow}`} style={settings.theme === 'oled' ? { transform: `translate(${offset * 3}px, ${offset * 2}px)` } : undefined}>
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
        {clockStatus && <div className="clock-status">{clockStatus}</div>}
      </div></div>}
        </div>
        {overlay}
      </div>
    </div>
  );
}
