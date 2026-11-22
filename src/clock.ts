import { transitFrom } from './transit.ts';
import type { TransitSettings } from './transit.ts';
import { flightSettings } from './flights.ts';
import type { FlightSettings } from './flights.ts';
import { alarmsFrom, weatherFrom } from './bedside.ts';
import type { AlarmSettings, Weather } from './bedside.ts';
import { activeAt, bounded, effects, fits, periodFrom, shadowModes } from './features.ts';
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

type ClockAppearance = { layout: keyof typeof layouts; size: number; x: number; y: number };

export type Settings = {
  theme: keyof typeof themes;
  layout: keyof typeof layouts;
  format: '12' | '24';
  foreground: string;
  background: string;
  date: boolean;
  seconds: boolean;
  clock: { x: number; y: number; enabled: boolean; period: Period; size: number; shadow: typeof shadowModes[number]; photosOff: ClockAppearance & { enabled: boolean } };
  dimmer: { enabled: boolean; level: number; period: Period };
  alarms: AlarmSettings;
  flights: FlightSettings;
  weather: Weather;
  transit: TransitSettings;
  widgetAppearance: { background: string; text: string; opacity: number; blur: number; fontSize: number };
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
  transit: transitFrom(undefined),
  widgetAppearance: { background: '#201c26', text: '#ffffff', opacity: 93, blur: 12, fontSize: 100 },
  clock: { x: 50, y: 50, enabled: true, period: periodFrom(undefined), size: 100, shadow: 'soft', photosOff: { enabled: false, layout: 'classic', size: 125, x: 50, y: 50 } },
  dimmer: { enabled: false, level: 30, period: { start: '22:00', end: '07:00' } },
  photos: { forceMotion: true, enabled: false, period: periodFrom(undefined), interval: 15, effect: 'fade', fit: 'cover', dim: 25, order: [] },
};

export function parseSettings(raw: string | null): Settings {
  try {
    const stored = JSON.parse(raw ?? '{}') ?? {};
    const theme = Object.hasOwnProperty.call(themes, stored.theme) ? stored.theme as Settings['theme'] : defaults.theme;
    const color = (value: unknown, fallback: string) =>
      typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
    const layout = (value: unknown, fallback: keyof typeof layouts) =>
      typeof value === 'string' && Object.hasOwnProperty.call(layouts, value) ? value as keyof typeof layouts : fallback;
    return {
      theme,
      layout: layout(stored.layout, defaults.layout),
      format: stored.format === '24' ? '24' : '12',
      foreground: color(stored.foreground, themes[theme].foreground),
      background: color(stored.background, themes[theme].background),
      date: typeof stored.date === 'boolean' ? stored.date : defaults.date,
      seconds: stored.seconds === true,
      alarms: alarmsFrom(stored.alarms),
      flights: flightSettings(stored.flights),
      weather: weatherFrom(stored.weather),
      transit: transitFrom(stored.transit),
      widgetAppearance: {
        background: color(stored.widgetAppearance?.background, defaults.widgetAppearance.background),
        text: color(stored.widgetAppearance?.text, defaults.widgetAppearance.text),
        opacity: bounded(stored.widgetAppearance?.opacity, 0, 100, defaults.widgetAppearance.opacity),
        blur: bounded(stored.widgetAppearance?.blur, 0, 24, defaults.widgetAppearance.blur),
        fontSize: bounded(stored.widgetAppearance?.fontSize, 75, 140, defaults.widgetAppearance.fontSize),
      },
      clock: {
        x: bounded(stored.clock?.x, 0, 100, 50),
        y: bounded(stored.clock?.y, 0, 100, 50),
        enabled: stored.clock?.enabled !== false,
        period: periodFrom(stored.clock?.period),
        size: bounded(stored.clock?.size, 35, 150, defaults.clock.size),
        shadow: shadowModes.includes(stored.clock?.shadow) ? stored.clock.shadow : defaults.clock.shadow,
        photosOff: {
          enabled: stored.clock?.photosOff?.enabled === true,
          layout: layout(stored.clock?.photosOff?.layout, defaults.clock.photosOff.layout),
          size: bounded(stored.clock?.photosOff?.size, 35, 180, defaults.clock.photosOff.size),
          x: bounded(stored.clock?.photosOff?.x, 0, 100, defaults.clock.photosOff.x),
          y: bounded(stored.clock?.photosOff?.y, 0, 100, defaults.clock.photosOff.y),
        },
      },
      dimmer: {
        enabled: stored.dimmer?.enabled === true,
        level: bounded(stored.dimmer?.level, 5, 100, defaults.dimmer.level),
        period: periodFrom(stored.dimmer?.period ?? defaults.dimmer.period),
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

export function clockAppearance(settings: Settings, showingPhotos: boolean): ClockAppearance {
  const { x, y, size, photosOff } = settings.clock;
  return !showingPhotos && photosOff.enabled
    ? { layout: photosOff.layout, x: photosOff.x, y: photosOff.y, size: photosOff.size }
    : { layout: settings.layout, x, y, size };
}

export function clockOpacity(settings: Settings, time: Date) {
  return settings.dimmer.enabled && activeAt(settings.dimmer.period, time) ? settings.dimmer.level / 100 : 1;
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

export function alarmBrightnessUntil(dimmer: Settings['dimmer'], start: Date) {
  const limit = +start + 30 * 60_000;
  if (dimmer.enabled && activeAt(dimmer.period, start)) {
    for (let minute = (Math.floor(+start / 60_000) + 1) * 60_000; minute < limit; minute += 60_000) {
      if (!activeAt(dimmer.period, new Date(minute))) return minute;
    }
  }
  return limit;
}
