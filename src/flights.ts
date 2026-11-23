import { coordinate } from './bedside.ts';
import { bounded, periodFrom } from './features.ts';
import type { Period } from './features.ts';

export type FlightDetails = { status: boolean; aircraft: boolean; altitude: boolean; distance: boolean; route: boolean };
export type FlightSettings = {
  enabled: boolean; period: Period; lat: number | null; lon: number | null; radius: number; seconds: number; details: FlightDetails;
};
export type Aircraft = { id: string; callsign: string; type: string; registration: string; altitude: number; distance: number; seconds: number };
type Position = { lat: number; lon: number };

export function flightSettings(value: unknown): FlightSettings {
  const row = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const details = row.details as Partial<FlightDetails> | undefined;
  return { enabled: row.enabled === true, period: periodFrom(row.period as Period | undefined),
    lat: coordinate(row.lat, 85), lon: coordinate(row.lon, 180),
    radius: bounded(row.radius, 1, 10, 3), seconds: bounded(row.seconds, 30, 300, 90),
    details: {
      status: details?.status !== false, aircraft: details?.aircraft !== false, altitude: details?.altitude !== false,
      distance: details?.distance !== false, route: details?.route !== false,
    },
  };
}

// Same local ground-track model and freshness check used by Overhead.
export function approaches(items: unknown[], site: Position, observed: number, now: number, radius: number): Aircraft[] {
  if (!Number.isFinite(observed) || Math.abs(now - observed) > 25_000) return [];
  const clean = (value: unknown) => typeof value === 'string' ? value.trim().slice(0, 18) : '';
  const eastScale = 111.195 * Math.cos(site.lat * Math.PI / 180);
  const found: Aircraft[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const { lat, lon, track, gs, seen_pos: seen, alt_baro: alt } = row;
    if (typeof lat !== 'number' || typeof lon !== 'number' || typeof track !== 'number' ||
        typeof gs !== 'number' || typeof seen !== 'number' || typeof alt !== 'number' ||
        ![lat, lon, track, gs, seen, alt].every(Number.isFinite) || gs < 50 || alt < 150 || seen < 0) continue;
    const age = seen + Math.max(0, (now - observed) / 1000);
    if (age > 20) continue;
    const speed = gs * 1.852 / 3600;
    const radians = track * Math.PI / 180;
    const vx = speed * Math.sin(radians), vy = speed * Math.cos(radians);
    const x = ((lon - site.lon + 540) % 360 - 180) * eastScale + vx * age;
    const y = (lat - site.lat) * 111.195 + vy * age;
    const seconds = -(x * vx + y * vy) / (speed * speed);
    const distance = Math.hypot(x + vx * seconds, y + vy * seconds);
    const id = clean(row.hex);
    if (!id || distance > radius || seconds < -12 || seconds > 32) continue;
    found.push({ id, callsign: clean(row.flight), type: clean(row.t), registration: clean(row.r),
      altitude: Math.round(alt * .3048), seconds, distance });
  }
  return found.sort((a, b) => Math.abs(a.seconds) - Math.abs(b.seconds));
}

export function estimatedRoute(raw: unknown): string | null {
  const candidate = Array.isArray(raw) ? raw[0] : raw;
  if (candidate?.plausible !== true || !Array.isArray(candidate._airports) || candidate._airports.length !== 2) return null;
  const names = candidate._airports.map((airport: { location?: unknown; city?: unknown; iata?: unknown }) =>
    airport?.location || airport?.city || airport?.iata);
  return names.every((name: unknown) => typeof name === 'string' && name.trim() && name.length <= 80) ? names.join(' → ') : null;
}
