import type { ServerResponse } from 'node:http';
import { accountId, configuration, HttpError, json, sendError } from '../server/account.ts';
import type { Config, Request } from '../server/account.ts';
import { readDepartures, readTransitLines, sydneyTime } from '../server/transit.ts';
import { routeCodes, validStopId } from '../src/transit.ts';

export function transitHandler(config: Config, token?: string) {
  return async (req: Request, res: ServerResponse) => {
    try {
      if (req.method !== 'GET') throw new HttpError(405, 'Method not allowed.');
      await accountId(req, config);
      const apiKey = token?.trim();
      if (!apiKey) throw new HttpError(503, 'Transport for NSW is waiting for an API key.');
      const query = new URL(req.url ?? '/', 'http://internal').searchParams;
      const search = query.get('q')?.trim();
      async function provider(endpoint: 'stop_finder' | 'departure_mon', params: Record<string, string>) {
        const url = new URL(endpoint, 'https://api.transport.nsw.gov.au/v1/tp/');
        url.search = new URLSearchParams({ outputFormat: 'rapidJSON', coordOutputFormat: 'EPSG:4326', ...params }).toString();
        const response = await fetch(url, {
          headers: { Authorization: 'apikey ' + apiKey, Accept: 'application/json' },
          signal: AbortSignal.timeout(8000),
        }).catch(() => { throw new HttpError(502, 'Transport for NSW is temporarily unavailable.'); });
        if (response.status === 401 || response.status === 403) {
          throw new HttpError(503, 'Check that the Transport for NSW key has Trip Planner API access.');
        }
        if (!response.ok) throw new HttpError(502, 'Transport for NSW is temporarily unavailable.');
        return response.json();
      }

      if (search !== undefined) {
        if (search.length < 2 || search.length > 80) throw new HttpError(400, 'Enter a stop name or number.');
        const data = await provider('stop_finder', {
          type_sf: /^\d+$/.test(search) ? 'stop' : 'any', name_sf: search,
          odvSugMacro: '1', anyMaxSizeHitList: '12', TfNSWSF: 'true',
        });
        const locations: { id: unknown; name?: string; type?: string }[] = Array.isArray(data.locations) ? data.locations : [];
        return json(res, 200, locations.filter(stop => stop && validStopId(stop.id) && typeof stop.name === 'string' &&
          (stop.type === 'stop' || stop.type === 'platform')).slice(0, 10).map(stop => ({
          id: stop.id, name: stop.name?.slice(0, 160), platform: stop.type === 'platform',
        })));
      }

      const stop = query.get('stop');
      const listLines = query.get('lines') === '1';
      const routes = routeCodes((query.get('routes') ?? '').slice(0, 80));
      if (!validStopId(stop) || (!listLines && !routes.length)) throw new HttpError(400, 'Choose a stop and enter route codes.');
      const data = await provider('departure_mon', {
        mode: 'direct', type_dm: 'stop', name_dm: stop, depArrMacro: 'dep',
        ...sydneyTime(new Date()), TfNSWDM: 'true', limit: '60',
        ...(query.get('platform') === '1' ? { nameKey_dm: '$USEPOINT$' } : {}),
      });
      const events = Array.isArray(data.stopEvents) ? data.stopEvents : [];
      const departures = readDepartures(events);
      return json(res, 200, listLines ? readTransitLines(departures) : departures.filter(service => routes.includes(service.route)));
    } catch (error) { sendError(res, error); }
  };
}

export default function handler(req: Request, res: ServerResponse) {
  return transitHandler(configuration(), process.env.CLOCK_TFNSW_API_KEY)(req, res);
}
