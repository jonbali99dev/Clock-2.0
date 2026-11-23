import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ClockView } from './clock-view';
import { TransitDisplay } from './transit-display';
import { WeatherDisplay } from './weather-display';
import { transitWidgetActive } from './transit';
import type { Settings } from './clock';
import type { Photo } from './remote';
import type { TransitProfile, TransitWidgetSettings } from './transit';

export type PreviewOrientation = 'landscape' | 'portrait';

export function ClockPreview({ settings, photos, withoutPhotos, weather, transit, widget, forceWidget, orientation, alarmPreview, flightPreview }: {
  settings: Settings; photos: Photo[]; withoutPhotos: boolean; weather: boolean; transit?: TransitProfile;
  widget?: TransitWidgetSettings; forceWidget: boolean; orientation: PreviewOrientation; alarmPreview?: ReactNode; flightPreview?: ReactNode;
}) {
  const [now, setNow] = useState(() => new Date());
  const [scale, setScale] = useState(1);
  const frame = useRef<HTMLDivElement>(null);
  const portrait = orientation === 'portrait';
  const width = portrait ? 360 : 640;
  const height = portrait ? 640 : 360;
  const showTransit = !!transit;
  const trackWidget = !!widget && (widget.enabled || forceWidget);
  const showWidget = !showTransit && !!widget && (forceWidget || transitWidgetActive(widget, now));

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    function size() {
      if (element) setScale(Math.min(element.clientWidth / width, element.clientHeight / height));
    }
    size();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(size);
      observer.observe(element);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', size);
    return () => window.removeEventListener('resize', size);
  }, [width, height]);

  useEffect(() => {
    if (!weather && !showTransit && !trackWidget) return;
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [weather, showTransit, trackWidget]);

  return <div ref={frame} className={`preview-frame preview-${orientation}`}>
    <div className="preview-stage" style={{ width, height, transform: `scale(${scale})` }}>
      <ClockView settings={settings} photos={photos} previewWithoutPhotos={withoutPhotos}
        previewUndimmed={!!alarmPreview} previewForceClock={showTransit || (showWidget && forceWidget)} weatherVisible={weather}
        overlay={weather ? <WeatherDisplay settings={settings.weather} now={now} visible shadow={settings.clock.shadow} /> : undefined}
        dateStatus={transit ? <TransitDisplay format={settings.format} settings={transit} now={+now}
          key={JSON.stringify([transit.id, transit.stop?.id, transit.stop?.platform, transit.routes])} /> : undefined}
        widgetStatus={showWidget && widget ? <TransitDisplay format={settings.format} variant="widget" settings={widget} now={+now}
          key={JSON.stringify([widget.stop?.id, widget.stop?.platform, widget.routes])} /> : undefined} />
      {flightPreview}
      {alarmPreview}
    </div>
  </div>;
}
