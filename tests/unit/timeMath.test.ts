import { describe, expect, it } from "vitest";
import { chooseTickStep, makeTicks } from "../../src/timeMath";

describe("time math", () => {
  it("chooses a tick step that meets the minimum pixel spacing", () => {
    expect(chooseTickStep(0.001, 96)).toBeGreaterThanOrEqual(96_000);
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
});
