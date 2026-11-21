import type { Settings } from './clock.ts';

export type Instance = {
  id: string;
  name: string;
  settings: Settings;
  revision: number;
};

export function isInstanceId(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
}

export async function requestInstances<T>(options?: RequestInit): Promise<T> {
  const response = await fetch('/api/instances', { cache: 'no-store', ...options });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? 'Saved displays are unavailable.');
  return body;
}

export function displayPath(id: string) {
  return '/display#' + id;
}
