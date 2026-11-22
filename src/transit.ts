import { activeAt, bounded, periodFrom } from './features.ts';
import type { Period } from './features.ts';

export type TransitStop = { id: string; name: string; platform: boolean };
export type TransitSource = { stop: TransitStop | null; routes: string; destination: string };
export type TransitProfile = TransitSource & {
  id: string;
  name: string;
  alarmIds: string[];
  walk: number;
  prep: number;
  duration: number;
};
export type TransitWidgetSettings = TransitSource & { enabled: boolean; scheduled: boolean; period: Period; walk: number | null; prep: number };
export type TransitSettings = { enabled: boolean; profiles: TransitProfile[]; widget: TransitWidgetSettings };
export type TransitLine = { route: string; mode: Departure['mode']; destinations: string[] };
export const maxTransitProfiles = 8;
export const maxTransitRoutes = 4;
export const maxWidgetRoutes = 2;

export type Departure = {
  route: string;
  mode: 'Bus' | 'Train';
  destination: string;
  scheduled: number;
  estimated: number | null;
};

export function routeCodes(value: string, limit = maxTransitRoutes) {
  return [...new Set(value.toUpperCase().split(/[\s,;/]+/)
    .filter(code => /^[A-Z0-9-]{1,12}$/.test(code) && !['BUS', 'TRAIN', 'METRO'].includes(code)))].slice(0, limit);
}

export function validStopId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9:_-]{1,40}$/.test(value);
}

function transitSourceFrom(row: Partial<TransitSource> | null | undefined, limit = maxTransitRoutes): TransitSource {
  const stop = row?.stop;
  return {
    stop: validStopId(stop?.id) && typeof stop.name === 'string'
      ? { id: stop.id, name: stop.name.trim().slice(0, 160), platform: stop.platform === true } : null,
    routes: typeof row?.routes === 'string' ? routeCodes(row.routes.slice(0, 80), limit).join(', ') : '',
    destination: typeof row?.destination === 'string' ? row.destination.trim().slice(0, 80) : '',
  };
}

export function transitProfileFrom(value: unknown, id: string): TransitProfile {
  const row = value as (Partial<TransitProfile> & { alarmId?: string }) | null | undefined;
  const alarmIds = Array.isArray(row?.alarmIds) ? row.alarmIds : [row?.alarmId];
  return {
    ...transitSourceFrom(row),
    id,
    name: typeof row?.name === 'string' ? row.name.trim().slice(0, 60) : '',
    alarmIds: [...new Set(alarmIds.filter((id): id is string => typeof id === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(id)))].slice(0, 20),
    walk: bounded(row?.walk, 0, 60, 8),
    prep: bounded(row?.prep, 0, 120, 0),
    duration: bounded(row?.duration, 5, 120, 45),
  };
}

export function transitFrom(value: unknown): TransitSettings {
  const row = value as Partial<TransitSettings> | null | undefined;
  const profiles = new Map<string, TransitProfile>();
  if (Array.isArray(row?.profiles)) {
    for (const profile of row.profiles.slice(0, maxTransitProfiles)) {
      if (typeof profile?.id === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(profile.id) && !profiles.has(profile.id)) {
        profiles.set(profile.id, transitProfileFrom(profile, profile.id));
      }
    }
  } else if (row && typeof row === 'object' && ('stop' in row || 'routes' in row)) {
    profiles.set('first', transitProfileFrom(row, 'first'));
  }
  const widget = row?.widget;
  return { enabled: row?.enabled === true, profiles: [...profiles.values()], widget: {
    ...transitSourceFrom(widget, maxWidgetRoutes), enabled: widget?.enabled === true, scheduled: widget?.scheduled === true,
    period: periodFrom(widget?.period), prep: bounded(widget?.prep, 0, 120, 0),
    walk: typeof widget?.walk === 'number' && Number.isFinite(widget.walk) ? bounded(widget.walk, 0, 60, 0) : null,
  } };
}

export function transitConfigured(profile: TransitSource) {
  return !!profile.stop && routeCodes(profile.routes).length > 0;
}

export function transitProfileForAlarm(settings: TransitSettings, alarmId: string) {
  if (!settings.enabled) return;
  const configured = settings.profiles.filter(transitConfigured);
  return configured.find(profile => profile.alarmIds.includes(alarmId)) ?? configured.find(profile => !profile.alarmIds.length);
}

export function transitWidgetActive(widget: TransitWidgetSettings, now: Date) {
  return widget.enabled && transitConfigured(widget) && (!widget.scheduled || activeAt(widget.period, now));
}

export function transitStopParams(stop: TransitStop) {
  return { stop: stop.id, platform: stop.platform ? '1' : '0' };
}

export const departureTime = (service: Departure) => service.estimated ?? service.scheduled;

export function departureChange(service: Departure) {
  if (service.estimated === null || service.estimated === service.scheduled) return null;
  const delta = service.estimated - service.scheduled;
  return { minutes: Math.ceil(Math.abs(delta) / 60_000), early: delta < 0, severe: Math.abs(delta) > 180_000 };
}

export function nextTransitDepartures(departures: Departure[], routes: string[], destination: string, now: number, prep = 0) {
  const direction = destination.trim().toLowerCase();
  const ready = now + prep * 60_000;
  return departures.filter(service =>
    routes.includes(service.route) && departureTime(service) >= ready && service.destination.toLowerCase().includes(direction)
  ).sort((a, b) => departureTime(a) - departureTime(b)).slice(0, 2);
}
