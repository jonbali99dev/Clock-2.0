import type { ServerResponse } from 'node:http';
import { HttpError, sendError } from '../server/account.ts';
import type { Request } from '../server/account.ts';
import { coordinate } from '../src/bedside.ts';
import { approaches, estimatedRoute } from '../src/flights.ts';

export default async function flightsHandler(req: Request, res: ServerResponse) {
  try {
    if (req.method !== 'GET') throw new HttpError(405, 'Method not allowed.');
    const q = new URL(req.url ?? '/', 'http://internal').searchParams;
    const lat = coordinate(Number(q.get('lat') ?? NaN), 85);
    const lon = coordinate(Number(q.get('lon') ?? NaN), 180);
    if (lat === null || lon === null) throw new HttpError(400, 'Choose valid flight-monitor coordinates.');
    const callsign = q.get('route');
    let result;
    if (callsign !== null) {
      if (!/^[A-Z0-9]{3,10}$/.test(callsign)) throw new HttpError(400, 'Invalid callsign.');
      const response = await fetch(`https://api.adsb.lol/api/0/route/${callsign}/${lat}/${lon}`, { signal: AbortSignal.timeout(3000) });
      result = { route: response.ok ? estimatedRoute(await response.json()) : null };
    } else {
      const radius = Number(q.get('radius') ?? 3);
      if (!Number.isInteger(radius) || radius < 1 || radius > 10) throw new HttpError(400, 'Invalid radius.');
      const response = await fetch(`https://api.adsb.lol/v2/point/${lat}/${lon}/12`, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('Feed unavailable');
      const data = await response.json();
      const timestamp = Number(data.now);
      const observed = timestamp > 1e12 ? timestamp : timestamp * 1000;
      const now = Date.now();
      if (!Array.isArray(data.ac) || !Number.isFinite(observed) || Math.abs(now - observed) > 25_000) throw new Error('Stale feed');
      result = approaches(data.ac, { lat, lon }, observed, now, radius);
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', `public, s-maxage=${callsign ? 90 : 7}, max-age=0`);
    res.end(JSON.stringify(result));
  } catch (error) {
    return sendError(res, error instanceof HttpError ? error : new HttpError(503, 'Flight feed temporarily unavailable.'));
  }
}
