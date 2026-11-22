const corners = ['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const;

export function standbyCorner(start: number, now: number) {
  return corners[Math.floor(Math.max(0, now - start) / 1_800_000) % corners.length];
}

export type CarouselOverride = { scheduled: boolean; cycle: number; visible: boolean };

export function carouselVisible(scheduled: boolean, cycle: number, override: CarouselOverride | undefined) {
  if (!override || override.scheduled !== scheduled || (!override.visible && override.cycle !== cycle)) return scheduled;
  return override.visible;
}
