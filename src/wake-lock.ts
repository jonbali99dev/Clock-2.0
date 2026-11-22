import { useEffect, useRef, useState } from 'react';

type WakeStatus = 'waiting' | 'active' | 'unavailable';

export function useWakeLock() {
  const retry = useRef<() => void>(() => {});
  const [status, setStatus] = useState<WakeStatus>('waiting');

  useEffect(() => {
    if (!navigator.wakeLock) {
      setStatus('unavailable');
      return;
    }

    let lock: WakeLockSentinel | undefined;
    let stopped = false;
    let requesting = false;
    let timer = 0;
    let delay = 5000;

    const clearRetry = () => {
      window.clearTimeout(timer);
      timer = 0;
    };

    const retryLater = (backoff: number) => {
      clearRetry();
      if (!stopped && document.visibilityState === 'visible') timer = window.setTimeout(keepAwake, backoff);
    };

    async function keepAwake() {
      if (stopped || document.visibilityState !== 'visible' || requesting || (lock && !lock.released)) return;
      clearRetry();
      requesting = true;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (stopped || document.visibilityState !== 'visible') {
          await next.release();
          return;
        }
        lock = next;
        delay = 5000;
        setStatus('active');
        const released = () => {
          if (stopped || lock !== next) return;
          lock = undefined;
          setStatus('waiting');
          retryLater(250);
        };
        next.addEventListener('release', released, { once: true });
        if (next.released) released();
      } catch {
        if (!stopped && document.visibilityState === 'visible') {
          setStatus('unavailable');
          retryLater(delay);
          delay = Math.min(delay * 2, 60_000);
        }
      } finally { requesting = false; }
    }

    const visibilityChange = () => {
      if (document.visibilityState === 'visible') void keepAwake();
      else clearRetry();
    };

    retry.current = keepAwake;
    void keepAwake();
    document.addEventListener('visibilitychange', visibilityChange);
    document.addEventListener('fullscreenchange', keepAwake);
    window.addEventListener('pageshow', keepAwake);
    window.addEventListener('focus', keepAwake);
    return () => {
      stopped = true;
      clearRetry();
      document.removeEventListener('visibilitychange', visibilityChange);
      document.removeEventListener('fullscreenchange', keepAwake);
      window.removeEventListener('pageshow', keepAwake);
      window.removeEventListener('focus', keepAwake);
      void lock?.release().catch(() => {});
    };
  }, []);
  return { status, request: () => retry.current() };
}
