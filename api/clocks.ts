import { randomUUID } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import { neon } from '@neondatabase/serverless';
import { accountId, body, configuration, HttpError, json, requireOrigin, sendError } from '../server/account.ts';
import type { Config, Request } from '../server/account.ts';
import { readSession, sessionHash } from '../server/session.ts';
import { imageBytes, photoUrl, removePhoto, storage, writePhoto } from '../server/storage.ts';
import { parseSettings } from '../src/clock.ts';
import { isSlug, slugFor } from '../src/features.ts';
import { isInstanceId } from '../src/instances.ts';

const photoLimit = 12;
const clockLimit = 10;

function uniqueError(error: unknown) {
  if (typeof error !== 'object' || !error || !('code' in error) || error.code !== '23505') return;
  const constraint = 'constraint' in error ? error.constraint : undefined;
  if (constraint === 'clock_account_slot_unique') return new HttpError(409, 'Try again. Each account can have up to 10 clocks.');
  if (constraint === 'clock_photos_clock_id_position_key') return new HttpError(409, 'The photo list changed. Try again.');
  return new HttpError(409, 'That clock name or URL is already in use.');
}

export function clockHandler(config: Config, claim = false) {
  return async (req: Request, res: ServerResponse) => {
    try {
      if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(req.method ?? '')) throw new HttpError(405, 'Method not allowed.');
      if (!config.databaseUrl) throw new HttpError(503, 'Saved clocks are unavailable here.');
      if (req.method !== 'GET') requireOrigin(req, config);
      const owner = await accountId(req, config);
      const sql = neon(config.databaseUrl);
      const url = new URL(req.url ?? '/', 'http://internal');
      const slug = url.searchParams.get('slug');

      if (req.method === 'GET') {
        if (slug === null) {
          return json(res, 200, await sql`
            SELECT id, slug, name, revision, settings FROM clock_display_instances
            WHERE account_id = ${owner} ORDER BY created_at, id
          `);
        }
        if (!isSlug(slug)) throw new HttpError(404, 'Clock not found.');
        const [clock] = await sql`
          SELECT id, slug, name, revision, settings FROM clock_display_instances WHERE account_id = ${owner} AND slug = ${slug}
        `;
        if (!clock) throw new HttpError(404, 'Clock not found in this account.');
        const rows = await sql`
          SELECT id, object_key, caption, position FROM clock_photos WHERE clock_id = ${clock.id} ORDER BY position
        `;
        const client = rows.length ? storage(config) : undefined;
        const photos = client ? await Promise.all(rows.map(async row => ({
          id: row.id, caption: row.caption, position: row.position, url: await photoUrl(client, row.object_key),
        }))) : [];
        return json(res, 200, { ...clock, settings: parseSettings(JSON.stringify(clock.settings)), photos });
      }

      const input = await body(req, url.searchParams.has('photos') ? 3_600_000 : 16_384);
      if (url.searchParams.has('photos')) {
        if (!isSlug(slug)) throw new HttpError(404, 'Clock not found.');
        const [clock] = await sql`SELECT id FROM clock_display_instances WHERE account_id = ${owner} AND slug = ${slug}`;
        if (!clock) throw new HttpError(404, 'Clock not found in this account.');
        const client = storage(config);
        if (req.method === 'DELETE' && isInstanceId(input.id)) {
          const [row] = await sql`SELECT object_key FROM clock_photos WHERE id = ${input.id} AND clock_id = ${clock.id}`;
          if (!row) throw new HttpError(404, 'Photo not found.');
          await removePhoto(client, row.object_key);
          await sql`DELETE FROM clock_photos WHERE id = ${input.id} AND clock_id = ${clock.id}`;
          return json(res, 200, { deleted: true });
        }
        if (req.method !== 'POST') throw new HttpError(400, 'Choose a photo.');
        const bytes = await imageBytes(input.data);
        const id = randomUUID();
        const key = `${clock.id}/${id}.webp`;
        const caption = typeof input.caption === 'string' ? input.caption.slice(0, 100) : '';
        const uploadedUrl = await photoUrl(client, key);
        await writePhoto(client, key, bytes);
        try {
          const [row] = await sql`
            INSERT INTO clock_photos (id, clock_id, object_key, caption, position)
            SELECT ${id}, ${clock.id}, ${key}, ${caption}, candidate
            FROM generate_series(1, ${photoLimit}) AS candidate
            WHERE NOT EXISTS (SELECT 1 FROM clock_photos WHERE clock_id = ${clock.id} AND position = candidate)
            ORDER BY candidate LIMIT 1 RETURNING id, caption, position
          `;
          if (!row) throw new HttpError(409, 'Each clock can have up to 12 photos.');
          return json(res, 201, { ...row, url: uploadedUrl });
        } catch (error) {
          await removePhoto(client, key).catch(() => {});
          throw error;
        }
      }

      if (req.method === 'DELETE') {
        if (!isSlug(slug) || !Number.isSafeInteger(input.revision)) throw new HttpError(400, 'Invalid clock.');
        const [row] = await sql`
          WITH deleted AS (
            DELETE FROM clock_display_instances WHERE account_id = ${owner} AND slug = ${slug} AND revision = ${input.revision}
            RETURNING id
          )
          SELECT id, ARRAY(SELECT object_key FROM clock_photos WHERE clock_id = deleted.id) AS keys FROM deleted
        `;
        if (!row) throw new HttpError(409, 'The clock changed. Refresh before deleting it.');
        if (row.keys.length) {
          const client = storage(config);
          await Promise.allSettled(row.keys.map((key: string) => removePhoto(client, key)));
        }
        return json(res, 200, { deleted: true });
      }

      const name = typeof input.name === 'string' ? input.name.trim() : '';
      if (!name || name.length > 60) throw new HttpError(400, 'Enter a name of 1–60 characters.');
      const settings = JSON.stringify(parseSettings(JSON.stringify(input.settings)));
      if (req.method === 'PATCH') {
        if (!isSlug(slug) || !Number.isSafeInteger(input.revision)) throw new HttpError(400, 'Invalid clock.');
        const [updated] = await sql`
          UPDATE clock_display_instances SET name = ${name}, settings = ${settings}::jsonb, revision = revision + 1
          WHERE account_id = ${owner} AND slug = ${slug} AND revision = ${input.revision}
          RETURNING id, slug, name, settings, revision
        `;
        if (!updated) throw new HttpError(409, 'The clock changed. Refresh before editing it.');
        return json(res, 200, updated);
      }

      const newSlug = slugFor(name);
      if (!isSlug(newSlug)) throw new HttpError(400, 'Include a letter or number in the clock name.');
      const [available] = await sql`
        SELECT candidate AS slot FROM generate_series(1, ${clockLimit}) AS candidate
        WHERE NOT EXISTS (SELECT 1 FROM clock_display_instances WHERE account_id = ${owner} AND account_slot = candidate)
        ORDER BY candidate LIMIT 1
      `;
      if (!available) throw new HttpError(409, 'Delete a clock before creating another. The limit is 10.');
      if (claim) {
        const session = readSession(req.headers.cookie);
        if (!session || !isInstanceId(input.id)) throw new HttpError(404, 'Clock not found in this browser.');
        const [adopted] = await sql`
          UPDATE clock_display_instances
          SET account_id = ${owner}, slug = ${newSlug}, account_slot = ${available.slot}, name = ${name}, revision = revision + 1
          WHERE id = ${input.id} AND owner_hash = ${sessionHash(session)} AND account_id IS NULL
          RETURNING id, slug, name, settings, revision
        `;
        if (!adopted) throw new HttpError(404, 'Clock not found in this browser.');
        return json(res, 200, adopted);
      }
      const [created] = await sql`
        INSERT INTO clock_display_instances (owner_hash, account_id, slug, account_slot, name, settings)
        VALUES (${sessionHash(owner)}, ${owner}, ${newSlug}, ${available.slot}, ${name}, ${settings}::jsonb)
        RETURNING id, slug, name, settings, revision
      `;
      return json(res, 201, created);
    } catch (error) {
      return sendError(res, uniqueError(error) ?? error);
    }
  };
}

export default function handler(req: Request, res: ServerResponse) {
  return clockHandler(configuration())(req, res);
}
