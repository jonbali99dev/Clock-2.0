import { coordinate } from './bedside.ts';
import { bounded, periodFrom } from './features.ts';
import type { Period } from './features.ts';

export type FlightDetails = { code: boolean; aircraft: boolean; altitude: boolean; distance: boolean; route: boolean };
export type FlightSettings = {
  enabled: boolean; period: Period; lat: number | null; lon: number | null; radius: number; seconds: number; size: number; details: FlightDetails;
};
export type Aircraft = { id: string; callsign: string; type: string; model?: string; registration: string; altitude: number; distance: number; seconds: number };
type Position = { lat: number; lon: number };
export type FlightDirection = 'departure' | 'arrival';
export type FlightRoute = {
  origin: string; destination: string; direction?: FlightDirection; airline?: string; airlineCode?: string; flightCode?: string; source?: 'adsbdb';
};

const airlines: Partial<Record<string, [name: string, code: string]>> = {
  QFA: ['Qantas', 'QF'], VOZ: ['Virgin Australia', 'VA'], JST: ['Jetstar', 'JQ'], RXA: ['Rex', 'ZL'],
  UAE: ['Emirates', 'EK'], SIA: ['Singapore Airlines', 'SQ'], ANZ: ['Air New Zealand', 'NZ'],
  QTR: ['Qatar Airways', 'QR'], CPA: ['Cathay Pacific', 'CX'], ETD: ['Etihad', 'EY'],
  THA: ['Thai Airways', 'TG'], ANA: ['ANA', 'NH'], JAL: ['Japan Airlines', 'JL'],
  UAL: ['United Airlines', 'UA'], DAL: ['Delta Air Lines', 'DL'], CSN: ['China Southern', 'CZ'],
  CES: ['China Eastern', 'MU'], CCA: ['Air China', 'CA'], TGW: ['Scoot', 'TR'], QLK: ['QantasLink', 'QF'],
};

const aircraftModels: Partial<Record<string, string>> = {
  B738: 'Boeing 737-800', B38M: 'Boeing 737 MAX 8', B789: 'Boeing 787-9', B788: 'Boeing 787-8',
  B77W: 'Boeing 777-300ER', B744: 'Boeing 747-400', A388: 'Airbus A380', A320: 'Airbus A320',
  A20N: 'Airbus A320neo', A321: 'Airbus A321', A21N: 'Airbus A321neo', A333: 'Airbus A330-300',
  A359: 'Airbus A350-900', DH8D: 'Dash 8 Q400', SF34: 'Saab 340', E190: 'Embraer E190',
};

export function flightAirline(callsign: string, route?: FlightRoute | null): string {
  return route?.airline || airlines[callsign.slice(0, 3).toUpperCase()]?.[0] || 'Aircraft overhead';
}

export function flightAirlineCode(callsign: string, route?: FlightRoute | null): string | undefined {
  if (route?.airlineCode && /^[A-Z0-9]{2}$/.test(route.airlineCode)) return route.airlineCode;
  return airlines[callsign.slice(0, 3).toUpperCase()]?.[1];
}

export function flightAircraftModel(type: string, description?: string): string {
  return aircraftModels[type.toUpperCase()] || description || type;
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
    radius: bounded(row.radius, 1, 10, 3), seconds: bounded(row.seconds, 30, 300, 90), size: bounded(row.size, 60, 150, 100),
    details: {
      code: details?.code !== false, aircraft: details?.aircraft !== false, altitude: details?.altitude !== false,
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
      model: typeof row.desc === 'string' ? row.desc.trim().slice(0, 80) : undefined,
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
    callsign_icao?: unknown; callsign_iata?: unknown; airline?: { name?: unknown; iata?: unknown }; origin?: RouteAirport; destination?: RouteAirport;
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
  const iata = route.airline?.iata;
  const flightCode = route.callsign_iata;
  return { origin: origin.name, destination: destination.name, direction, airline,
    ...(typeof iata === 'string' && /^[A-Z0-9]{2}$/.test(iata) && { airlineCode: iata }),
    ...(typeof flightCode === 'string' && /^[A-Z0-9]{3,10}$/.test(flightCode) && { flightCode }),
    source: 'adsbdb' };
}
