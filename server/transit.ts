import type { Departure, TransitLine } from '../src/transit.ts';


const sydneyClock = new Intl.DateTimeFormat('en-AU', {
  timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function sydneyTime(now: Date) {
  const { year, month, day, hour, minute } = Object.fromEntries(sydneyClock.formatToParts(now).map(part => [part.type, part.value]));
  return { itdDate: year + month + day, itdTime: hour + minute };
}

type StopEvent = {
  isCancelled?: boolean;
  departureTimePlanned?: string;
  departureTimeBaseTimetable?: string;
  departureTimeEstimated?: string;
  transportation?: {
    number?: string;
    disassembledName?: string;
    shortName?: string;
    product?: { class?: number; name?: string };
    destination?: { name?: string };
  };
};

export function readDepartures(events: StopEvent[]): Departure[] {
  const seen = new Set<string>();
  return events.flatMap(event => {
    const transport = event?.transportation;
    if (!transport || event.isCancelled) return [];
    const product = transport.product?.name ?? '';
    const mode = /train|metro/i.test(product) || transport.product?.class === 1 ? 'Train'
      : /bus|coach/i.test(product) || transport.product?.class === 5 ? 'Bus' : null;
    const names = [transport.number, transport.shortName, transport.disassembledName]
      .map(value => String(value ?? '').trim());
    const bareCode = names.find(value => /^[A-Z0-9-]{1,12}$/i.test(value));
    const leadingCode = names.map(value => value.match(/^([A-Z0-9-]{1,12})\s/)?.[1])
      .find(value => value && (/\d/.test(value) || /^[A-Z]{2,4}$/.test(value)));
    const route = (bareCode ?? leadingCode)?.toUpperCase();
    const planned = Date.parse(event.departureTimePlanned ?? '');
    const scheduled = Number.isFinite(planned) ? planned : Date.parse(event.departureTimeBaseTimetable ?? '');
    const estimate = Date.parse(event.departureTimeEstimated ?? '');
    if (!mode || !route || !Number.isFinite(scheduled)) return [];
    const destination = String(transport.destination?.name ?? '').trim().slice(0, 160);
    const key = JSON.stringify([mode, route, destination, scheduled]);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ mode, route, destination, scheduled, estimated: Number.isFinite(estimate) ? estimate : null }];
  });
}


export function readTransitLines(departures: Departure[]): TransitLine[] {
  const lines = new Map<string, TransitLine>();
  for (const service of departures) {
    const key = service.mode + ':' + service.route;
    const line = lines.get(key) ?? { route: service.route, mode: service.mode, destinations: [] };
    if (service.destination && !line.destinations.includes(service.destination)) line.destinations.push(service.destination);
    lines.set(key, line);
  }
  return [...lines.values()].sort((a, b) =>
    a.mode.localeCompare(b.mode) || a.route.localeCompare(b.route, 'en-AU', { numeric: true })
  );
}
