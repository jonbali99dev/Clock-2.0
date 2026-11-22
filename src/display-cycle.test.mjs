import assert from 'node:assert/strict';
import test from 'node:test';
import { standbyCorner, carouselVisible } from './display-cycle.ts';
import { rainForecast } from './rain.ts';

test('the standby clock moves clockwise every thirty minutes from activation', () => {
  const start = 120_000;
  assert.equal(standbyCorner(start, start + 1_799_999), 'top-left');
  assert.equal(standbyCorner(start, start + 1_800_000), 'top-right');
  assert.equal(standbyCorner(start, start + 3_600_000), 'bottom-right');
  assert.equal(standbyCorner(start, start + 5_400_000), 'bottom-left');
  assert.equal(standbyCorner(start, start + 7_200_000), 'top-left');
});

test('rain holds separate local windows and includes midnight as an end time', () => {
  const time = Array.from({ length: 24 }, (_, hour) => '2026-11-22T' + String(hour).padStart(2, '0') + ':00');
  const values = time.map((_, hour) => ({ 7: 35, 8: 60, 9: 25, 23: 70 })[hour] ?? 0);
  assert.deepEqual(rainForecast('2026-11-22', { time, precipitation_probability: values }), {
    peak: 70, windows: [{ start: 7, end: 9 }, { start: 23, end: 24 }],
  });
  assert.deepEqual(rainForecast('2026-11-22', { time, precipitation_probability: [12] }), { peak: 12, windows: [{ start: 0, end: 1 }] });
  assert.equal(rainForecast('2026-11-22', { time: [], precipitation_probability: [] }), null);
});


test('a manual carousel reveal can override inactive hours and clears at the schedule boundary', () => {
  const shown = {scheduled:false, cycle:0, visible:true};
  assert.equal(carouselVisible(false, 0, undefined), false);
  assert.equal(carouselVisible(false, 2, shown), true);
  assert.equal(carouselVisible(true, 2, shown), true);
  assert.equal(carouselVisible(true, 2, {scheduled:true,cycle:2,visible:false}), false);
  assert.equal(carouselVisible(true, 3, {scheduled:true,cycle:2,visible:false}), true);
});
