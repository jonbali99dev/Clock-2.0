import { carouselVisible } from './display-cycle';
import type { CarouselOverride } from './display-cycle';
import { keyboardAction } from './display-gestures';
import type { CSSProperties, ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { clockAppearance, clockOpacity, clockParts } from './clock';
import type { Settings } from './clock';
import { activeAt } from './features';
import { orderedPhotos } from './remote';
import type { Photo } from './remote';

const noPhotos: Photo[] = [];

export function ClockView({
  settings, photos = noPhotos, overlay, weatherVisible = false, clockStatus, dateStatus, widgetStatus, hidden = false,
  onStandby, onWeather, photoToggle = 0, previewWithoutPhotos = false, previewForceClock = false, previewUndimmed = false,
}: {
  settings: Settings; photos?: Photo[]; overlay?: ReactNode; weatherVisible?: boolean;
  clockStatus?: ReactNode; dateStatus?: ReactNode; widgetStatus?: ReactNode; hidden?: boolean; onStandby?: () => void; onWeather?: () => void;
  photoToggle?: number; previewWithoutPhotos?: boolean; previewForceClock?: boolean; previewUndimmed?: boolean;
}) {
  const [slide, setSlide] = useState(0);
  const [photoOverride, setPhotoOverride] = useState<CarouselOverride>();
  const handledToggle = useRef(photoToggle);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 250);
    return () => window.clearInterval(timer);
  }, []);
  const [hour, minute, second, period] = clockParts(now, settings.format);
  const date = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const offset = Math.floor(now.getTime() / 60_000) % 5 - 2;

  const photosAvailable = settings.photos.enabled && photos.length > 0;
  const photosScheduled = activeAt(settings.photos.period, now);
  const cycle = settings.photos.interval > 0 ? Math.floor(slide / (photos.length || 1)) : 0;
  const photosVisible = carouselVisible(photosScheduled, cycle, photoOverride);
  const showPhotos = photosAvailable && photosVisible && !previewWithoutPhotos;
  const rotatePhotos = photosAvailable && (photosScheduled || photosVisible);
  const showClock = previewForceClock || (settings.clock.enabled && activeAt(settings.clock.period, now));
  const appearance = clockAppearance(settings, showPhotos);
  const ordered = useMemo(() => orderedPhotos(photos, settings.photos.order), [photos, settings.photos.order]);
  const current = ordered[slide % (ordered.length || 1)];
  useEffect(() => {
    if (!rotatePhotos || photos.length < 2 || settings.photos.interval === 0) return;
    const timer = window.setTimeout(() => setSlide(slide + 1), settings.photos.interval * 1000);
    return () => window.clearTimeout(timer);
  }, [rotatePhotos, photos.length, settings.photos.interval, slide]);

  useEffect(() => { setPhotoOverride(undefined); }, [photosAvailable, photosScheduled]);
  useEffect(() => {
    if (handledToggle.current === photoToggle) return;
    handledToggle.current = photoToggle;
    if (photosAvailable) setPhotoOverride(current => {
      const visible = !carouselVisible(photosScheduled, cycle, current);
      return visible === photosScheduled ? undefined : { visible, scheduled: photosScheduled, cycle };
    });
  }, [photoToggle, photosAvailable, photosScheduled, cycle]);

  const widget = settings.widgetAppearance;
  const widgetAlpha = Math.round(widget.opacity * 255 / 100).toString(16).padStart(2, '0');
  const displayStyle = {
    color: settings.foreground,
    background: settings.background,
    '--widget-surface': widget.background + widgetAlpha,
    '--widget-text': widget.text,
    '--widget-blur': `${widget.blur}px`,
    '--widget-font-scale': widget.fontSize / 100,
  } as CSSProperties;

  return (
    <div hidden={hidden} className={`clock${settings.photos.forceMotion ? ' force-motion' : ''}`} style={displayStyle}>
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
          {(showClock || dateStatus || widgetStatus) && <div className="clock-scale positioned-clock" style={{
            fontSize: appearance.size + '%', left: appearance.x + '%', top: appearance.y + '%',
            transform: `translate(-${appearance.x}%, -${appearance.y}%)`,
          }}>
            <div className={`clock-face${onStandby ? ' standby-target' : ''} shadow-${settings.clock.shadow}`} style={{
              transform: settings.theme === 'oled' ? `translate(${offset * 3}px, ${offset * 2}px)` : undefined,
            }}>
              {showClock && <div className={`time time--${appearance.layout}`} data-tap={onStandby ? 'clock' : undefined} role={onStandby ? 'button' : 'img'} tabIndex={onStandby ? 0 : undefined}
                onKeyDown={onStandby && keyboardAction(onStandby)}
                aria-description={onStandby ? 'Double tap or press Enter for standby. Triple tap to toggle dimming.' : undefined}
                aria-label={`${hour}:${minute}${settings.seconds ? ':' + second : ''} ${period}`.trim()}>
                <span aria-hidden="true">{hour}</span>
                <span className="separator" aria-hidden="true">:</span>
                <span aria-hidden="true">{minute}</span>
                {(settings.seconds || period) && <span className="time-detail" aria-hidden="true">
                  {settings.seconds && <span>{second}</span>}
                  {period && <span>{period}</span>}
                </span>}
              </div>}
              {showClock && settings.date && <div className={`date${onStandby ? ' display-gesture' : ''}`}
                role={onWeather ? 'button' : undefined} tabIndex={onWeather ? 0 : undefined} data-tap={onStandby ? 'date' : undefined}
                title={onStandby ? 'Triple tap to refresh' : undefined}
                aria-description={onWeather ? 'Double tap or press Enter for weather. Triple tap to refresh.' : undefined}
                onKeyDown={onWeather && keyboardAction(onWeather)}>{date}</div>}
              {dateStatus}
              {showClock && clockStatus && <div className="clock-status">{clockStatus}</div>}
              {widgetStatus}
            </div>
          </div>}
        </div>
        {overlay}
      </div>
      {!onStandby && !previewUndimmed && <div className="display-dimmer" style={{ opacity: 1 - clockOpacity(settings, now) }} aria-hidden="true" />}
    </div>
  );
}
