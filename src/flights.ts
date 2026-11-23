import { coordinate } from './bedside.ts';
import { bounded, periodFrom } from './features.ts';
import type { Period } from './features.ts';

export type FlightDetails = { status: boolean; aircraft: boolean; altitude: boolean; distance: boolean; route: boolean };
export type FlightSettings = {
  enabled: boolean; period: Period; lat: number | null; lon: number | null; radius: number; seconds: number; details: FlightDetails;
};
export type Aircraft = { id: string; callsign: string; type: string; registration: string; altitude: number; distance: number; seconds: number };
type Position = { lat: number; lon: number };
export type FlightDirection = 'departure' | 'arrival';
export type FlightRoute = {
  origin: string; destination: string; direction?: FlightDirection; airline?: string; source?: 'adsbdb';
};

const airlineNames: Partial<Record<string, string>> = {
  QFA: 'Qantas', VOZ: 'Virgin Australia', JST: 'Jetstar', RXA: 'Rex', UAE: 'Emirates',
  SIA: 'Singapore Airlines', ANZ: 'Air New Zealand', QTR: 'Qatar Airways', CPA: 'Cathay Pacific',
  ETD: 'Etihad', THA: 'Thai Airways', ANA: 'ANA', JAL: 'Japan Airlines', UAL: 'United Airlines',
  DAL: 'Delta Air Lines', CSN: 'China Southern', CES: 'China Eastern', CCA: 'Air China',
  TGW: 'Scoot', QLK: 'QantasLink',
};

export function flightAirline(callsign: string, route?: FlightRoute | null): string {
  return route?.airline || airlineNames[callsign.slice(0, 3).toUpperCase()] || 'Aircraft overhead';
}

export function flightHeadline(identifier: string, route?: FlightRoute | null): string {
  if (!route) return identifier;
  if (route.direction === 'departure') return `To ${route.destination}`;
  if (route.direction === 'arrival') return `From ${route.origin}`;
  return `${route.origin} → ${route.destination}`;
}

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

type RouteAirport = {
  location?: unknown; city?: unknown; municipality?: unknown; name?: unknown;
  iata?: unknown; icao?: unknown; iata_code?: unknown; icao_code?: unknown;
  lat?: unknown; lon?: unknown; lng?: unknown; latitude?: unknown; longitude?: unknown;
};

function routeAirport(data?: RouteAirport | null) {
  const name = [data?.location, data?.city, data?.municipality, data?.iata, data?.iata_code,
    data?.name, data?.icao, data?.icao_code].find(value => typeof value === 'string' && value.trim() && value.length <= 80);
  if (typeof name !== 'string') return null;
  return { name: name.trim(), lat: coordinate(data?.lat ?? data?.latitude, 90),
    lon: coordinate(data?.lon ?? data?.lng ?? data?.longitude, 180) };
}

function nearAirport(airport: NonNullable<ReturnType<typeof routeAirport>>, site: Position): boolean | undefined {
  if (airport.lat === null || airport.lon === null) return;
  const north = (airport.lat - site.lat) * 111.195;
  const east = ((airport.lon - site.lon + 540) % 360 - 180) * 111.195 * Math.cos(site.lat * Math.PI / 180);
  return Math.hypot(north, east) <= 35;
}

function routeDirection(nearOrigin?: boolean, nearDestination?: boolean): FlightDirection | undefined {
  if (nearOrigin === true && nearDestination === false) return 'departure';
  if (nearOrigin === false && nearDestination === true) return 'arrival';
}

export function estimatedRoute(raw: unknown, site?: Position): FlightRoute | null {
  const candidate = (Array.isArray(raw) ? raw[0] : raw) as { plausible?: unknown; _airports?: RouteAirport[] } | null;
  if (candidate?.plausible !== true || !Array.isArray(candidate._airports) || candidate._airports.length !== 2) return null;
  const [origin, destination] = candidate._airports.map(routeAirport);
  if (!origin || !destination) return null;
  const direction = site && routeDirection(nearAirport(origin, site), nearAirport(destination, site));
  return { origin: origin.name, destination: destination.name, direction };
}

export function standingFlightRoute(raw: unknown, callsign: string, site: Position): FlightRoute | null {
  const data = raw as { response?: { flightroute?: {
    callsign_icao?: unknown; airline?: { name?: unknown }; origin?: RouteAirport; destination?: RouteAirport;
  } } } | null;
  const route = data?.response?.flightroute;
  if (route?.callsign_icao !== callsign) return null;
  const origin = routeAirport(route.origin);
  const destination = routeAirport(route.destination);
  if (!origin || !destination) return null;
  const nearOrigin = nearAirport(origin, site);
  const nearDestination = nearAirport(destination, site);
  if (!nearOrigin && !nearDestination) return null;
  const direction = routeDirection(nearOrigin, nearDestination);
  const name = route.airline?.name;
  const airline = typeof name === 'string' && name.length <= 80 ? name.trim() : undefined;
  return { origin: origin.name, destination: destination.name, direction, airline, source: 'adsbdb' };
}
