import { describe, expect, it } from "vitest";
import { buildRowLayouts, clamp, getEventLayout, getOverlayEventLayout, getStackedEventLayout, getVisibleEvents, getVisibleEventsForRows, getVisibleRows, getVisibleRowsByLayout, getZoomedViewport, indexEventsByRow, viewportTimeRange } from "../../src/core";

const rows = Array.from({ length: 100 }, (_, index) => ({ id: `row-${index}` }));

describe("framework-agnostic timeline core", () => {
  it("computes the visible row window with overscan", () => {
    const visible = getVisibleRows(rows, 420, 210, 42, 2);
    expect(visible.firstRow).toBe(8);
    expect(visible.lastRow).toBe(17);
    expect(visible.rows.map((row) => row.id)).toEqual(rows.slice(8, 18).map((row) => row.id));
  });

  it("maps scroll offsets to visible time range", () => {
    expect(viewportTimeRange({ initialStartMs: 1_000, scrollLeft: 1_100, scrollTop: 0, width: 500, height: 200, pxPerMs: 0.5, originScrollLeft: 1_000 })).toEqual({ startMs: 1_200, endMs: 2_200 });
  });

  it("keeps time range math stable for collapsed viewport dimensions", () => {
    expect(viewportTimeRange({ initialStartMs: 1_000, scrollLeft: 900, scrollTop: 0, width: 0, height: 0, pxPerMs: 0.5, originScrollLeft: 1_000 })).toEqual({ startMs: 800, endMs: 802 });
    expect(viewportTimeRange({ initialStartMs: 1_000, scrollLeft: 0, scrollTop: 0, width: 250, height: 0, pxPerMs: 0.25, originScrollLeft: 1_000 })).toEqual({ startMs: -3_000, endMs: -2_000 });
    expect(viewportTimeRange({ initialStartMs: 1_000, scrollLeft: 900, scrollTop: 0, width: 0, height: 0, pxPerMs: 0, originScrollLeft: 1_000 })).toEqual({ startMs: 900, endMs: 901 });
  });

  it("keeps clamp output finite for invalid values", () => {
    expect(clamp(Number.NaN, 5, 10)).toBe(5);
    expect(clamp(7, 10, 5)).toBe(10);
    expect(clamp(Number.POSITIVE_INFINITY, 5, 10)).toBe(10);
  });

  it("keeps the anchor time stable while zooming", () => {
    const before = viewportTimeRange({ initialStartMs: 0, scrollLeft: 1_000, scrollTop: 0, width: 500, height: 200, pxPerMs: 1, originScrollLeft: 1_000 });
    const zoom = getZoomedViewport({ initialStartMs: 0, scrollLeft: 1_000, originScrollLeft: 1_000, anchorX: 250, oldPxPerMs: 1, nextPxPerMs: 2, minPxPerMs: 0.5, maxPxPerMs: 4 });
    const after = viewportTimeRange({ initialStartMs: 0, scrollLeft: zoom.scrollLeft, scrollTop: 0, width: 500, height: 200, pxPerMs: zoom.pxPerMs, originScrollLeft: 1_000 });
    expect(before.startMs + 250).toBe(after.startMs + 125);
  });

  it("clamps requested zoom while preserving the anchor time", () => {
    const maxZoom = getZoomedViewport({ initialStartMs: 0, scrollLeft: 1_100, originScrollLeft: 1_000, anchorX: 75, oldPxPerMs: 1, nextPxPerMs: 100, minPxPerMs: 0.5, maxPxPerMs: 4 });
    expect(maxZoom.pxPerMs).toBe(4);
    expect(maxZoom.scrollLeft).toBe(1_625);

    const minZoom = getZoomedViewport({ initialStartMs: 0, scrollLeft: 1_100, originScrollLeft: 1_000, anchorX: 75, oldPxPerMs: 1, nextPxPerMs: 0.01, minPxPerMs: 0.5, maxPxPerMs: 4 });
    expect(minZoom.pxPerMs).toBe(0.5);
    expect(minZoom.scrollLeft).toBe(1_012.5);
  });

  it("keeps zoom math finite when the previous scale is invalid", () => {
    const zoom = getZoomedViewport({ initialStartMs: 0, scrollLeft: 1_100, originScrollLeft: 1_000, anchorX: 50, oldPxPerMs: 0, nextPxPerMs: 2, minPxPerMs: 0.5, maxPxPerMs: 4 });
    expect(zoom).toEqual({ pxPerMs: 2, scrollLeft: 1_100 });
  });

  it("filters events by row and time", () => {
    const rowIndexById = new Map(rows.map((row, index) => [row.id, index]));
    const visible = getVisibleEvents([
      { id: "a", rowId: "row-1", startMs: 10, endMs: 20 },
      { id: "b", rowId: "row-2", startMs: 100, endMs: 120 },
      { id: "c", rowId: "row-20", startMs: 10, endMs: 20 },
    ], new Set(["row-1", "row-2"]), rowIndexById, 0, 50);
    expect(visible.events.map((event) => event.id)).toEqual(["a"]);
  });

  it("filters indexed row events without scanning unrelated rows", () => {
    const indexed = indexEventsByRow([
      { id: "a", rowId: "row-1", startMs: 10, endMs: 20 },
      { id: "b", rowId: "row-2", startMs: 100, endMs: 120 },
      { id: "c", rowId: "row-20", startMs: 10, endMs: 20 },
    ]);
    expect(getVisibleEventsForRows(rows.slice(1, 3), indexed, 0, 50).map((event) => event.id)).toEqual(["a"]);
  });

  it("handles empty row and event collections", () => {
    expect(getVisibleRows([], 0, 200, 42, 2)).toEqual({ firstRow: 0, lastRow: -1, rows: [] });
    expect(indexEventsByRow([]).size).toBe(0);
    expect(getVisibleEventsForRows([], indexEventsByRow([]), 0, 50)).toEqual([]);
  });

  it("lays out events in pixel space", () => {
    expect(getEventLayout({ id: "a", rowId: "row-1", startMs: 10, endMs: 20 }, 3, 0, 1_000, 2, 42)).toMatchObject({ left: 1_020, top: 132, width: 20, height: 30 });
  });

  it("keeps unstacked overlay event bars equal height across variable rows", () => {
    const event = { id: "a", rowId: "row-1", startMs: 10, endMs: 20 };
    expect(getOverlayEventLayout(event, { rowId: "row-1", top: 0, height: 42, laneCount: 1 }, 0, 1_000, 2, 24)).toMatchObject({ left: 1_020, top: 9, width: 20, height: 24 });
    expect(getOverlayEventLayout(event, { rowId: "row-1", top: 42, height: 56, laneCount: 1 }, 0, 1_000, 2, 24)).toMatchObject({ left: 1_020, top: 58, width: 20, height: 24 });
  });

  it("builds variable row heights and lanes for overlapping events", () => {
    const indexed = indexEventsByRow([
      { id: "a", rowId: "row-1", startMs: 10, endMs: 40 },
      { id: "b", rowId: "row-1", startMs: 20, endMs: 30 },
      { id: "c", rowId: "row-2", startMs: 100, endMs: 120 },
    ]);
    const layout = buildRowLayouts({ rows: rows.slice(0, 4), eventsByRow: indexed, getBaseHeight: () => 42, eventStacking: true, eventLaneHeight: 24, eventLaneGap: 4 });
    expect(layout.rowLayoutById.get("row-1")?.laneCount).toBe(2);
    expect(layout.rowLayoutById.get("row-1")?.height).toBeGreaterThan(42);
    expect(getVisibleRowsByLayout(rows.slice(0, 4), layout.rowTops, layout.rowHeights, 0, 50, 0).rows.map((row) => row.id)).toContain("row-1");
    expect(getStackedEventLayout({ id: "b", rowId: "row-1", startMs: 20, endMs: 30 }, layout.rowLayoutById.get("row-1")!, layout.eventLaneById.get("b"), 0, 1_000, 2, 24, 4).top).toBeGreaterThan(6);
  });

  it("normalizes reversed event durations for lane occupancy", () => {
    const indexed = indexEventsByRow([
      { id: "reversed", rowId: "row-0", startMs: 10, endMs: 5 },
      { id: "overlap", rowId: "row-0", startMs: 8, endMs: 12 },
      { id: "later", rowId: "row-0", startMs: 20, endMs: 30 },
    ]);
    const layout = buildRowLayouts({ rows: rows.slice(0, 1), eventsByRow: indexed, getBaseHeight: () => 42, eventStacking: true, eventLaneHeight: 24, eventLaneGap: 4 });
    expect(layout.eventLaneById.get("overlap")?.lane).toBe(0);
    expect(layout.eventLaneById.get("reversed")?.lane).toBe(1);
    expect(layout.eventLaneById.get("later")?.lane).toBe(0);
  });

  it("keeps stacked lane assignment deterministic when event timestamps are invalid", () => {
    const indexed = indexEventsByRow([
      { id: "invalid", rowId: "row-1", startMs: Number.NaN, endMs: Number.NaN },
      { id: "early", rowId: "row-1", startMs: 10, endMs: 20 },
      { id: "later", rowId: "row-1", startMs: 30, endMs: 40 },
    ]);
    const layout = buildRowLayouts({ rows: rows.slice(0, 2), eventsByRow: indexed, getBaseHeight: () => 42, eventStacking: true, eventLaneHeight: 24, eventLaneGap: 4 });
    expect(layout.eventLaneById.get("early")?.lane).toBe(0);
    expect(layout.eventLaneById.get("later")?.lane).toBe(0);
    expect(layout.eventLaneById.get("invalid")?.lane).toBe(1);
  });
});
