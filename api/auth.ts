import { configuration, body, HttpError, json, requireOrigin, sendError } from '../server/account.ts';
import type { Config, Request } from '../server/account.ts';
import type { ServerResponse } from 'node:http';

const routes: Record<string, string> = {
  'get-session': 'GET',
  'sign-in/email': 'POST',
  'sign-up/email': 'POST',
  'sign-out': 'POST',
  'email-otp/send-verification-otp': 'POST',
  'email-otp/verify-email': 'POST',
  'email-otp/request-password-reset': 'POST',
  'email-otp/reset-password': 'POST',
};

export function authHandler(config: Config) {
  return async (req: Request, res: ServerResponse) => {
    try {
      const url = new URL(req.url ?? '/', 'http://internal');
      const path = url.searchParams.get('authPath') ?? url.pathname.replace(/^\/api\/auth\/?/, '').replace(/^\//, '');
      const method = routes[path];
      if (!Object.prototype.hasOwnProperty.call(routes, path) || req.method !== method) throw new HttpError(404, 'Auth route not found.');
      if (!config.authUrl || !config.appOrigin) throw new HttpError(503, 'Sign-in is unavailable here.');
      const input = method === 'POST' ? (requireOrigin(req, config), JSON.stringify(await body(req))) : undefined;
      const upstream = await fetch(config.authUrl + '/' + path, {
        method, body: input, redirect: 'manual',
        headers: {
          Origin: config.appOrigin,
          Cookie: req.headers.cookie ?? '',
          ...(input ? { 'Content-Type': 'application/json' } : {}),
        },
      });
      const cookies = upstream.headers.getSetCookie().map(cookie => cookie.replace(/;\s*domain=[^;]+/ig, ''));
      if (cookies.length) res.setHeader('Set-Cookie', cookies);
      return json(res, upstream.status, await upstream.json());
    } catch (error) {
      return sendError(res, error);
    }
  };
}

export default function handler(req: Request, res: ServerResponse) {
  return authHandler(configuration())(req, res);
}
