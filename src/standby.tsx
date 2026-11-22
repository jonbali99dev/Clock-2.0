import { useRef } from 'react';
import type { MouseEvent, PointerEvent } from 'react';
import { clockParts } from './clock';
import { standbyCorner } from './display-cycle';

export function useClockGesture(toggle?: () => void) {
  const lastTap = useRef<{ time: number; x: number; y: number }>(undefined);
  const touch = useRef(0);
  return {
    onDoubleClick: toggle ? (event: MouseEvent) => {
      if (Date.now() - touch.current > 600 && !(event.target as Element).closest('button')) toggle();
    } : undefined,
    onPointerUp: toggle ? (event: PointerEvent) => {
      if (event.pointerType !== 'touch' || !event.isPrimary || (event.target as Element).closest('button')) return;
      const time = Date.now();
      touch.current = time;
      const previous = lastTap.current;
      if (previous && time - previous.time < 375 &&
          Math.hypot(event.clientX - previous.x, event.clientY - previous.y) < 40) {
        lastTap.current = undefined;
        toggle();
      } else lastTap.current = { time, x: event.clientX, y: event.clientY };
    } : undefined,
  };
}

export function StandbyClock({ started, now, format, leave }: {
  started: number; now: Date; format: '12' | '24'; leave: () => void;
}) {
  const [hour, minute, , period] = clockParts(now, format);
  const gesture = useClockGesture(leave);
  return (
    <div className="standby-screen">
      <div role="button" tabIndex={0} aria-label={`${hour}:${minute} ${period}. Double tap the clock to leave standby.`}
        className={`standby-clock ${standbyCorner(started, +now)}`} {...gesture}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); leave(); } }}>
        {hour}:{minute}{period && <small>{period}</small>}
      </div>
    </div>
  );
}
