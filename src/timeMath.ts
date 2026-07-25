import type { TimeTick } from "./types";

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function intersects(startA: number, endA: number, startB: number, endB: number): boolean {
  return startA <= endB && endA >= startB;
}

const STEPS = [
  1_000, 5_000, 15_000, 30_000,
  60_000, 5 * 60_000, 15 * 60_000, 30 * 60_000,
  60 * 60_000, 3 * 60 * 60_000, 6 * 60 * 60_000, 12 * 60 * 60_000,
  24 * 60 * 60_000, 7 * 24 * 60 * 60_000, 30 * 24 * 60 * 60_000,
];

export function chooseTickStep(pxPerMs: number, minTickPx = 96): number {
  for (const step of STEPS) if (step * pxPerMs >= minTickPx) return step;
  return STEPS[STEPS.length - 1];
}

export function makeTicks(startMs: number, endMs: number, pxPerMs: number, locale = "en-US", timeZone = "UTC"): TimeTick[] {
  const step = chooseTickStep(pxPerMs);
  const first = Math.floor(startMs / step) * step;
  const ticks: TimeTick[] = [];
  const fmt = new Intl.DateTimeFormat(locale, { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", timeZone });
  for (let t = first; t <= endMs + step; t += step) {
    ticks.push({
      key: String(t),
      timeMs: t,
      label: fmt.format(new Date(t)),
      major: new Date(t).getHours() === 0 || step >= 24 * 60 * 60_000,
    });
  }
  return ticks;
}
