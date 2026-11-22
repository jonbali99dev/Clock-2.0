import { useEffect, useRef, useState } from 'react';
import { tones, tonePath } from './alarm-tones';
import type { AlarmTone } from './alarm-tones';

const choices = Object.keys(tones) as AlarmTone[];

export function AlarmSoundControl({ tone, change }: { tone: AlarmTone; change: (tone: AlarmTone) => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [notice, setNotice] = useState('');
  useEffect(() => { audio.current?.pause(); setNotice(''); }, [tone]);
  const select = (offset: number) => change(choices[(choices.indexOf(tone) + offset + choices.length) % choices.length]);
  return <fieldset className="sound-control">
    <legend>Alarm sound</legend>
    <button type="button" className="secondary-button" aria-label="Previous sound" onClick={() => select(-1)}>‹</button>
    <strong aria-live="polite">{tones[tone]}</strong>
    <button type="button" className="secondary-button" aria-label="Next sound" onClick={() => select(1)}>›</button>
    <button type="button" className="secondary-button" onClick={() => {
      const player = audio.current;
      if (!player) return;
      player.currentTime = 0;
      void player.play().catch(() => setNotice('Could not play the preview in this browser.'));
    }}>Preview sound</button>
    <audio ref={audio} src={tonePath(tone)} preload="none" />
    {notice && <small role="status">{notice}</small>}
  </fieldset>;
}
