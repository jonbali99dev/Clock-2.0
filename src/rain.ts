export type Rain = { peak: number; windows: { start: number; end: number }[] };

export function rainForecast(date: string, hourly?: { time?: unknown[]; precipitation_probability?: unknown[] }): Rain | null {
  const hours = new Map<number, number>();
  for (const [index, time] of (hourly?.time ?? []).entries()) {
    const probability = hourly?.precipitation_probability?.[index];
    if (typeof time !== 'string' || time.slice(0, 10) !== date ||
        typeof probability !== 'number' || !Number.isFinite(probability) || probability < 0 || probability > 100) continue;
    const hour = Number(time.slice(11, 13));
    if (/^\d\d$/.test(time.slice(11, 13)) && hour < 24) hours.set(hour, Math.max(hours.get(hour) ?? 0, Math.round(probability)));
  }
  if (!hours.size) return null;
  const peak = Math.max(...hours.values());
  if (!peak) return { peak, windows: [] };
  const threshold = Math.min(30, peak);
  const groups: { start: number; end: number; peak: number }[] = [];
  for (const [hour, probability] of [...hours.entries()].sort(([a], [b]) => a - b)) {
    if (probability < threshold) continue;
    const previous = groups[groups.length - 1];
    if (previous?.end === hour) {
      previous.end = hour + 1;
      previous.peak = Math.max(previous.peak, probability);
    } else groups.push({ start: hour, end: hour + 1, peak: probability });
  }
  return { peak, windows: groups.sort((a, b) => b.peak - a.peak).slice(0, 2)
    .sort((a, b) => a.start - b.start).map(({ start, end }) => ({ start, end })) };
}
