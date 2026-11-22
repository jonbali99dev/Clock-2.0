import { bounded } from './features.ts';

export type TransitStop = { id: string; name: string; platform: boolean };
export type TransitSettings = {
  enabled: boolean;
  stop: TransitStop | null;
  routes: string;
  destination: string;
  alarmId: string;
  walk: number;
  duration: number;
};

export type Departure = {
  route: string;
  mode: 'Bus' | 'Train';
  destination: string;
  scheduled: number;
  estimated: number | null;
};

export function routeCodes(value: string) {
  return [...new Set(value.toUpperCase().split(/[\s,]+/).filter(code => /^[A-Z0-9-]{1,12}$/.test(code)))].slice(0, 4);
}

export function validStopId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9:_-]{1,40}$/.test(value);
}

export function transitFrom(value: unknown): TransitSettings {
  const row = value as Partial<TransitSettings> | null | undefined;
  const stop = row?.stop;
  return {
    enabled: row?.enabled === true,
    stop: validStopId(stop?.id) && typeof stop.name === 'string'
      ? { id: stop.id, name: stop.name.trim().slice(0, 160), platform: stop.platform === true } : null,
    routes: typeof row?.routes === 'string' ? routeCodes(row.routes.slice(0, 80)).join(', ') : '',
    destination: typeof row?.destination === 'string' ? row.destination.trim().slice(0, 80) : '',
    alarmId: typeof row?.alarmId === 'string' ? row.alarmId.slice(0, 80) : '',
    walk: bounded(row?.walk, 0, 60, 8),
    duration: bounded(row?.duration, 5, 120, 45),
  };
}

export const departureTime = (service: Departure) => service.estimated ?? service.scheduled;

export function departureChange(service: Departure) {
  if (service.estimated === null || service.estimated === service.scheduled) return null;
  const delta = service.estimated - service.scheduled;
  return { minutes: Math.ceil(Math.abs(delta) / 60_000), early: delta < 0, severe: Math.abs(delta) > 180_000 };
}

export function transitOptions(departures: Departure[], routes: string[], destination: string, walk: number, now: number) {
  const direction = destination.toLowerCase();
  const eligible = departures.filter(service =>
    routes.includes(service.route) && departureTime(service) >= now && service.destination.toLowerCase().includes(direction)
  ).sort((a, b) => departureTime(a) - departureTime(b));
  return routes.flatMap(route => {
    const next = eligible.find(service => service.route === route);
    if (!next) return [];
    const backup = eligible.find(service =>
      service.route === route && service.mode === next.mode && service.destination === next.destination &&
      departureTime(service) > departureTime(next) && departureTime(service) >= now + walk * 60_000
    );
    return [{ next, backup }];
  }).sort((a, b) => departureTime(a.next) - departureTime(b.next));
}
