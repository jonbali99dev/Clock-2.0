import { flightSettings } from './flights.ts';
import type { FlightSettings } from './flights.ts';
import { alarmsFrom, weatherFrom } from './bedside.ts';
import type { AlarmSettings, Weather } from './bedside.ts';
import { bounded, effects, fits, periodFrom, shadowModes } from './features.ts';
import type { Period } from './features.ts';

export const storageKey = 'room-clock.settings';

export const themes = {
  ember: { label: 'Ember', foreground: '#f5ac83', background: '#231b17' },
  paper: { label: 'Paper', foreground: '#262321', background: '#eee5d6' },
  slate: { label: 'Slate', foreground: '#b7dbed', background: '#141f2a' },
  oled: { label: 'OLED Night', foreground: '#a05239', background: '#000000' },
};

export const layouts = {
  classic: 'Classic',
  stack: 'Stacked',
  minimal: 'Minimal',
};

export type Settings = {
  theme: keyof typeof themes;
  layout: keyof typeof layouts;
  format: '12' | '24';
  foreground: string;
  background: string;
  date: boolean;
  seconds: boolean;
  clock: { x: number; y: number; enabled: boolean; period: Period; size: number; shadow: typeof shadowModes[number] };
  alarms: AlarmSettings;
  flights: FlightSettings;
  weather: Weather;
  photos: { forceMotion: boolean; enabled: boolean; period: Period; interval: number; effect: typeof effects[number]; fit: typeof fits[number]; dim: number; order: string[] };
};

export const defaults: Settings = {
  theme: 'ember',
  layout: 'classic',
  format: '12',
  foreground: themes.ember.foreground,
  background: themes.ember.background,
  date: true,
  seconds: false,
  alarms: alarmsFrom(undefined),
  flights: flightSettings(undefined),
  weather: weatherFrom(undefined),
  clock: { x: 50, y: 50, enabled: true, period: periodFrom(undefined), size: 100, shadow: 'soft' },
  photos: { forceMotion: true, enabled: false, period: periodFrom(undefined), interval: 15, effect: 'fade', fit: 'cover', dim: 25, order: [] },
};

export function parseSettings(raw: string | null): Settings {
  try {
    const stored = JSON.parse(raw ?? '{}') ?? {};
    const theme = Object.hasOwnProperty.call(themes, stored.theme) ? stored.theme as Settings['theme'] : defaults.theme;
    const color = (value: unknown, fallback: string) =>
      typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
    return {
      theme,
      layout: Object.hasOwnProperty.call(layouts, stored.layout) ? stored.layout : defaults.layout,
      format: stored.format === '24' ? '24' : '12',
      foreground: color(stored.foreground, themes[theme].foreground),
      background: color(stored.background, themes[theme].background),
      date: typeof stored.date === 'boolean' ? stored.date : defaults.date,
      seconds: stored.seconds === true,
      alarms: alarmsFrom(stored.alarms),
      flights: flightSettings(stored.flights),
      weather: weatherFrom(stored.weather),
      clock: {
        x: bounded(stored.clock?.x, 0, 100, 50),
        y: bounded(stored.clock?.y, 0, 100, 50),
        enabled: stored.clock?.enabled !== false,
        period: periodFrom(stored.clock?.period),
        size: bounded(stored.clock?.size, 35, 150, defaults.clock.size),
        shadow: shadowModes.includes(stored.clock?.shadow) ? stored.clock.shadow : defaults.clock.shadow,
      },
      photos: {
        forceMotion: stored.photos?.forceMotion !== false,
        enabled: stored.photos?.enabled === true,
        period: periodFrom(stored.photos?.period),
        interval: bounded(stored.photos?.interval, 0, 300, defaults.photos.interval),
        effect: effects.includes(stored.photos?.effect) ? stored.photos.effect : defaults.photos.effect,
        fit: fits.includes(stored.photos?.fit) ? stored.photos.fit : defaults.photos.fit,
        dim: bounded(stored.photos?.dim, 0, 85, defaults.photos.dim),
        order: Array.isArray(stored.photos?.order) ? [...new Set<string>(stored.photos.order
          .filter((id: unknown) => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id)).slice(0, 12))] : [],
      },
    };
  } catch {
    return defaults;
  }
}

export function clockParts(now: Date, format: Settings['format']) {
  const hour = now.getHours();
  const pad = (value: number) => String(value).padStart(2, '0');
  return [
    format === '12' ? String(hour % 12 || 12) : pad(hour),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
    format === '24' ? '' : hour < 12 ? 'AM' : 'PM',
  ];
}
