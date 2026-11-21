import assert from 'node:assert/strict';
import test from 'node:test';
import { clockParts, parseSettings } from './clock.ts';

test('formats midnight and afternoon in the selected format', () => {
  assert.deepEqual(clockParts(new Date(2026, 10, 21, 0, 5, 9), '12'), ['12', '05', '09', 'AM']);
  assert.deepEqual(clockParts(new Date(2026, 10, 21, 16, 5, 9), '24'), ['16', '05', '09', '']);
});

test('accepts saved settings and safely defaults malformed values', () => {
  const settings = parseSettings('{"format":"24","layout":"bad","foreground":"#abcdef","seconds":true}');
  assert.equal(settings.format, '24');
  assert.equal(settings.layout, 'classic');
  assert.equal(settings.foreground, '#abcdef');
  assert.equal(settings.seconds, true);
  assert.equal(parseSettings('{').format, '12');
  assert.equal(parseSettings('null').theme, 'ember');
});
