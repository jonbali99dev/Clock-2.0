import { useEffect, useRef, useState } from 'react';

type WakeStatus = 'waiting' | 'active' | 'fallback' | 'unavailable';

export function useWakeLock() {
  const retry = useRef<() => void>(() => {});
  const startVideo = useRef<() => void>(() => {});
  const interacted = useRef(false);
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<WakeStatus>('waiting');

  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let stopped = false;
    let requesting = false;
    let timer = 0;
    let delay = 5000;
    const player = video.current;
    let playing = false;

    function tryVideo() {
      if (!player || !interacted.current || stopped || document.visibilityState !== 'visible' ||
          (lock && !lock.released) || playing || !player.paused) return;
      playing = true;
      void player.play().then(() => {
        if (stopped || document.visibilityState !== 'visible' || (lock && !lock.released)) player.pause();
        else setStatus('fallback');
      }).catch(() => {
        if (!stopped && document.visibilityState === 'visible' && (!lock || lock.released)) setStatus('unavailable');
      }).finally(() => { playing = false; });
    }

    const clearRetry = () => {
      window.clearTimeout(timer);
      timer = 0;
    };

    const retryLater = (backoff: number) => {
      clearRetry();
      if (!stopped && document.visibilityState === 'visible') timer = window.setTimeout(() => {
        timer = 0;
        void keepAwake();
      }, backoff);
    };

    async function keepAwake() {
      if (stopped || document.visibilityState !== 'visible' || requesting || (lock && !lock.released)) return;
      if (!navigator.wakeLock) {
        if (!player || player.paused) setStatus('unavailable');
        tryVideo();
        return;
      }
      clearRetry();
      requesting = true;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (stopped || document.visibilityState !== 'visible') {
          await next.release();
          return;
        }
        lock = next;
        player?.pause();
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
          if (!player || player.paused) setStatus('unavailable');
          tryVideo();
          retryLater(delay);
          delay = Math.min(delay * 2, 60_000);
        }
      } finally { requesting = false; }
    }

    const visibilityChange = () => {
      if (document.visibilityState === 'visible') void keepAwake();
      else {
        clearRetry();
        player?.pause();
      }
    };

    retry.current = () => { if (!timer) void keepAwake(); };
    startVideo.current = tryVideo;
    void keepAwake();
    document.addEventListener('visibilitychange', visibilityChange);
    document.addEventListener('fullscreenchange', keepAwake);
    window.addEventListener('pageshow', keepAwake);
    window.addEventListener('focus', keepAwake);
    return () => {
      stopped = true;
      clearRetry();
      player?.pause();
      document.removeEventListener('visibilitychange', visibilityChange);
      document.removeEventListener('fullscreenchange', keepAwake);
      window.removeEventListener('pageshow', keepAwake);
      window.removeEventListener('focus', keepAwake);
      void lock?.release().catch(() => {});
    };
  }, []);
  return { video, status, request: () => {
    interacted.current = true;
    if (status === 'unavailable') startVideo.current();
    retry.current();
  } };
}
