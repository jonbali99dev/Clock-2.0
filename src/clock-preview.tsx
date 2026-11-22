import { useEffect, useState } from 'react';
import { ClockView } from './clock-view';
import { TransitDisplay } from './transit-display';
import { WeatherDisplay } from './weather-display';
import type { Settings } from './clock';
import type { Photo } from './remote';

export function ClockPreview({ settings, photos, withoutPhotos, weather, transit }: {
  settings: Settings; photos: Photo[]; withoutPhotos: boolean; weather: boolean; transit: boolean;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!weather && !transit) return;
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [weather, transit]);

  return <div className={`preview-frame${weather ? ' preview-weather' : ''}${transit ? ' preview-transit' : ''}`}>
    <ClockView settings={settings} photos={photos} previewWithoutPhotos={withoutPhotos}
      previewForceClock={transit} weatherVisible={weather}
      overlay={weather ? <WeatherDisplay settings={settings.weather} now={now} visible shadow={settings.clock.shadow} /> : undefined}
      dateStatus={transit ? <TransitDisplay settings={settings.transit} now={+now}
        key={JSON.stringify([settings.transit.stop?.id, settings.transit.stop?.platform, settings.transit.routes])} /> : undefined} />
  </div>;
}
