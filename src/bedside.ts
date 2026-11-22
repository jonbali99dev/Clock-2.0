import type { Rain } from './rain.ts';
import { alarmTone } from './alarm-tones.ts';
import type { AlarmTone } from './alarm-tones.ts';
import { bounded, periodFrom, weekdays } from './features.ts';
import type { Period } from './features.ts';

export type Alarm = {
  id: string; name: string; enabled: boolean; time: string;
  mode: 'weekly' | 'dates'; days: number[]; dates: string[]; snooze: number; tone: AlarmTone;
};
export type AlarmSettings = { enabled: boolean; items: Alarm[] };
export type Place = { name: string; lat: number; lon: number };
export type Weather = {
  enabled: boolean; period: Period; name: string; lat: number | null; lon: number | null;
  side: 'left' | 'right'; scheduled: boolean;
  onAlarm: 'off' | 'ring' | 'dismiss' | 'both'; alarmId: string;
  minutes: number; units: 'c' | 'f'; clothing: boolean;
};
export type Forecast = { date: string; low: number; high: number; code: number; uv: number | null; rain?: Rain | null };

export const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const everyDay = [0, 1, 2, 3, 4, 5, 6];
const pad = (n: number) => String(n).padStart(2, '0');

export function localDate(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
export function wallTime(date: Date) {
  return pad(date.getHours()) + ':' + pad(date.getMinutes());
}
export function calendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}
export function alarmOccurrence(alarm: Alarm, now: Date) {
  if (!alarm.enabled || wallTime(now) !== alarm.time) return null;
  const date = localDate(now);
  const matched = alarm.mode === 'dates' ? alarm.dates.includes(date) : alarm.days.includes(now.getDay());
  return matched ? `${alarm.id}:${date}:${alarm.time}` : null;
}
export function upcomingAlarm(settings: AlarmSettings, now: Date) {
  if (!settings.enabled) return;
  const horizon = +now + 8 * 3600_000;
  let next: number | undefined;
  for (const dayOffset of [0, 1]) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset);
    for (const alarm of settings.items) {
      if (!alarm.enabled || !(alarm.mode === 'dates' ? alarm.dates.includes(localDate(day)) : alarm.days.includes(day.getDay()))) continue;
      const [hour, minute] = alarm.time.split(':').map(Number);
      const time = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute);
      if (wallTime(time) !== alarm.time || +time <= +now || +time > horizon) continue;
      if (next === undefined || +time < next) next = +time;
    }
  }
  return next;
}

const idIsValid = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9-]{1,64}$/.test(value);
const toRecord = (value: unknown): Record<string, unknown> => value && typeof value === 'object' ? value as Record<string, unknown> : {};

export function alarmsFrom(value: unknown): AlarmSettings {
  const config = toRecord(value);
  const items = new Map<string, Alarm>();
  for (const input of Array.isArray(config.items) ? config.items.slice(0, 20) : []) {
    const row = toRecord(input);
    if (!idIsValid(row.id) || items.has(row.id)) continue;
    items.set(row.id, {
      id: row.id, name: typeof row.name === 'string' ? row.name.trim().slice(0, 48) : '',
      enabled: row.enabled === true, time: periodFrom({ start: row.time as string }).start,
      mode: row.mode === 'dates' ? 'dates' : 'weekly', days: weekdays(row.days),
      dates: Array.isArray(row.dates) ? [...new Set<string>(row.dates.filter(calendarDate))].sort().slice(0, 24) : [],
      snooze: bounded(row.snooze, 0, 60, 9), tone: alarmTone(row.tone),
    });
  }
  return { enabled: config.enabled === true, items: [...items.values()] };
}
export function coordinate(value: unknown, limit: number): number | null {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit ? Math.round(value * 1000) / 1000 : null;
}
export function weatherFrom(value: unknown): Weather {
  const row = toRecord(value);
  return {
    enabled: row.enabled === true, period: periodFrom(toRecord(row.period)),
    name: typeof row.name === 'string' ? row.name.trim().slice(0, 100) : '',
    lat: coordinate(row.lat, 90), lon: coordinate(row.lon, 180),
    side: row.side === 'left' ? 'left' : 'right', scheduled: row.scheduled !== false,
    onAlarm: row.onAlarm === 'ring' || row.onAlarm === 'dismiss' || row.onAlarm === 'both' ? row.onAlarm : 'off',
    alarmId: idIsValid(row.alarmId) ? row.alarmId : '',
    minutes: bounded(row.minutes, 1, 60, 15),
    units: row.units === 'f' ? 'f' : 'c', clothing: row.clothing !== false,
  };
}

export function weatherLabel(code: number) {
  if (code === 0) return 'Clear';
  if (code === 1) return 'Mostly clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if ([45, 48].includes(code)) return 'Fog';
  if (code >= 95) return 'Thunderstorms';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Snow';
  if ([51, 53, 55, 56, 57].includes(code)) return 'Drizzle';
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'Rain or showers';
  return 'Conditions unavailable';
}

export function clothingAdvice({ low, high, code, uv }: Forecast) {
  const notes = [high >= 28 ? 'Light clothing' : low < 15 || high - low >= 10 ? 'Bring a layer' : 'Light layers'];
  if ([71, 73, 75, 77, 85, 86].includes(code)) notes.push('wear warm layers');
  else if (code >= 51) notes.push('take rain protection');
  if (uv !== null && uv >= 3) notes.push('use sun protection');
  return notes.join(' · ');
}
