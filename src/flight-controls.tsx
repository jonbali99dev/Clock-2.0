import { useState } from 'react';
import type { FlightSettings } from './flights';
import type { Weather } from './bedside';

export function FlightControls({ settings, weather, change }: {
  settings: FlightSettings; weather: Weather; change: (patch: Partial<FlightSettings>) => void;
}) {
  const [notice, setNotice] = useState('');
  const identify = () => {
    if (!navigator.geolocation) { setNotice('Location is unavailable. Enter coordinates manually.'); return; }
    setNotice('Finding this device…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { change({ lat: Math.round(coords.latitude * 1000) / 1000, lon: Math.round(coords.longitude * 1000) / 1000 }); setNotice('Location set.'); },
      () => setNotice('Location was unavailable. Enter coordinates manually.'),
      { timeout: 8000 },
    );
  };
  return <>
    <div className="photo-options">
      <label className="name-field">Latitude<input type="number" min="-85" max="85" step="any" required value={settings.lat ?? ''}
        onChange={e => change({ lat: e.target.value === '' ? null : e.target.valueAsNumber })} /></label>
      <label className="name-field">Longitude<input type="number" min="-180" max="180" step="any" required value={settings.lon ?? ''}
        onChange={e => change({ lon: e.target.value === '' ? null : e.target.valueAsNumber })} /></label>
    </div>
    <div className="flight-location-actions">
      <button type="button" className="secondary-button" onClick={identify}>Use this device’s location</button>
      {weather.lat !== null && weather.lon !== null && <button type="button" className="secondary-button"
        onClick={() => change({ lat: weather.lat, lon: weather.lon })}>Use forecast city centre</button>}
    </div>
    {notice && <small role="status">{notice}</small>}
    <div className="photo-options">
      <label className="name-field">Pass radius (km)<input type="number" min="1" max="10" required value={settings.radius}
        onChange={e => change({ radius: Number(e.target.value) })} /></label>
      <label className="name-field">Keep alert after pass (seconds)<input type="number" min="30" max="300" required value={settings.seconds}
        onChange={e => change({ seconds: Number(e.target.value) })} /></label>
    </div>
    <small>Live ADS-B coverage determines which flights appear. Checks run while the display is visible.</small>
  </>;
}
