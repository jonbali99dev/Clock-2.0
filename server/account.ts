import type { IncomingMessage, ServerResponse } from 'node:http';

export type Request = IncomingMessage & { body?: unknown };
export type Config = {
  authUrl?: string; databaseUrl?: string; appOrigin?: string;
  s3Endpoint?: string; s3Region?: string; s3Key?: string; s3Secret?: string;
};

export function configuration(): Config {
  return {
    authUrl: process.env.NEON_AUTH_URL,
    databaseUrl: process.env.DATABASE_URL,
    appOrigin: process.env.CLOCK_APP_ORIGIN,
    s3Endpoint: process.env.CLOCK_S3_ENDPOINT,
    s3Region: process.env.CLOCK_S3_REGION,
    s3Key: process.env.CLOCK_S3_KEY,
    s3Secret: process.env.CLOCK_S3_SECRET,
  };
}

export function json(res: ServerResponse, status: number, value: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.end(JSON.stringify(value));
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function body(req: Request, limit = 16_384): Promise<Record<string, unknown>> {
  let raw = '';
  if (req.body === undefined) {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const part of req) {
      const chunk = Buffer.from(part);
      size += chunk.length;
      if (size > limit) throw new HttpError(413, 'Request is too large.');
      chunks.push(chunk);
    }
    raw = Buffer.concat(chunks).toString('utf8');
  } else {
    raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
    if (Buffer.byteLength(raw) > limit) throw new HttpError(413, 'Request is too large.');
  }
  let data: unknown;
  try { data = JSON.parse(raw); } catch { throw new HttpError(400, 'Invalid JSON.'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, 'Invalid request.');
  return data as Record<string, unknown>;
}

export function requireOrigin(req: Request, config: Config) {
  if (req.headers['sec-fetch-site'] === 'cross-site' ||
      !req.headers['content-type']?.match(/^application\/json(?:\s*;|$)/i) ||
      (req.headers.origin && req.headers.origin !== config.appOrigin)) {
    throw new HttpError(403, 'Open the clock app to make changes.');
  }
}

export async function accountId(req: Request, config: Config) {
  if (!config.authUrl || !config.appOrigin) throw new HttpError(503, 'Sign-in is unavailable here.');
  if (!req.headers.cookie) throw new HttpError(401, 'Sign in to access your clocks.');
  const response = await fetch(config.authUrl + '/get-session', {
    headers: { Cookie: req.headers.cookie, Origin: config.appOrigin },
    cache: 'no-store',
  });
  if (response.status >= 500) throw new HttpError(503, 'Sign-in is temporarily unavailable.');
  const session = response.ok ? await response.json() : null;
  if (typeof session?.user?.id !== 'string') throw new HttpError(401, 'Sign in to access your clocks.');
  return session.user.id as string;
}

export function sendError(res: ServerResponse, error: unknown) {
  if (error instanceof HttpError) return json(res, error.status, { error: error.message });
  return json(res, 503, { error: 'The clock service is temporarily unavailable.' });
}
