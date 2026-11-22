import assert from 'node:assert/strict';
import test from 'node:test';
import { parseSettings } from './clock.ts';
import { departureChange, nextTransitDepartures, routeCodes, transitProfileForAlarm, transitWidgetActive } from './transit.ts';
import { readDepartures, sydneyTime } from '../server/transit.ts';

const time = Date.parse('2026-11-22T06:00:00Z');
const service = (route, minutes, destination = 'City') => ({
  route, mode: 'Bus', destination, scheduled: time + minutes * 60_000, estimated: null,
});

test('sorts upcoming departures and respects the destination filter', () => {
  const departures = [service('333', 12, 'Bondi'), service('333', 2), service('333', 3),
    service('333', 15), service('380', 8)];
  const rows = nextTransitDepartures(departures, ['333', '380'], '', time);
  assert.deepEqual(rows.map(row => row.scheduled), [time + 120_000, time + 180_000]);
  assert.equal(nextTransitDepartures(departures, ['333'], 'bondi', time)[0].destination, 'Bondi');
});

test('flags early and late estimates only beyond three minutes', () => {
  const departure = service('333', 6);
  assert.equal(departureChange(departure), null);
  assert.deepEqual(departureChange({ ...departure, estimated: departure.scheduled - 181_000 }), { minutes: 4, early: true, severe: true });
  assert.deepEqual(departureChange({ ...departure, estimated: departure.scheduled + 180_000 }), { minutes: 3, early: false, severe: false });
});

test('saved clocks default to transit off and preserve normalized transit settings', () => {
  assert.equal(parseSettings('{}').transit.enabled, false);
  const configured = parseSettings(JSON.stringify({ transit: { enabled: true, stop: { id: '10101331', name: 'Airport', platform: false },
    routes: 't1, 333, T1', walk: 7, duration: 45 } })).transit;
  assert.equal(configured.profiles[0].routes, 'T1, 333');
  assert.equal(configured.profiles[0].walk, 7);
  assert.deepEqual(configured.profiles[0].alarmIds, []);
});

test('normalizes TfNSW departure events and Sydney search time', () => {
  const stop = { departureTimePlanned: '2026-11-22T06:09:00Z', departureTimeEstimated: '2026-11-22T06:07:00Z',
    transportation: { number: 'T1 North Shore & Western Line', disassembledName: 'T1', product: { class: 1, name: 'Sydney Trains' }, destination: { name: 'City' } } };
  assert.deepEqual(readDepartures([stop, { ...stop, isCancelled: true }, stop, {}]), [{
    route: 'T1', mode: 'Train', destination: 'City', scheduled: time + 540_000, estimated: time + 420_000,
  }]);
  assert.deepEqual(sydneyTime(new Date('2026-11-21T13:30:00Z')), { itdDate: '20261122', itdTime: '0030' });
});

test('reads short route codes when TfNSW supplies a long or empty number field', () => {
  const event = (number, disassembledName, product) => ({
    departureTimePlanned: '2026-11-22T06:09:00Z',
    transportation: { number, disassembledName, product },
  });
  assert.deepEqual(readDepartures([
    event('', '333', {class: 5}),
    event('T8 Airport & South Line', undefined, {class: 1}),
    event('BMT Blue Mountains Line', 'BMT', {class: 1}),
  ]).map(service => service.route), ['333', 'T8', 'BMT']);
});

test('selects the configured setup for the ringing alarm, with an all-alarm fallback', () => {
  const stop = { id: '10101331', name: 'Airport', platform: false };
  const transit = parseSettings(JSON.stringify({transit:{enabled:true, profiles:[
    {id:'fallback',stop,routes:'380'},
    {id:'weekday',stop,routes:'Bus 333 / b1',alarmId:'early'},
    {id:'weekend',stop,routes:'Train t8',alarmId:'late'},
    {id:'unfinished',stop,routes:'',alarmId:'other'},
  ]}})).transit;
  assert.equal(transitProfileForAlarm(transit, 'early').routes, '333, B1');
  assert.equal(transitProfileForAlarm(transit, 'late').routes, 'T8');
  assert.equal(transitProfileForAlarm(transit, 'other').id, 'fallback');
  assert.equal(transitProfileForAlarm({...transit, enabled:false}, 'early'), undefined);
});


test('a transit setup can attach to several alarms and keeps the old single alarm link', () => {
  const stop = {id:'10101331',name:'Airport',platform:false};
  const {transit} = parseSettings(JSON.stringify({transit:{enabled:true,profiles:[
    {id:'old',alarmId:'legacy',stop,routes:'T8'},
    {id:'shared',alarmIds:['work','gym','work'],stop,routes:'333'},
  ]}}));
  assert.deepEqual(transit.profiles.map(profile => profile.alarmIds), [['legacy'], ['work','gym']]);
  assert.equal(transitProfileForAlarm(transit,'work').id,'shared');
  assert.equal(transitProfileForAlarm(transit,'gym').id,'shared');
  assert.equal(transitProfileForAlarm(transit,'legacy').id,'old');
});

test('the standalone widget limits cards to two routes and follows the selected hours', () => {
  const {transit} = parseSettings(JSON.stringify({transit:{widget:{enabled:true,scheduled:true,
    stop:{id:'100',name:'Stop'},routes:'333, 304, 352',period:{start:'07:00',end:'09:00'}}}}));
  assert.equal(transit.widget.routes, '333, 304');
  assert.ok(transitWidgetActive(transit.widget,new Date(2026,10,22,8)));
  assert.ok(!transitWidgetActive(transit.widget,new Date(2026,10,22,10)));
  assert.equal(transit.widget.walk, null);
  assert.equal(parseSettings('{"transit":{"widget":{"walk":7}}}').transit.widget.walk, 7);
  const rows = nextTransitDepartures([service('333',8),service('333',1),service('333',4),service('333',11),
    service('304',2),service('352',3)], routeCodes(transit.widget.routes), '', time);
  assert.deepEqual(rows.map(row => row.route), ['333','304']);
  assert.equal(rows[0].scheduled,time+60_000);
});

test('the board shows the next two departures even on the same route and skips those inside prep time', () => {
  const departures = [service('333',3), service('333',17), service('333',10), service('380',19)];
  const rows = nextTransitDepartures(departures, ['380','333'], '', time, 5);
  assert.deepEqual(rows.map(row => [row.route,row.scheduled]), [['333',time+600_000],['333',time+1_020_000]]);
  assert.equal(parseSettings('{}').transit.widget.prep,0);
  assert.equal(parseSettings('{"transit":{"widget":{"prep":12}}}').transit.widget.prep,12);
});
