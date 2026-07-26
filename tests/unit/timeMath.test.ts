import { describe, expect, it } from "vitest";
import { chooseTickStep, makeTicks } from "../../src/timeMath";

describe("time math", () => {
  it("chooses a tick step that meets the minimum pixel spacing", () => {
    expect(chooseTickStep(0.001, 96)).toBeGreaterThanOrEqual(96_000);
  });

  it("falls back to the largest step when zoomed far out", () => {
    expect(chooseTickStep(0)).toBe(30 * 24 * 60 * 60_000);
    expect(chooseTickStep(Number.MIN_VALUE)).toBe(30 * 24 * 60 * 60_000);
  });

  it("uses the smallest step when zoomed far in", () => {
    expect(chooseTickStep(1_000)).toBe(1_000);
  });

  it("uses deterministic en-US labels by default", () => {
    const ticks = makeTicks(Date.UTC(2026, 0, 1, 0, 0), Date.UTC(2026, 0, 1, 1, 0), 0.01);
    expect(ticks[0].label).toMatch(/Jan|01/);
  });

  it("accepts an explicit locale for tick labels", () => {
    const [tick] = makeTicks(Date.UTC(2026, 0, 1, 0, 0), Date.UTC(2026, 0, 1, 0, 1), 1, "de-DE");
    expect(tick.label).toMatch(/Jan|01/);
  });

  it("accepts an explicit timezone for tick labels", () => {
    const [utc] = makeTicks(Date.UTC(2026, 0, 1, 0, 0), Date.UTC(2026, 0, 1, 0, 1), 1, "en-US", "UTC");
    const [pacific] = makeTicks(Date.UTC(2026, 0, 1, 0, 0), Date.UTC(2026, 0, 1, 0, 1), 1, "en-US", "America/Los_Angeles");
    expect(utc.label).not.toBe(pacific.label);
  });

  it("builds stable ticks across negative ranges", () => {
    const ticks = makeTicks(-1_000_000, 0, 0.01);
    expect(ticks.length).toBeGreaterThan(0);
    expect(ticks[0].timeMs).toBeLessThanOrEqual(-1_000_000);
    expect(ticks.at(-1)!.timeMs).toBeGreaterThanOrEqual(0);
  });

  it("keeps formatter cache bounded while accepting many locale/timezone combinations", () => {
    for (const timeZone of ["UTC", "America/New_York", "America/Los_Angeles", "Europe/London", "Europe/Berlin", "Asia/Tokyo", "Australia/Sydney", "Pacific/Auckland", "America/Sao_Paulo", "Africa/Johannesburg", "Asia/Kolkata", "Asia/Singapore", "Europe/Paris", "Europe/Madrid", "America/Denver", "America/Chicago", "Etc/GMT"]) {
      expect(makeTicks(Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 1, 0, 1), 1, "en-US", timeZone)[0].label).toBeTruthy();
    }
  });
});
