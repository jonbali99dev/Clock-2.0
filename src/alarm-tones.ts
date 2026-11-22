export const tones = {
  classic: 'Classic',
  'classic-phone': 'Classic phone ring',
  buzzer: 'High-intensity buzzer',
  rapid: 'Rapid buzzer',
  chime: 'Chime',
  bell: 'Bell',
  pulse: 'Pulse',
} as const;

export type AlarmTone = keyof typeof tones;

export function alarmTone(value: unknown): AlarmTone {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(tones, value) ? value as AlarmTone : 'classic';
}

export const tonePath = (tone: AlarmTone) => '/sounds/' + tone + '.wav';
