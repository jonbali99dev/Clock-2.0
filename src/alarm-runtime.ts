import { useEffect, useRef, useState } from 'react';
import { alarmOccurrence } from './bedside';
import type { Alarm, AlarmSettings } from './bedside';

type Ring = { key: string; alarm: Alarm };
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

export function useAlarms(settings: AlarmSettings, scope: string, notify: (event: 'ring' | 'dismiss', id: string) => void) {
  const key = 'room-clock.alarms.' + scope;
  const [initialLedger] = useState(() => loadLedger(key));
  const ledger = useRef(initialLedger);
  const queued = useRef(new Set<string>());
  const [rings, setRings] = useState<Ring[]>([]);
  const [snoozedUntil, setSnoozedUntil] = useState<number>();
  const emit = useRef(notify);
  useEffect(() => { emit.current = notify; }, [notify]);

  function persist() {
    try { localStorage.setItem(key, JSON.stringify(ledger.current)); } catch { /* Alarm remains available in this tab. */ }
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
            ready.push({ key: active.key, alarm });
          } else {
            delete saved.active[alarm.id];
            changed = true;
          }
        }
      }
      if (changed) persist();
      if (ready.length) {
        setRings(current => [...current, ...ready]);
        for (const ring of ready) emit.current('ring', ring.alarm.id);
      }
      const pending = settings.items.flatMap(alarm => alarm.enabled && saved.snoozes[alarm.id] ? [saved.snoozes[alarm.id].due] : []);
      setSnoozedUntil(pending.length ? Math.min(...pending) : undefined);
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
      setSnoozedUntil(due);
    } else emit.current('dismiss', current.alarm.id);
    persist();
    setRings(items => items.slice(1));
  }
  return { ring: rings[0], snoozedUntil, resolve, count: rings.length };
}

export function useAlarmSound(ringing: boolean) {
  const audio = useRef<AudioContext | null>(null);
  const [armed, setArmed] = useState(false);

  function enableSound() {
    try {
      const Context = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!audio.current && Context) audio.current = new Context();
      const context = audio.current;
      if (context) void context.resume().then(() => setArmed(context.state === 'running')).catch(() => {});
    } catch { /* A visible alarm can still ring without audio. */ }
  }

  useEffect(() => {
    const context = audio.current;
    if (!context || !armed || !ringing) return;
    const sound = () => {
      if (context.state !== 'running') return;
      for (const delay of [0, .24, .48]) {
        const start = context.currentTime + delay;
        const tone = context.createOscillator();
        const volume = context.createGain();
        tone.type = 'sine';
        tone.frequency.value = 740;
        volume.gain.setValueAtTime(.001, start);
        volume.gain.exponentialRampToValueAtTime(.21, start + .025);
        volume.gain.exponentialRampToValueAtTime(.001, start + .16);
        tone.connect(volume).connect(context.destination);
        tone.start(start);
        tone.stop(start + .17);
      }
    };
    sound();
    const timer = window.setInterval(sound, 1800);
    return () => window.clearInterval(timer);
  }, [armed, ringing]);
  useEffect(() => () => { void audio.current?.close().catch(() => {}); }, []);
  return { armed, enableSound };
}
