import { useEffect, useRef } from 'react';

export function useWakeLock() {
  const retry = useRef<() => void>(() => {});
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let stopped = false;
    let requesting = false;
    let timer = 0;
    async function keepAwake() {
      if (!navigator.wakeLock || stopped || document.visibilityState !== 'visible' || requesting || (lock && !lock.released)) return;
      requesting = true;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (stopped || document.visibilityState !== 'visible') await next.release();
        else {
          lock = next;
          next.addEventListener('release', () => {
            if (!stopped && document.visibilityState === 'visible') timer = window.setTimeout(keepAwake, 6000);
          }, { once: true });
        }
      } catch { /* The operating system can deny wake lock. Retry on interaction or visibility change. */ }
      finally { requesting = false; }
    }
    retry.current = keepAwake;
    void keepAwake();
    document.addEventListener('visibilitychange', keepAwake);
    window.addEventListener('pageshow', keepAwake);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', keepAwake);
      window.removeEventListener('pageshow', keepAwake);
      void lock?.release().catch(() => {});
    };
  }, []);
  return () => retry.current();
}
