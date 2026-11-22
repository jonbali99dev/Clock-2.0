import { useEffect } from 'react';

export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let stopped = false;
    let requesting = false;
    async function keepAwake() {
      if (!navigator.wakeLock || document.visibilityState !== 'visible' || requesting || (lock && !lock.released)) return;
      requesting = true;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (stopped || document.visibilityState !== 'visible') await next.release();
        else lock = next;
      } catch {
        // The browser can reject wake lock when power saving is active.
      } finally {
        requesting = false;
      }
    }
    void keepAwake();
    document.addEventListener('visibilitychange', keepAwake);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', keepAwake);
      void lock?.release().catch(() => {});
    };
  }, []);
}
