import type { FlightDirection } from './flights';

export const defaultFlightSample = {
  callsign: 'QFA123', type: 'B738', altitude: 7600, distance: 1.2, relative: 15,
  from: 'Sydney', to: 'Melbourne', direction: 'departure' as FlightDirection | '',
};

export type FlightSample = typeof defaultFlightSample;

export function FlightPreviewControls({ sample, change }: {
  sample: FlightSample; change: (patch: Partial<FlightSample>) => void;
}) {
  return <fieldset className="flight-preview-controls">
    <legend>Sample flight</legend>
    <label className="name-field">Pass stage
      <select value={sample.relative} onChange={event => change({ relative: Number(event.target.value) })}>
        <option value={15}>Approaching</option>
        <option value={0}>Passing overhead</option>
        <option value={-30}>Recently overhead</option>
      </select>
    </label>
    <label className="name-field">Flight direction
      <select value={sample.direction} onChange={event => change({ direction: event.target.value as FlightSample['direction'] })}>
        <option value="departure">Leaving origin</option>
        <option value="arrival">Arriving at destination</option>
        <option value="">Show both endpoints</option>
      </select>
    </label>
    <div className="photo-options">
      <label className="name-field">Callsign
        <input value={sample.callsign} maxLength={18} onChange={event => change({ callsign: event.target.value.toUpperCase() })} />
      </label>
      <label className="name-field">Aircraft code
        <input value={sample.type} maxLength={18} onChange={event => change({ type: event.target.value.toUpperCase() })} />
      </label>
      <label className="name-field">Origin
        <input value={sample.from} maxLength={40} onChange={event => change({ from: event.target.value })} />
      </label>
      <label className="name-field">Destination
        <input value={sample.to} maxLength={40} onChange={event => change({ to: event.target.value })} />
      </label>
    </div>
    <label className="range"><span>Sample altitude <span>{sample.altitude.toLocaleString()} m</span></span>
      <input type="range" aria-label="Sample altitude" min={0} max={15000} step={100} value={sample.altitude}
        onChange={event => change({ altitude: Number(event.target.value) })} />
    </label>
    <label className="range"><span>Sample closest pass <span>{sample.distance.toFixed(1)} km</span></span>
      <input type="range" aria-label="Sample closest pass" min={0} max={10} step={0.1} value={sample.distance}
        onChange={event => change({ distance: Number(event.target.value) })} />
    </label>
    <small>Choose which fields appear in Overhead flights settings.</small>
  </fieldset>;
}
