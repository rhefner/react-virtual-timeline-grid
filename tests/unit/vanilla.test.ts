// @vitest-environment jsdom

import { describe, expect, it } from "vitest";
import { createVirtualTimelineGrid } from "../../src/vanilla";

const rows = [
  { id: "row-1", label: "Worker 1" },
  { id: "row-2", label: "Worker 2" },
];

const initialStartMs = Date.UTC(2026, 0, 1, 0, 0, 0);

describe("vanilla timeline adapter", () => {
  it("mounts, updates, and destroys without leaving DOM behind", () => {
    const container = document.createElement("div");
    document.body.append(container);

    const handle = createVirtualTimelineGrid(container, {
      rows,
      events: [{ id: "event-1", rowId: "row-1", startMs: initialStartMs, endMs: initialStartMs + 60_000, title: "Deploy" }],
      initialStartMs,
      initialPxPerMs: 0.02,
    });

    expect(handle.element).toBe(container.firstElementChild);
    expect(container.querySelector(".vtg__row-header")?.textContent).toContain("Worker 1");
    expect(container.querySelector(".vtg__event")?.textContent).toBe("Deploy");

    handle.update({ events: [{ id: "event-2", rowId: "row-2", startMs: initialStartMs, endMs: initialStartMs + 120_000, title: "Backup" }] });

    expect(container.querySelector(".vtg__event")?.textContent).toBe("Backup");

    handle.update({ initialPxPerMs: undefined, rowHeight: undefined });

    const eventLeft = (container.querySelector(".vtg__event") as HTMLElement | null)?.style.left;
    expect(eventLeft).toBeTruthy();
    expect(eventLeft).not.toContain("NaN");

    handle.destroy();
    expect(container.childElementCount).toBe(0);
    container.remove();
  });
});
