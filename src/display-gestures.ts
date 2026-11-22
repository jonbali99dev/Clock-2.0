import { useEffect, useRef } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

export type TapTarget = 'clock' | 'date' | 'forecast' | 'standby' | 'display';
type Tap = { time: number; x: number; y: number; target: TapTarget };
const tapWindow = 340;
const tapDistance = 46;

export function tapCount(previous: Tap[], current: Tap) {
  const last = previous[previous.length - 1];
  if (!last || current.time - last.time > tapWindow || current.time < last.time ||
      Math.hypot(current.x - last.x, current.y - last.y) > tapDistance) return [current];
  return [...previous, current];
}

export function useDisplayGestures(
  onDouble: (target: TapTarget) => void, onTriple: (target: TapTarget) => void,
  onSecondTap?: (target: TapTarget) => void,
) {
  const sequence = useRef<Tap[]>([]);
  const startAt = useRef<{ x: number; y: number }>(undefined);
  const timer = useRef(0);
  const actions = useRef({ onDouble, onTriple, onSecondTap });
  useEffect(() => { actions.current = { onDouble, onTriple, onSecondTap }; }, [onDouble, onTriple, onSecondTap]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function finishDouble() {
    const taps = sequence.current;
    sequence.current = [];
    if (taps.length === 2 && taps[0].target === taps[1].target) actions.current.onDouble(taps[0].target);
  }

  return {
    onPointerDownCapture(event: PointerEvent) {
      startAt.current = event.isPrimary && event.button === 0 ? { x: event.clientX, y: event.clientY } : undefined;
    },
    onPointerUpCapture(event: PointerEvent) {
      const start = startAt.current;
      startAt.current = undefined;
      if (!start || Math.hypot(start.x - event.clientX, start.y - event.clientY) > 20 || !(event.target instanceof Element)) return;
      if (event.target.closest('button, a, .alarm-overlay')) {
        window.clearTimeout(timer.current);
        sequence.current = [];
        return;
      }
      const target = (event.target.closest<HTMLElement>('[data-tap]')?.dataset.tap ?? 'display') as TapTarget;
      window.clearTimeout(timer.current);
      const tap = { time: performance.now(), x: event.clientX, y: event.clientY, target };
      const taps = tapCount(sequence.current, tap);
      if (taps.length === 1) finishDouble();
      sequence.current = taps;
      if (taps.length === 2 && taps[0].target === target) actions.current.onSecondTap?.(target);
      if (taps.length === 3) {
        sequence.current = [];
        actions.current.onTriple(taps.every(item => item.target === target) ? target : 'display');
      } else timer.current = window.setTimeout(finishDouble, tapWindow);
    },
    onPointerCancel() {
      startAt.current = undefined;
      sequence.current = [];
      window.clearTimeout(timer.current);
    },
  };
}

export function keyboardAction(action: () => void) {
  return (event: KeyboardEvent) => {
    if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      action();
    }
  };
}
