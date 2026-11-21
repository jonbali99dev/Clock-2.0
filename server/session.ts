import { createHash, randomBytes } from 'node:crypto';

const cookieName = 'room_clock_session';

export function newSession() {
  return randomBytes(32).toString('base64url');
}

export function readSession(header = '') {
  const value = header.split(';').map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  return value && /^[A-Za-z0-9_-]{43}$/.test(value) ? value : undefined;
}

export function sessionHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export function sessionCookie(token: string, secure: boolean) {
  return `${cookieName}=${token}; Path=/api/instances; Max-Age=31536000; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}
