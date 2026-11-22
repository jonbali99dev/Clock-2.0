import assert from 'node:assert/strict';
import test from 'node:test';
import { activeAt, isSlug, slugFor } from './features.ts';
import { parseSettings } from './clock.ts';

test('creates a consistent readable slug', () => {
  assert.equal(slugFor('  Café Room!  '), 'cafe-room');
  assert.equal(slugFor('CAFÉ room'), 'cafe-room');
  assert.ok(isSlug('cafe-room'));
  assert.ok(!isSlug('../a'));
});

test('active periods are all-day by default and can cross midnight', () => {
  const at = hours => new Date(2026, 10, 22, hours);
  const night = { start: '22:00', end: '06:00' };
  assert.ok(activeAt(night, at(22)));
  assert.ok(activeAt(night, at(2)));
  assert.ok(!activeAt(night, at(6)));
  assert.ok(!activeAt(night, at(12)));
  const settings = parseSettings(null);
  assert.ok(activeAt(settings.clock.period, at(12)));
  assert.equal(settings.photos.enabled, false);
});

test('bounds settings and supplies defaults for older saved clocks', () => {
  const settings = parseSettings('{"clock":{"size":900,"period":{"start":"25:00"}},"photos":{"interval":-4,"effect":"bad","enabled":true}}');
  assert.equal(settings.clock.size, 150);
  assert.equal(settings.clock.period.start, '00:00');
  assert.equal(settings.photos.interval, 0);
  assert.equal(settings.photos.effect, 'fade');
});
