import type { CSSProperties } from 'react';
import type { Settings } from './clock';

export function widgetAppearanceStyle(appearance: Settings['widgetAppearance']): CSSProperties {
  const alpha = Math.round(appearance.opacity * 255 / 100).toString(16).padStart(2, '0');
  return {
    '--widget-surface': appearance.background + alpha,
    '--widget-text': appearance.text,
    '--widget-blur': `${appearance.blur}px`,
    '--widget-font-scale': appearance.fontSize / 100,
  } as CSSProperties;
}
