const corners = ['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const;

export function standbyCorner(start: number, now: number) {
  return corners[Math.floor(Math.max(0, now - start) / 1_800_000) % corners.length];
}
