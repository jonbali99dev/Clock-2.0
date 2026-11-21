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
};

export const defaults: Settings = {
  theme: 'ember',
  layout: 'classic',
  format: '12',
  foreground: themes.ember.foreground,
  background: themes.ember.background,
  date: true,
  seconds: false,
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
