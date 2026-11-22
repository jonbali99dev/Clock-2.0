import assert from 'node:assert/strict';
import test from 'node:test';
import { alarmOccurrence, alarmsFrom, localDate, weatherFrom } from './bedside.ts';
import { activeAt } from './features.ts';

test('matches a weekly alarm or an exact local date only in its configured minute', () => {
  const monday = new Date(2026, 10, 23, 7, 5, 30);
  const alarm = { id: 'alarm-1', enabled: true, time: '07:05', mode: 'weekly', days: [1], dates: [] };
  assert.equal(localDate(monday), '2026-11-23');
  assert.equal(alarmOccurrence(alarm, monday), 'alarm-1:2026-11-23:07:05');
  assert.equal(alarmOccurrence({ ...alarm, mode: 'dates', dates: ['2026-11-24'] }, monday), null);
  assert.equal(alarmOccurrence({ ...alarm, mode: 'dates', dates: ['2026-11-23'] }, monday), 'alarm-1:2026-11-23:07:05');
  assert.equal(alarmOccurrence(alarm, new Date(2026, 10, 23, 7, 6)), null);
});
test('overnight schedules use the weekday on which the period starts', () => {
  const period = { start: '22:00', end: '06:00', days: [1] };
  assert.ok(activeAt(period, new Date(2026, 10, 24, 2)));
  assert.ok(!activeAt(period, new Date(2026, 10, 23, 2)));
});
test('normalizes snooze values, rejects malformed dates and discards duplicate alarms', () => {
  const alarm = { id: 'alarm-1', enabled: true, dates: ['2026-02-30', '2026-11-23'], mode: 'dates', snooze: 900 };
  const settings = alarmsFrom({ enabled: true, items: [alarm, alarm] });
  assert.equal(settings.items.length, 1);
  assert.deepEqual(settings.items[0].dates, ['2026-11-23']);
  assert.equal(settings.items[0].snooze, 60);
  assert.equal(weatherFrom({ lat: 100, lon: 20 }).lat, null);
});
