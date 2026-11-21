import assert from 'node:assert/strict';
import test from 'node:test';
import { newSession, readSession, sessionHash, sessionCookie } from './session.ts';

test('only an opaque, valid controller cookie identifies a session', () => {
  const token = newSession();
  assert.equal(readSession(`unrelated=1; room_clock_session=${token}`), token);
  assert.equal(readSession('room_clock_session=injected'), undefined);
  assert.equal(readSession(`other=${token}`), undefined);
  assert.notEqual(sessionHash(token), token);
  assert.notEqual(sessionHash(token), sessionHash(newSession()));
  assert.match(sessionCookie(token, true), /HttpOnly; SameSite=Lax; Secure/);
});
