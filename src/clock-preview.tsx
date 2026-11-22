import { useEffect, useState } from 'react';
import { ClockView } from './clock-view';
import { TransitDisplay } from './transit-display';
import { WeatherDisplay } from './weather-display';
import type { Settings } from './clock';
import type { Photo } from './remote';
import type { TransitProfile } from './transit';

export function ClockPreview({ settings, photos, withoutPhotos, weather, transit }: {
  settings: Settings; photos: Photo[]; withoutPhotos: boolean; weather: boolean; transit?: TransitProfile;
}) {
  const [now, setNow] = useState(() => new Date());
  const showTransit = !!transit;
  useEffect(() => {
    if (!weather && !showTransit) return;
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, [weather, showTransit]);

  return <div className={`preview-frame${weather ? ' preview-weather' : ''}${transit ? ' preview-transit' : ''}`}>
    <ClockView settings={settings} photos={photos} previewWithoutPhotos={withoutPhotos}
      previewForceClock={showTransit} weatherVisible={weather}
      overlay={weather ? <WeatherDisplay settings={settings.weather} now={now} visible shadow={settings.clock.shadow} /> : undefined}
      dateStatus={transit ? <TransitDisplay settings={transit} now={+now}
        key={JSON.stringify([transit.id, transit.stop?.id, transit.stop?.platform, transit.routes])} /> : undefined} />
  </div>;
}
