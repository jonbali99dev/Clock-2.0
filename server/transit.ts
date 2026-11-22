import type { Departure } from '../src/transit.ts';
import { routeCodes } from '../src/transit.ts';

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
    const rawRoute = String(transport.number ?? transport.disassembledName ?? '').trim().toUpperCase();
    const route = routeCodes(rawRoute)[0];
    const planned = Date.parse(event.departureTimePlanned ?? '');
    const scheduled = Number.isFinite(planned) ? planned : Date.parse(event.departureTimeBaseTimetable ?? '');
    const estimate = Date.parse(event.departureTimeEstimated ?? '');
    if (!mode || !route || rawRoute !== route || !Number.isFinite(scheduled)) return [];
    const destination = String(transport.destination?.name ?? '').trim().slice(0, 160);
    const key = JSON.stringify([mode, route, destination, scheduled]);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ mode, route, destination, scheduled, estimated: Number.isFinite(estimate) ? estimate : null }];
  });
}
