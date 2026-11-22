import type { Alarm } from './bedside';
import type { useAlarmSound } from './alarm-runtime';

export function AlarmOverlay({ alarm, sound, count = 1, test = false, stop, snooze }: {
  alarm: Alarm; sound: ReturnType<typeof useAlarmSound>; count?: number; test?: boolean;
  stop: () => void; snooze?: () => void;
}) {
  const blocked = sound.state === 'blocked';
  const canRetry = blocked || sound.state === 'error';
  const title = test ? 'Test alarm' : 'Alarm ringing';
  return <section className="alarm-overlay" role="alertdialog" aria-label={title} aria-modal={test ? undefined : true}>
    <div className="alarm-card">
      <span>{test ? 'Test alarm' : count > 1 ? `Alarm · ${count} ringing` : 'Alarm'}</span>
      <strong className="ringing-time">{alarm.time}</strong>
      <h2>{alarm.name || 'Alarm'}</h2>
      {canRetry && <p role="status">{blocked
        ? 'Automatic sound was blocked. Tap Play alarm to hear it.'
        : 'The alarm sound could not play. Check browser sound and the device audio output.'}</p>}
      <div className="alarm-actions">
        {canRetry && <button type="button" className="secondary-button" onClick={sound.retry}>Play alarm</button>}
        {snooze && alarm.snooze > 0 && <button type="button" className="secondary-button" onClick={snooze}>Snooze · {alarm.snooze} min</button>}
        <button type="button" className="button" autoFocus onClick={stop}>{test ? 'Stop test alarm' : 'Stop alarm'}</button>
      </div>
    </div>
  </section>;
}
