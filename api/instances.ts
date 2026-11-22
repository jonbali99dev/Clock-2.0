import { clockHandler } from './clocks.ts';
import { configuration } from '../server/account.ts';
import type { Config } from '../server/account.ts';
import { neon } from '@neondatabase/serverless';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { parseSettings } from '../src/clock.ts';
import { isInstanceId } from '../src/instances.ts';
import { readSession, sessionHash } from '../server/session.ts';

type Request = IncomingMessage & { body?: unknown };

export function instanceHandler(databaseUrl: string | undefined, config = configuration() as Config) {
  return async (req: Request, res: ServerResponse) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    const send = (status: number, value: unknown) => {
      res.statusCode = status;
      res.end(JSON.stringify(value));
    };

    const view = req.headers['x-clock-display'];
    const session = readSession(req.headers.cookie);

    if (req.method === 'POST') return clockHandler(config, true)(req, res);
    if (req.method !== 'GET') return send(403, { error: 'Sign in to create or edit saved clocks.' });
    if (!databaseUrl) return send(503, { error: 'Saved displays are unavailable here.' });

    try {
      const sql = neon(databaseUrl);
      if (req.method === 'GET') {
        if (view !== undefined) {
          if (!isInstanceId(view)) return send(404, { error: 'Display link not found.' });
          const [row] = await sql`SELECT settings FROM clock_display_instances WHERE id = ${view} AND account_id IS NULL`;
          if (!row) return send(404, { error: 'Display link not found.' });
          return send(200, { settings: parseSettings(JSON.stringify(row.settings)) });
        }
        if (!session) return send(200, []);
        const rows = await sql`
          SELECT id, name, settings, revision FROM clock_display_instances
          WHERE owner_hash = ${sessionHash(session)} AND account_id IS NULL ORDER BY created_at, id
        `;
        return send(200, rows);
      }

    } catch {
      return send(503, { error: 'Saved displays are temporarily unavailable. Try again.' });
    }
  };
}

export default function handler(req: Request, res: ServerResponse) {
  return instanceHandler(process.env.DATABASE_URL)(req, res);
}
