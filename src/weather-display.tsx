import { useClockGesture } from './standby';
import { useEffect, useState } from 'react';
import { clothingAdvice, localDate, weatherLabel } from './bedside';
import type { Forecast, Weather } from './bedside';
import { remote } from './remote';

type WeatherResult = { key: string; forecast?: Forecast; error?: string };

export function WeatherDisplay({ settings, now, visible, shadow, onClose }: {
  settings: Weather; now: Date; visible: boolean; shadow: string; onClose?: () => void;
}) {
  const [result, setResult] = useState<WeatherResult>();
  const closeGesture = useClockGesture(onClose);
  const day = localDate(now);
  const key = `${settings.lat}:${settings.lon}:${day}`;
  useEffect(() => {
    if (!visible || settings.lat === null || settings.lon === null || result?.key === key) return;
    let current = true;
    remote<Forecast[]>(`/api/weather?lat=${settings.lat}&lon=${settings.lon}`).then(items => {
      if (current) setResult({ key, forecast: items.find(item => item.date === day) ?? items[0] });
    }).catch(() => { if (current) setResult({ key, error: 'Forecast unavailable. Refresh to try again.' }); });
    return () => { current = false; };
  }, [visible, key, day, settings.lat, settings.lon, result?.key]);

  if (!visible || settings.lat === null || settings.lon === null) return null;
  const forecast = result?.key === key ? result.forecast : undefined;
  const degrees = (value: number) => Math.round(settings.units === 'f' ? value * 9 / 5 + 32 : value) + '°' + settings.units.toUpperCase();
  const uv = forecast?.uv;
  const hour = (time: number) => String(time).padStart(2, '0') + ':00';
  const rain = forecast?.rain;
  const uvLevel = uv == null ? '' : uv < 3 ? 'Low' : uv < 6 ? 'Moderate' : uv < 8 ? 'High' : uv < 11 ? 'Very high' : 'Extreme';
  return (
    <aside aria-label="Daily weather forecast" {...closeGesture} className={`weather-display weather-${settings.side} shadow-${shadow}${onClose ? ' display-gesture' : ''}`}>
      <div className="weather-title"><strong role={onClose ? 'button' : undefined} tabIndex={onClose ? 0 : undefined}
        onKeyDown={closeGesture.onKeyDown} aria-description={onClose ? 'Double tap the forecast or press Enter to return to the date.' : undefined}>
        Weather forecast
      </strong></div>
      {forecast ? <>
        <div className="weather-values">
          <div><span>High</span><strong>{degrees(forecast.high)}</strong></div>
          <div><span>Low</span><strong>{degrees(forecast.low)}</strong></div>
          <div><span>UV index</span><strong>{uv == null ? '—' : uv.toFixed(1)}</strong>{uvLevel && <small>{uvLevel}</small>}</div>
        </div>
        <div className="weather-conditions">
          <strong>{weatherLabel(forecast.code)}</strong>
          <div className="weather-rain">
            <span>Rain chance <strong>{rain ? rain.peak + '%' : '—'}</strong></span>
            <span>{rain?.windows.length ? rain.windows.map(window => hour(window.start) + '–' + hour(window.end)).join(' · ')
              : rain ? 'No rain expected' : 'Timing unavailable'}</span>
          </div>
        </div>
        {settings.clothing && <div className="weather-advice"><span>What to wear</span>{clothingAdvice(forecast)}</div>}
      </> : <p role="status">{result?.key === key ? result.error : 'Loading forecast…'}</p>}
      <small className="weather-source">Forecast by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></small>
    </aside>
  );
}
