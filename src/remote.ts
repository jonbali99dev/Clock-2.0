import type { Instance } from './instances';

export type Photo = { id: string; caption: string; position: number; url: string };
export type SavedClock = Instance & { slug: string };
export type ClockDetail = SavedClock & { photos: Photo[] };

export async function remote<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const response = await fetch(path, {
    method, cache: 'no-store',
    ...(data === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
  });
  const value = await response.json();
  if (!response.ok) throw new Error(value?.message ?? value?.error ?? 'The clock service is unavailable.');
  return value;
}

export const clocksPath = '/api/clocks';
export const clockApi = (slug: string) => clocksPath + '?slug=' + encodeURIComponent(slug);
export const clockPath = (slug: string) => '/display/' + encodeURIComponent(slug);
export const editorPath = (slug: string) => '/control#' + encodeURIComponent(slug);

export function orderedPhotos(photos: Photo[], order: string[]) {
  return [...photos].sort((a, b) => {
    const aIndex = order.indexOf(a.id);
    const bIndex = order.indexOf(b.id);
    return (aIndex < 0 ? order.length : aIndex) - (bIndex < 0 ? order.length : bIndex);
  });
}
