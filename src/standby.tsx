import { clockParts } from './clock';
import { standbyCorner } from './display-cycle';
import { keyboardAction } from './display-gestures';

export function StandbyClock({ started, now, format, leave }: {
  started: number; now: Date; format: '12' | '24'; leave: () => void;
}) {
  const [hour, minute, , period] = clockParts(now, format);
  return (
    <div className="standby-screen">
      <div role="button" tabIndex={0} data-tap="standby"
        aria-label={`${hour}:${minute} ${period}`.trim()}
        aria-description="Double tap or press Enter to leave standby. Triple tap to toggle dimming."
        className={`standby-clock ${standbyCorner(started, +now)}`} onKeyDown={keyboardAction(leave)}>
        {hour}:{minute}{period && <small>{period}</small>}
      </div>
    </div>
  );
}
