import { neon } from '@neondatabase/serverless';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { parseSettings } from '../src/clock.ts';
import { isInstanceId } from '../src/instances.ts';
import { newSession, readSession, sessionCookie, sessionHash } from '../server/session.ts';

type Request = IncomingMessage & { body?: unknown };

class InvalidBody extends Error {}

async function readBody(req: Request): Promise<Record<string, unknown>> {
  let text = '';
  if (req.body === undefined) {
    for await (const chunk of req) {
      text += chunk.toString();
      if (Buffer.byteLength(text) > 4096) throw new InvalidBody();
    }
  } else {
    text = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
  }
  if (Buffer.byteLength(text) > 4096) throw new InvalidBody();
  try {
    const value = JSON.parse(text);
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {
    // A malformed request is handled as a client error below.
  }
  throw new InvalidBody();
}

export function instanceHandler(databaseUrl: string | undefined, secure = true) {
  return async (req: Request, res: ServerResponse) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    const send = (status: number, value: unknown) => {
      res.statusCode = status;
      res.end(JSON.stringify(value));
    };

    const view = req.headers['x-clock-display'];
    const session = readSession(req.headers.cookie);

    if (!['GET', 'POST', 'PATCH'].includes(req.method ?? '')) {
      res.setHeader('Allow', 'GET, POST, PATCH');
      return send(405, { error: 'Method not allowed.' });
    }
    if (req.method !== 'GET' && (
      req.headers['sec-fetch-site'] === 'cross-site' ||
      !req.headers['content-type']?.match(/^application\/json(?:\s*;|$)/i)
    )) return send(403, { error: 'Use the controller to save changes.' });
    if (req.method === 'PATCH' && !session) {
      return send(404, { error: 'Display not found in this session.' });
    }
    if (!databaseUrl) return send(503, { error: 'Saved displays are unavailable here.' });

    try {
      const sql = neon(databaseUrl);
      if (req.method === 'GET') {
        if (view !== undefined) {
          if (!isInstanceId(view)) return send(404, { error: 'Display link not found.' });
          const [row] = await sql`SELECT settings FROM clock_display_instances WHERE id = ${view}`;
          if (!row) return send(404, { error: 'Display link not found.' });
          return send(200, { settings: parseSettings(JSON.stringify(row.settings)) });
        }
        if (!session) return send(200, []);
        const rows = await sql`
          SELECT id, name, settings, revision FROM clock_display_instances
          WHERE owner_hash = ${sessionHash(session)} ORDER BY created_at, id
        `;
        return send(200, rows);
      }

      const body = await readBody(req);
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      if (!name || [...name].length > 60 || !body.settings || typeof body.settings !== 'object' || Array.isArray(body.settings)) {
        return send(400, { error: 'Provide a name of 1–60 characters and clock settings.' });
      }
      const settings = JSON.stringify(parseSettings(JSON.stringify(body.settings)));
      if (req.method === 'POST') {
        const token = session ?? newSession();
        const [row] = await sql`
          INSERT INTO clock_display_instances (owner_hash, name, settings)
          VALUES (${sessionHash(token)}, ${name}, ${settings}::jsonb)
          RETURNING id, name, settings, revision
        `;
        if (!session) res.setHeader('Set-Cookie', sessionCookie(token, secure));
        return send(201, row);
      }

      if (!isInstanceId(body.id) || typeof body.revision !== 'number' ||
          !Number.isSafeInteger(body.revision) || body.revision < 1 || body.revision >= 2147483647) {
        return send(400, { error: 'Invalid display or revision.' });
      }
      const owner = sessionHash(session!);
      const [row] = await sql`
        UPDATE clock_display_instances
        SET name = ${name}, settings = ${settings}::jsonb, revision = revision + 1
        WHERE id = ${body.id} AND owner_hash = ${owner} AND revision = ${body.revision}
        RETURNING id, name, settings, revision
      `;
      if (row) return send(200, row);

      const [owned] = await sql`
        SELECT 1 FROM clock_display_instances WHERE id = ${body.id} AND owner_hash = ${owner}
      `;
      return owned
        ? send(409, { error: 'This display changed in another tab. Refresh before editing again.' })
        : send(404, { error: 'Display not found in this session.' });
    } catch (error) {
      if (error instanceof InvalidBody) return send(400, { error: 'Invalid request body.' });
      return send(503, { error: 'Saved displays are temporarily unavailable. Try again.' });
    }
  };
}

export default function handler(req: Request, res: ServerResponse) {
  return instanceHandler(process.env.DATABASE_URL)(req, res);
}
