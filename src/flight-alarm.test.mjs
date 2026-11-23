import assert from 'node:assert/strict';
import test from 'node:test';
import { approaches, estimatedRoute, flightSettings } from './flights.ts';
import * as flights from './flights.ts';
import flightsHandler from '../api/flights.ts';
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
    code: true, aircraft: true, altitude: true, distance: true, route: true,
  });
  assert.deepEqual(flightSettings({ details: { status: false, altitude: false, route: false, distance: null } }).details, {
    code: true, aircraft: true, altitude: false, distance: true, route: false,
  });
});

test('estimated routes identify the local endpoint and preserve route order when it is unclear', () => {
  const sydney = { location: 'Sydney', iata: 'SYD', lat: -33.9461, lon: 151.177 };
  const melbourne = { location: 'Melbourne', iata: 'MEL', lat: -37.6733, lon: 144.843 };
  const site = { lat: -33.91, lon: 151.16 };
  const estimate = (origin, destination, position) =>
    estimatedRoute([{ plausible: true, _airports: [origin, destination] }], position);
  assert.equal(estimate(sydney, melbourne, site)?.direction, 'departure');
  assert.equal(estimate(melbourne, sydney, site)?.direction, 'arrival');
  assert.equal(estimate(sydney, melbourne, { lat: -35, lon: 149 })?.direction, undefined);
  assert.equal(estimate(sydney, { location: 'Melbourne' }, site)?.direction, undefined);
  assert.equal(estimate(sydney, { ...sydney, location: 'Bankstown' }, site)?.direction, undefined);
});

test('standing routes require a matching callsign and a nearby airport', () => {
  const data = { response: { flightroute: {
    callsign_icao: 'QFA412', callsign_iata: 'QF412', airline: { name: 'Qantas', iata: 'QF' },
    origin: { iata_code: 'MEL', municipality: 'Melbourne', latitude: -37.6733, longitude: 144.843 },
    destination: { iata_code: 'SYD', municipality: 'Sydney', latitude: -33.9461, longitude: 151.177 },
  } } };
  const site = { lat: -33.91, lon: 151.16 };
  assert.deepEqual(flights.standingFlightRoute(data, 'QFA412', site), {
    origin: 'Melbourne', destination: 'Sydney', direction: 'arrival', airline: 'Qantas', airlineCode: 'QF', flightCode: 'QF412', source: 'adsbdb',
  });
  assert.equal(flights.standingFlightRoute(data, 'QFA413', site), null);
  assert.equal(flights.standingFlightRoute(data, 'QFA412', { lat: -35, lon: 149 }), null);
  const route = data.response.flightroute;
  route.origin = { iata_code: 'BWU', municipality: 'Bankstown', latitude: -33.9244, longitude: 150.988 };
  const nearby = flights.standingFlightRoute(data, 'QFA412', site);
  assert.ok(nearby);
  assert.equal(flights.flightHeadline('QFA412', nearby), 'Bankstown → Sydney');
});

test('flight headlines use the far endpoint or both cities and fall back to the flight identifier', () => {
  const route = { origin: 'Sydney', destination: 'Melbourne' };
  assert.equal(flights.flightHeadline('QFA412', { ...route, direction: 'departure' }), 'To Melbourne');
  assert.equal(flights.flightHeadline('QFA412', { ...route, direction: 'arrival' }), 'From Sydney');
  assert.equal(flights.flightHeadline('QFA412', route), 'Sydney → Melbourne');
  assert.equal(flights.flightHeadline('QFA412'), 'QFA412');
  assert.equal(flights.flightAirline('QFA412'), 'Qantas');
  assert.equal(flights.flightAirline('TGW410'), 'Scoot');
  assert.equal(flights.flightAirline('VH-ABC'), 'Aircraft overhead');
});

test('the route API keeps the text read by displays opened before a release', async context => {
  context.mock.method(globalThis, 'fetch', async () => Response.json({
    plausible: true, _airports: [{ city: 'Sydney', lat: -33.9461, lon: 151.177 },
      { city: 'Melbourne', lat: -37.6733, lon: 144.843 }],
  }));
  let reply;
  await flightsHandler({ method: 'GET', url: '/api/flights?lat=-33.91&lon=151.16&route=QFA412' }, {
    setHeader() {},
    end(body) { reply = JSON.parse(body); },
  });
  assert.equal(reply.route, 'Sydney → Melbourne');
  assert.equal(reply.routeDetails.direction, 'departure');
});

test('flight alert size defaults to 100% and stays within its controller range', () => {
  assert.equal(flightSettings({}).size, 100);
  assert.equal(flightSettings({ size: 115 }).size, 115);
  assert.equal(flightSettings({ size: 400 }).size, 150);
  assert.equal(flightSettings({ size: 1 }).size, 60);
  assert.equal(flightSettings({ details: { code: false } }).details.code, false);
});

test('airline logos use trusted IATA codes and aircraft models fall back to the reported type', () => {
  assert.equal(flights.flightAirlineCode('QFA412'), 'QF');
  assert.equal(flights.flightAirlineCode('TGW410'), 'TR');
  assert.equal(flights.flightAirlineCode('VH-ABC'), undefined);
  assert.equal(flights.flightAirlineCode('QFA412', { airlineCode: '../xx' }), 'QF');
  assert.equal(flights.flightAircraftModel('B738'), 'Boeing 737-800');
  assert.equal(flights.flightAircraftModel('C172', 'Cessna 172 Skyhawk'), 'Cessna 172 Skyhawk');
  assert.equal(flights.flightAircraftModel('C172'), 'C172');
});
