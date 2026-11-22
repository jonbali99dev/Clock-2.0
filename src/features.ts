export type Period = { start: string; end: string; days?: number[] };

export const effects = ['none', 'fade', 'slide', 'zoom'] as const;
export const fits = ['cover', 'contain'] as const;
export const shadowModes = ['none', 'soft', 'strong'] as const;

export const slugFor = (name: string) => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const isSlug = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 60 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);

export function activeAt(period: Period, time: Date) {
  const minute = time.getHours() * 60 + time.getMinutes();
  const asMinutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  const start = asMinutes(period.start);
  const end = asMinutes(period.end);
  const weekday = time.getDay();
  const startsOn = (day: number) => !period.days || period.days.includes(day);
  if (start === end) return startsOn(weekday);
  if (start < end) return startsOn(weekday) && minute >= start && minute < end;
  return (minute >= start && startsOn(weekday)) || (minute < end && startsOn((weekday + 6) % 7));
}

export function bounded(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.round(value))) : fallback;
}

export function weekdays(value: unknown): number[] {
  return Array.isArray(value) ? [...new Set(value.filter(day => Number.isInteger(day) && day >= 0 && day <= 6))].sort() : [];
}

export function periodFrom(value: Partial<Period> | undefined): Period {
  const time = (t: unknown) => typeof t === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : '00:00';
  return { start: time(value?.start), end: time(value?.end), ...(Array.isArray(value?.days) ? { days: weekdays(value.days) } : {}) };
}
