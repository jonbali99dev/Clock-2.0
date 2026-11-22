import { useEffect, useRef, useState } from 'react';
import { alarmOccurrence } from './bedside';
import type { Alarm, AlarmSettings } from './bedside';
import { tonePath } from './alarm-tones';
import type { AlarmTone } from './alarm-tones';

type Ring = { key: string; alarm: Alarm; started: number };
type Ledger = {
  fired: string[];
  active: Record<string, { key: string; started: number }>;
  snoozes: Record<string, { key: string; due: number }>;
};

function loadLedger(key: string): Ledger {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '{}');
    return { fired: Array.isArray(value.fired) ? value.fired.slice(-128) : [],
      active: value.active && typeof value.active === 'object' ? value.active : {},
      snoozes: value.snoozes && typeof value.snoozes === 'object' ? value.snoozes : {} };
  } catch { return { fired: [], active: {}, snoozes: {} }; }
}

export function useAlarms(settings: AlarmSettings, scope: string, notify: (event: 'ring' | 'dismiss', id: string, started: number) => void) {
  const key = 'room-clock.alarms.' + scope;
  const [initialLedger] = useState(() => loadLedger(key));
  const ledger = useRef(initialLedger);
  const queued = useRef(new Set<string>());
  const [rings, setRings] = useState<Ring[]>([]);
  const [snooze, setSnooze] = useState<{ id: string; due: number }>();
  const emit = useRef(notify);
  useEffect(() => { emit.current = notify; }, [notify]);

  function persist() {
    try { localStorage.setItem(key, JSON.stringify(ledger.current)); } catch { /* Alarm remains available in this tab. */ }
  }

  function refreshSnooze() {
    const next = settings.items.flatMap(alarm => {
      const pending = ledger.current.snoozes[alarm.id];
      return alarm.enabled && pending ? [{ id: alarm.id, due: pending.due }] : [];
    }).sort((a, b) => a.due - b.due)[0];
    setSnooze(current => current?.id === next?.id && current?.due === next?.due ? current : next);
  }

  useEffect(() => {
    if (!settings.enabled) return;
    function check() {
      const now = new Date();
      const ready: Ring[] = [];
      const saved = ledger.current;
      let changed = false;
      for (const alarm of settings.items) {
        if (!alarm.enabled) continue;
        const occurrence = alarmOccurrence(alarm, now);
        if (occurrence && !saved.fired.includes(occurrence)) {
          saved.fired = [...saved.fired, occurrence].slice(-128);
          saved.active[alarm.id] = { key: occurrence, started: +now };
          changed = true;
        }
        const snooze = saved.snoozes[alarm.id];
        if (snooze && +now >= snooze.due) {
          if (+now - snooze.due < 10 * 60_000 && !saved.active[alarm.id]) {
            saved.active[alarm.id] = { key: snooze.key, started: +now };
          }
          delete saved.snoozes[alarm.id];
          changed = true;
        }
        const active = saved.active[alarm.id];
        if (active && !queued.current.has(alarm.id)) {
          if (+now - active.started < 10 * 60_000) {
            queued.current.add(alarm.id);
            ready.push({ key: active.key, alarm, started: active.started });
          } else {
            delete saved.active[alarm.id];
            changed = true;
          }
        }
      }
      if (changed) persist();
      if (ready.length) {
        setRings(current => [...current, ...ready]);
        for (const ring of ready) emit.current('ring', ring.alarm.id, ring.started);
      }
      refreshSnooze();
    }
    check();
    const timer = window.setInterval(check, 500);
    window.addEventListener('pageshow', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pageshow', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [settings, key]);

  function resolve(snooze: boolean) {
    const current = rings[0];
    if (!current) return;
    delete ledger.current.active[current.alarm.id];
    queued.current.delete(current.alarm.id);
    if (snooze && current.alarm.snooze > 0) {
      const due = Date.now() + current.alarm.snooze * 60_000;
      ledger.current.snoozes[current.alarm.id] = { key: current.key, due };
      refreshSnooze();
    } else emit.current('dismiss', current.alarm.id, current.started);
    persist();
    setRings(items => items.slice(1));
  }
  function cancelSnooze() {
    if (!snooze) return;
    delete ledger.current.snoozes[snooze.id];
    persist();
    refreshSnooze();
  }

  return { ring: rings[0], snoozedUntil: settings.enabled ? snooze?.due : undefined, cancelSnooze, resolve, count: rings.length };
}

export function useAlarmSound(ringTone: AlarmTone | undefined) {
  const audio = useRef<HTMLAudioElement>(null);
  const attempt = useRef(0);
  const startedFromButton = useRef<AlarmTone>(undefined);
  const [state, setState] = useState<'idle' | 'ready' | 'playing' | 'blocked' | 'error'>('idle');

  async function play(tone: AlarmTone, loop: boolean) {
    const element = audio.current;
    if (!element) return;
    const request = ++attempt.current;
    const src = tonePath(tone);
    if (element.getAttribute('src') !== src) element.src = src;
    element.loop = loop;
    element.muted = false;
    element.currentTime = 0;
    try {
      await element.play();
      if (request === attempt.current) setState(loop ? 'playing' : 'ready');
    } catch (error) {
      if (request === attempt.current) setState(error instanceof DOMException && error.name === 'NotAllowedError' ? 'blocked' : 'error');
    }
  }

  useEffect(() => {
    if (!ringTone) return;
    const element = audio.current;
    if (startedFromButton.current !== ringTone) void play(ringTone, true);
    startedFromButton.current = undefined;
    return () => {
      ++attempt.current;
      element?.pause();
      setState(current => current === 'playing' ? 'ready' : current);
    };
  }, [ringTone]);

  useEffect(() => {
    const element = audio.current;
    return () => element?.pause();
  }, []);

  function activate() {
    const element = audio.current;
    if (!element || ringTone || state !== 'idle') return;
    const src = '/sounds/activate.wav';
    if (element.getAttribute('src') === src) return;
    const request = ++attempt.current;
    element.src = src;
    void element.play().then(() => {
      if (request === attempt.current) setState('ready');
    }).catch(() => {
      if (request === attempt.current && element.getAttribute('src') === src) element.removeAttribute('src');
    });
  }

  function startFromButton(tone: AlarmTone) {
    startedFromButton.current = tone;
    void play(tone, true);
  }

  return { audio, state, activate, startFromButton, retry: () => { if (ringTone) void play(ringTone, true); } };
}
