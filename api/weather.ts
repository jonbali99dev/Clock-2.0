import type { ServerResponse } from 'node:http';
import { HttpError, json, sendError } from '../server/account.ts';
import type { Request } from '../server/account.ts';
import { coordinate } from '../src/bedside.ts';

async function provider(url: URL) {
  const response = await fetch(url, { signal: AbortSignal.timeout(9000) });
  if (!response.ok) throw new HttpError(502, 'Weather provider is temporarily unavailable.');
  return response.json();
}

export default async function weatherHandler(req: Request, res: ServerResponse) {
  try {
    if (req.method !== 'GET') throw new HttpError(405, 'Method not allowed.');
    const query = new URL(req.url ?? '/', 'http://internal').searchParams;
    const search = query.get('q')?.trim();
    let result;
    if (search) {
      if (search.length < 2 || search.length > 80 || !/[\p{L}\p{N}]/u.test(search)) throw new HttpError(400, 'Enter a city name.');
      const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
      url.search = new URLSearchParams({ name: search, language: 'en', count: '6' }).toString();
      const data = await provider(url);
      const rows: Array<Record<string, unknown>> = Array.isArray(data.results) ? data.results : [];
      result = rows.flatMap(place => {
        const lat = coordinate(place.latitude, 90);
        const lon = coordinate(place.longitude, 180);
        return lat === null || lon === null || typeof place.name !== 'string' ? [] : [{
          name: [place.name, place.admin1, place.country].filter((part, i, all) => typeof part === 'string' && part && all.indexOf(part) === i).join(', '),
          lat, lon,
        }];
      });
    } else {
      const lat = coordinate(Number(query.get('lat') ?? NaN), 90);
      const lon = coordinate(Number(query.get('lon') ?? NaN), 180);
      if (lat === null || lon === null) throw new HttpError(400, 'Choose a valid forecast location.');
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.search = new URLSearchParams({
        latitude: String(lat), longitude: String(lon), timezone: 'auto', forecast_days: '2',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min,uv_index_max',
      }).toString();
      const { daily } = await provider(url);
      result = (daily?.time ?? []).flatMap((date: string, i: number) => {
        const low = daily.temperature_2m_min?.[i], high = daily.temperature_2m_max?.[i], code = daily.weather_code?.[i], uv = daily.uv_index_max?.[i];
        return [low, high, code].every(Number.isFinite) ? [{ date, low, high, code, uv: Number.isFinite(uv) ? uv : null }] : [];
      });
      if (!result.length) throw new HttpError(502, 'No forecast is available for this location.');
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', `public, max-age=300, s-maxage=${search ? 86400 : 900}, stale-while-revalidate=60`);
    res.end(JSON.stringify(result));
  } catch (error) {
    if (error instanceof HttpError) return sendError(res, error);
    return json(res, 502, { error: 'Weather provider is temporarily unavailable.' });
  }
}
