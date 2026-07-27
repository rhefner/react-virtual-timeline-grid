// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";
import { createVirtualTimelineGrid } from "../../src/vanilla";

const initialStartMs = Date.UTC(2026, 0, 1, 0, 0, 0);
const rows = [
  { id: "row-1", label: "Worker 1", height: 42, kind: "api" },
  { id: "row-2", label: "Worker 2", height: 44, kind: "db" },
];

function sizedContainer() {
  const container = document.createElement("div");
  document.body.append(container);
  return container;
}

function sizeScroll(container: HTMLElement) {
  const scroll = container.querySelector(".vtg__body-scroll") as HTMLElement;
  Object.defineProperty(scroll, "clientWidth", { configurable: true, value: 800 });
  Object.defineProperty(scroll, "clientHeight", { configurable: true, value: 300 });
  scroll.getBoundingClientRect = () => ({ left: 0, top: 0, right: 800, bottom: 300, width: 800, height: 300, x: 0, y: 0, toJSON: () => ({}) });
  return scroll;
}

describe("vanilla timeline adapter", () => {
  it("mounts, updates, and destroys without leaving DOM behind", () => {
    const container = sizedContainer();
    const handle = createVirtualTimelineGrid(container, {
      rows,
      events: [{ id: "event-1", rowId: "row-1", startMs: initialStartMs, endMs: initialStartMs + 60_000, title: "Deploy" }],
      initialStartMs,
      initialPxPerMs: 0.02,
    });

    expect(handle.element).toBe(container.firstElementChild);
    expect(container.querySelector(".vtg__body-scroll")?.getAttribute("role")).toBe("region");
    expect(container.querySelector(".vtg__body-scroll")?.getAttribute("aria-describedby")).toMatch(/^vtg-vanilla-instructions-/);
    expect(container.querySelector(".vtg__body-scroll")?.getAttribute("aria-keyshortcuts")).toContain("ArrowDown");
    expect(container.querySelector(".vtg__sr-only")?.textContent).toContain("Use arrow keys to pan");
    expect(container.querySelector(".vtg__body-scroll")?.hasAttribute("aria-rowcount")).toBe(false);
    expect(container.querySelector(".vtg__row")?.getAttribute("aria-labelledby")).toBe("vtg-vanilla-row-header-row-1");
    expect(container.querySelector(".vtg__row-header")?.textContent).toContain("Worker 1");
    expect(container.querySelector(".vtg__row-cell")?.getAttribute("role")).toBe("rowheader");
    expect(container.querySelector(".vtg__event")?.textContent).toBe("Deploy");
    expect(container.querySelector(".vtg__event")?.getAttribute("aria-label")).toBe("Deploy");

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

  it("keeps overlay events in the same row lane and supports keyboard pan/zoom", () => {
    const container = sizedContainer();
    const handle = createVirtualTimelineGrid(container, {
      rows,
      events: [
        { id: "event-a", rowId: "row-1", startMs: initialStartMs, endMs: initialStartMs + 60 * 60_000, title: "A" },
        { id: "event-b", rowId: "row-1", startMs: initialStartMs + 10 * 60_000, endMs: initialStartMs + 70 * 60_000, title: "B" },
      ],
      initialStartMs,
      initialPxPerMs: 0.001,
      eventStacking: "overlay",
    });
    const scroll = sizeScroll(container);
    handle.update({});

    const events = [...container.querySelectorAll(".vtg__event")] as HTMLElement[];
    expect(events).toHaveLength(2);
    expect(new Set(events.map((event) => event.style.top)).size).toBe(1);
    const before = { left: scroll.scrollLeft, top: scroll.scrollTop, width: Number.parseFloat(events[0].style.width) };

    scroll.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "ArrowDown" }));
    scroll.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "ArrowRight" }));
    expect(scroll.scrollTop).toBeGreaterThan(before.top);
    expect(scroll.scrollLeft).toBeGreaterThan(before.left);

    scroll.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "+" }));
    const zoomedWidth = Number.parseFloat((container.querySelector(".vtg__event") as HTMLElement).style.width);
    expect(zoomedWidth).toBeGreaterThan(before.width);

    handle.destroy();
    container.remove();
  });

  it("announces the vanilla empty state as status text", () => {
    const container = sizedContainer();
    const handle = createVirtualTimelineGrid(container, {
      rows: [],
      events: [],
      initialStartMs,
      emptyContent: "No rows available",
    });
    sizeScroll(container);
    handle.update({});

    const empty = container.querySelector(".vtg__empty");
    expect(empty?.getAttribute("role")).toBe("status");
    expect(empty?.getAttribute("aria-live")).toBe("polite");
    expect(empty?.textContent).toBe("No rows available");

    handle.destroy();
    container.remove();
  });

  it("keeps React-matched default zoom bounds when optional bounds are cleared", () => {
    const container = sizedContainer();
    const handle = createVirtualTimelineGrid(container, {
      rows,
      events: [{ id: "event-1", rowId: "row-1", startMs: initialStartMs, endMs: initialStartMs + 60_000, title: "Deploy" }],
      initialStartMs,
      initialPxPerMs: 0.079,
    });
    const scroll = sizeScroll(container);
    handle.update({ minPxPerMs: undefined, maxPxPerMs: undefined });

    const beforeWidth = Number.parseFloat((container.querySelector(".vtg__event") as HTMLElement).style.width);
    scroll.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "+" }));
    const zoomedWidth = Number.parseFloat((container.querySelector(".vtg__event") as HTMLElement).style.width);
    expect(zoomedWidth).toBeGreaterThan(beforeWidth);
    expect(zoomedWidth).toBeLessThanOrEqual(60_000 * 0.08);

    handle.destroy();
    container.remove();
  });

  it("mirrors React row-header-hidden styling state and default zoom bounds", () => {
    const container = sizedContainer();
    const handle = createVirtualTimelineGrid(container, {
      rows,
      events: [{ id: "event-1", rowId: "row-1", startMs: initialStartMs, endMs: initialStartMs + 60_000, title: "Deploy" }],
      initialStartMs,
      initialPxPerMs: 0.002,
      rowHeaderHidden: true,
    });
    const scroll = sizeScroll(container);
    handle.update({});

    expect(handle.element.classList.contains("vtg--row-header-hidden")).toBe(true);
    expect(container.querySelector(".vtg__row")?.getAttribute("aria-labelledby")).toBeNull();
    const beforeWidth = Number.parseFloat((container.querySelector(".vtg__event") as HTMLElement).style.width);
    scroll.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "+" }));
    expect(Number.parseFloat((container.querySelector(".vtg__event") as HTMLElement).style.width)).toBeGreaterThan(beforeWidth);

    handle.update({ rowHeaderHidden: false });
    expect(handle.element.classList.contains("vtg--row-header-hidden")).toBe(false);

    handle.destroy();
    container.remove();
  });

  it("matches React adapter features for columns, variable rows, stacked events, clicks, zoom, viewport, and theme", () => {
    const container = sizedContainer();
    const onCellClick = vi.fn();
    const onEventClick = vi.fn();
    const onViewportChange = vi.fn();
    const handle = createVirtualTimelineGrid(container, {
      rows,
      events: [
        { id: "event-a", rowId: "row-1", startMs: initialStartMs, endMs: initialStartMs + 60 * 60_000, title: "A", color: "red" },
        { id: "event-b", rowId: "row-1", startMs: initialStartMs + 10 * 60_000, endMs: initialStartMs + 70 * 60_000, title: "B" },
      ],
      initialStartMs,
      initialPxPerMs: 0.001,
      rowHeight: (row) => row.height ?? 42,
      eventStacking: "stack",
      rowColumns: [
        { id: "system", header: "System", width: 2, renderCell: (row) => String(row.label) },
        { id: "kind", header: "Kind", width: 1, renderCell: (row) => String(row.kind) },
      ],
      theme: { event: "rgb(1, 2, 3)", radius: "18px" },
      onCellClick,
      onEventClick,
      onViewportChange,
    });
    const scroll = sizeScroll(container);
    handle.update({});

    expect(container.querySelector(".vtg__corner")?.textContent).toContain("System");
    expect(container.querySelector(".vtg__corner")?.textContent).toContain("Kind");
    expect((handle.element as HTMLElement).style.getPropertyValue("--vtg-event")).toBe("rgb(1, 2, 3)");
    const rowHeight = Number.parseFloat((container.querySelector(".vtg__row") as HTMLElement).style.height);
    expect(rowHeight).toBeGreaterThan(42);
    const tops = [...container.querySelectorAll(".vtg__event")].map((event) => Number.parseFloat((event as HTMLElement).style.top));
    expect(new Set(tops).size).toBeGreaterThan(1);

    (container.querySelector(".vtg__event") as HTMLElement).dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 5, clientY: 5 }));
    expect(onEventClick).toHaveBeenCalledWith(expect.objectContaining({ id: "event-a" }), expect.any(MouseEvent));

    scroll.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 40, clientY: 20 }));
    expect(onCellClick).toHaveBeenCalledWith(expect.objectContaining({ row: rows[0], rowIndex: 0, event: expect.objectContaining({ id: "event-a" }) }));

    const beforeLeft = scroll.scrollLeft;
    scroll.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, ctrlKey: true, deltaY: -120, clientX: 200 }));
    expect(scroll.scrollLeft).not.toBe(beforeLeft);
    expect(onViewportChange).toHaveBeenCalled();
    expect(onViewportChange).toHaveBeenLastCalledWith(expect.objectContaining({ scrollLeft: scroll.scrollLeft }));

    handle.destroy();
    container.remove();
  });
});
