import { useEffect, useMemo, useState } from 'react';
import { clockParts } from './clock';
import type { Settings } from './clock';
import { activeAt } from './features';
import { orderedPhotos } from './remote';
import type { Photo } from './remote';

const noPhotos: Photo[] = [];

export function ClockView({ settings, photos = noPhotos }: { settings: Settings; photos?: Photo[] }) {
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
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
    if (!showPhotos || photos.length < 2 || paused || settings.photos.interval === 0) return;
    const timer = window.setTimeout(() => setSlide(slide + 1), settings.photos.interval * 1000);
    return () => window.clearTimeout(timer);
  }, [showPhotos, photos.length, paused, settings.photos.interval, slide]);

  return (
    <div className="clock" style={{ color: settings.foreground, background: settings.background }}>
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
      {showClock && <div className="clock-scale" style={{ fontSize: settings.clock.size + '%' }}>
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
      </div></div>}
      {showPhotos && photos.length > 1 && (
        <div className="carousel-controls" aria-label="Photo controls">
          <button type="button" aria-label="Previous photo" onClick={() => setSlide(current => (current % photos.length - 1 + photos.length) % photos.length)}>‹</button>
          {settings.photos.interval > 0 && <button type="button" onClick={() => setPaused(value => !value)}>{paused ? 'Play' : 'Pause'}</button>}
          <button type="button" aria-label="Next photo" onClick={() => setSlide(current => current + 1)}>›</button>
        </div>
      )}
    </div>
  );
}
