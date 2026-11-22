import assert from 'node:assert/strict';
import test from 'node:test';
import { alarmBrightnessUntil, clockAppearance, clockOpacity, parseSettings } from './clock.ts';

test('existing clocks keep their layout and brightness without separate settings', () => {
  const settings = parseSettings('{"layout":"stack","clock":{"x":38,"size":113}}');
  assert.deepEqual(clockAppearance(settings, false), { layout: 'stack', size: 113, x: 38, y: 50 });
  assert.equal(clockOpacity(settings, new Date(2026, 10, 22, 23)), 1);
});

test('alternate layout applies only when photos are absent', () => {
  const settings = parseSettings('{"layout":"stack","clock":{"photosOff":{"enabled":true,"layout":"minimal","x":90,"size":220}}}');
  assert.deepEqual(clockAppearance(settings, false), { layout: 'minimal', size: 180, x: 90, y: 50 });
  assert.equal(clockAppearance(settings, true).layout, 'stack');
});

test('night dimming respects overnight hours and scheduled days', () => {
  const settings = parseSettings('{"dimmer":{"enabled":true,"level":24,"period":{"start":"22:00","end":"07:00","days":[0]}}}');
  assert.equal(clockOpacity(settings, new Date(2026, 10, 22, 21)), 1);
  assert.equal(clockOpacity(settings, new Date(2026, 10, 22, 23)), .24);
  assert.equal(clockOpacity(settings, new Date(2026, 10, 23, 6)), .24);
  assert.equal(clockOpacity(settings, new Date(2026, 10, 23, 7)), 1);
  assert.equal(clockOpacity(settings, new Date(2026, 10, 23, 23)), 1);
});

test('alarm brightness lasts at most 30 minutes and stops at the dimmer cutoff', () => {
  const dimmer = parseSettings('{"dimmer":{"enabled":true,"level":25,"period":{"start":"22:00","end":"07:00","days":[0]}}}').dimmer;
  assert.equal(alarmBrightnessUntil(dimmer, new Date(2026,10,23,6,50)), +new Date(2026,10,23,7));
  assert.equal(alarmBrightnessUntil(dimmer, new Date(2026,10,23,6,10)), +new Date(2026,10,23,6,40));
  assert.equal(alarmBrightnessUntil(dimmer, new Date(2026,10,23,7)), +new Date(2026,10,23,7,30));
});

test('widget appearance defaults to white and validates older and customized settings', () => {
  assert.deepEqual(parseSettings('{}').widgetAppearance, {
    background: '#201c26', text: '#ffffff', opacity: 93, blur: 12, fontSize: 100,
  });
  assert.deepEqual(parseSettings(JSON.stringify({ widgetAppearance: {
    background: '#123456', text: '#abc', opacity: 0, blur: 99, fontSize: 71,
  } })).widgetAppearance, {
    background: '#123456', text: '#ffffff', opacity: 0, blur: 24, fontSize: 75,
  });
});
