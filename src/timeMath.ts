import type { TimeTick } from "./types";

const STEPS = [
  1_000, 5_000, 15_000, 30_000,
  60_000, 5 * 60_000, 15 * 60_000, 30 * 60_000,
  60 * 60_000, 3 * 60 * 60_000, 6 * 60 * 60_000, 12 * 60 * 60_000,
  24 * 60 * 60_000, 7 * 24 * 60 * 60_000, 30 * 24 * 60 * 60_000,
];

const MAX_FORMATTER_CACHE_SIZE = 16;
const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(locale: string, timeZone: string) {
  const key = `${locale}|${timeZone}`;
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit", timeZone });
    if (formatterCache.size >= MAX_FORMATTER_CACHE_SIZE) formatterCache.delete(formatterCache.keys().next().value!);
    formatterCache.set(key, formatter);
  }
  return formatter;
}

export function chooseTickStep(pxPerMs: number, minTickPx = 96): number {
  for (const step of STEPS) if (step * pxPerMs >= minTickPx) return step;
  return STEPS[STEPS.length - 1];
}

export function makeTicks(startMs: number, endMs: number, pxPerMs: number, locale = "en-US", timeZone = "UTC"): TimeTick[] {
  const step = chooseTickStep(pxPerMs);
  const first = Math.floor(startMs / step) * step;
  const ticks: TimeTick[] = [];
  const fmt = getFormatter(locale, timeZone);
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
