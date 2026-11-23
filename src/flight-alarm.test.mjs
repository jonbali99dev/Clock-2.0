import assert from 'node:assert/strict';
import test from 'node:test';
import { approaches, estimatedRoute, flightSettings } from './flights.ts';
import { alarmsFrom, upcomingAlarm } from './bedside.ts';

test('the next enabled alarm appears within eight hours, including across midnight', () => {
  const settings = alarmsFrom({ enabled: true, items: [
    { id: 'off', enabled: false, time: '23:00', days: [0] },
    { id: 'next', enabled: true, time: '07:00', mode: 'dates', dates: ['2026-11-23'], tone: 'bell' },
    { id: 'later', enabled: true, time: '08:00', days: [1], tone: 'bad' },
  ] });
  assert.equal(upcomingAlarm(settings, new Date(2026, 10, 22, 22, 59)), undefined);
  assert.equal(upcomingAlarm(settings, new Date(2026, 10, 22, 23, 0)), +new Date(2026, 10, 23, 7));
  assert.equal(settings.items[1].tone, 'bell');
  assert.equal(settings.items[2].tone, 'classic');
});

test('Overhead filters out stale, distant and grounded reports', () => {
  const now = 100_000;
  const flight = { hex: 'abc', flight: 'QFA12', t: 'B738', lat: -.017, lon: .002, track: 0, gs: 220, alt_baro: 5000, seen_pos: 2 };
  const result = approaches([flight, { ...flight, hex: 'stale', seen_pos: 30 }, { ...flight, hex: 'ground', alt_baro: 'ground' },
    { ...flight, hex: 'far', lon: .1 }], { lat: 0, lon: 0 }, now, now, 3);
  assert.equal(result.length, 1);
  assert.equal(result[0].callsign, 'QFA12');
  assert.ok(result[0].seconds < 30 && result[0].seconds > 0);
  assert.equal(approaches([flight], { lat: 0, lon: 0 }, now - 26_000, now, 3).length, 0);
  assert.equal(estimatedRoute({ plausible: false, _airports: [{ city: 'A' }, { city: 'B' }] }), null);
});

test('saved flight alerts preserve existing fields and honour explicit visibility settings', () => {
  assert.deepEqual(flightSettings({}).details, {
    status: true, aircraft: true, altitude: true, distance: true, route: true,
  });
  assert.deepEqual(flightSettings({ details: { altitude: false, route: false, distance: null } }).details, {
    status: true, aircraft: true, altitude: false, distance: true, route: false,
  });
});
