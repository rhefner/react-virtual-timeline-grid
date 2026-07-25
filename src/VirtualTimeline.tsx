import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./VirtualTimeline.css";
import { clamp, getEventLayout, getVisibleEvents, getVisibleRows, getZoomedViewport, viewportTimeRange } from "./core";
import { makeTicks } from "./timeMath";
import type { TimelineEvent, TimelineRow, TimelineRowColumn, TimelineViewport, TimelineZoomModifierKey, TimelineZoomModifierPredicate, VirtualTimelineProps } from "./types";

const HORIZONTAL_SPACE = 2_000_000;
const INITIAL_SCROLL_LEFT = HORIZONTAL_SPACE / 2;
interface Size { width: number; height: number }

function matchesZoomModifier(event: WheelEvent, modifier: TimelineZoomModifierKey | TimelineZoomModifierPredicate) {
  if (typeof modifier === "function") return modifier(event);
  switch (modifier) {
    case "ctrl": return event.ctrlKey;
    case "meta": return event.metaKey;
    case "alt": return event.altKey;
    case "shift": return event.shiftKey;
    case "none": return true;
    case "ctrlOrMeta":
    default: return event.ctrlKey || event.metaKey;
  }
}

function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const update = () => setSize({ width: node.clientWidth, height: node.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(node);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

function defaultColumns<Row extends TimelineRow>(renderRowHeader?: (row: Row) => React.ReactNode): TimelineRowColumn<Row>[] {
  return [{ id: "label", header: "Resources", width: 220, minWidth: 96, resizable: true, renderCell: (row) => renderRowHeader ? renderRowHeader(row) : row.label }];
}

export function VirtualTimeline<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent>({
  rows,
  events,
  initialStartMs,
  initialPxPerMs = 0.00012,
  minPxPerMs = 0.000002,
  maxPxPerMs = 0.08,
  rowHeight = 42,
  headerHeight = 44,
  rowHeaderWidth = 220,
  rowHeaderHidden = false,
  rowHeaderResizable = true,
  rowHeaderMinWidth = 96,
  rowHeaderMaxWidth = 640,
  rowColumns,
  onRowHeaderWidthChange,
  overscanRows = 8,
  zoomWheelModifier = "ctrlOrMeta",
  className,
  renderRowHeader,
  renderEvent,
  onViewportChange,
}: VirtualTimelineProps<Row, Event>) {
  const [scrollRef, size] = useElementSize<HTMLDivElement>();
  const rowHeaderRef = useRef<HTMLDivElement | null>(null);
  const timeHeaderRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(INITIAL_SCROLL_LEFT);
  const [pxPerMs, setPxPerMs] = useState(initialPxPerMs);
  const [measuredRowHeaderWidth, setMeasuredRowHeaderWidth] = useState(rowHeaderWidth);
  const rafRef = useRef<number | null>(null);
  const resizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const touchRef = useRef<{ pointers: Map<number, { x: number; y: number }>; startDistance: number; startPxPerMs: number; anchorX: number }>(
    { pointers: new Map(), startDistance: 0, startPxPerMs: initialPxPerMs, anchorX: 0 },
  );

  const columns = useMemo(() => (rowColumns?.length ? rowColumns : defaultColumns(renderRowHeader)).filter((column) => !column.hidden), [renderRowHeader, rowColumns]);
  const columnsNaturalWidth = columns.reduce((sum, column) => sum + (column.width ?? measuredRowHeaderWidth), 0);
  const effectiveRowHeaderWidth = rowHeaderHidden ? 0 : Math.max(measuredRowHeaderWidth, columnsNaturalWidth);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollLeft = INITIAL_SCROLL_LEFT;
  }, [scrollRef]);

  const { startMs: visibleStartMs, endMs: visibleEndMs } = viewportTimeRange({ initialStartMs, scrollLeft, scrollTop, width: size.width, height: size.height, pxPerMs, originScrollLeft: INITIAL_SCROLL_LEFT });
  const totalHeight = Math.max(rows.length * rowHeight, size.height + 1);
  const rowIndexById = useMemo(() => new Map(rows.map((row, index) => [row.id, index])), [rows]);
  const { firstRow, rows: visibleRows } = getVisibleRows(rows, scrollTop, size.height, rowHeight, overscanRows);
  const visibleRowIds = useMemo(() => new Set(visibleRows.map((row) => row.id)), [visibleRows]);
  const visibleEvents = useMemo(() => getVisibleEvents(events, visibleRowIds, rowIndexById, visibleStartMs, visibleEndMs).events, [events, rowIndexById, visibleEndMs, visibleRowIds, visibleStartMs]);
  const ticks = useMemo(() => makeTicks(visibleStartMs, visibleEndMs, pxPerMs), [visibleStartMs, visibleEndMs, pxPerMs]);
  const emitViewport = useCallback((viewport: TimelineViewport) => onViewportChange?.(viewport), [onViewportChange]);

  const syncScroll = useCallback(() => {
    const node = scrollRef.current;
    if (!node) return;
    const top = node.scrollTop;
    const left = node.scrollLeft;
    setScrollTop(top);
    setScrollLeft(left);
    if (rowHeaderRef.current) rowHeaderRef.current.scrollTop = top;
    if (timeHeaderRef.current) timeHeaderRef.current.scrollLeft = left;
    emitViewport({
      startMs: initialStartMs + (left - INITIAL_SCROLL_LEFT) / pxPerMs,
      endMs: initialStartMs + (left - INITIAL_SCROLL_LEFT + Math.max(1, node.clientWidth)) / pxPerMs,
      pxPerMs,
      scrollTop: top,
    });
  }, [emitViewport, initialStartMs, pxPerMs, scrollRef]);

  const onScroll = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      syncScroll();
    });
  }, [syncScroll]);

  const zoomToPxAt = useCallback((anchorX: number, nextPx: number) => {
    const node = scrollRef.current;
    if (!node) return;
    const next = getZoomedViewport({ initialStartMs, scrollLeft: node.scrollLeft, originScrollLeft: INITIAL_SCROLL_LEFT, anchorX, oldPxPerMs: pxPerMs, nextPxPerMs: nextPx, minPxPerMs, maxPxPerMs });
    if (next.pxPerMs === pxPerMs) return;
    setPxPerMs(next.pxPerMs);
    requestAnimationFrame(() => {
      node.scrollLeft = next.scrollLeft;
      syncScroll();
    });
  }, [initialStartMs, maxPxPerMs, minPxPerMs, pxPerMs, scrollRef, syncScroll]);

  const zoomAt = useCallback((anchorX: number, factor: number) => zoomToPxAt(anchorX, pxPerMs * factor), [pxPerMs, zoomToPxAt]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      if (!matchesZoomModifier(event, zoomWheelModifier)) return;
      event.preventDefault();
      const rect = node.getBoundingClientRect();
      zoomAt(event.clientX - rect.left, Math.exp(-event.deltaY * 0.002));
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [scrollRef, zoomAt, zoomWheelModifier]);

  const startResize = useCallback((event: React.PointerEvent) => {
    event.preventDefault();
    resizeRef.current = { startX: event.clientX, startWidth: effectiveRowHeaderWidth };
    event.currentTarget.setPointerCapture(event.pointerId);
  }, [effectiveRowHeaderWidth]);

  const moveResize = useCallback((event: React.PointerEvent) => {
    if (!resizeRef.current) return;
    const next = clamp(resizeRef.current.startWidth + event.clientX - resizeRef.current.startX, rowHeaderMinWidth, rowHeaderMaxWidth);
    setMeasuredRowHeaderWidth(next);
    onRowHeaderWidthChange?.(next);
  }, [onRowHeaderWidthChange, rowHeaderMaxWidth, rowHeaderMinWidth]);

  const stopResize = useCallback((event: React.PointerEvent) => {
    resizeRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }, []);

  const onTouchPointerDown = useCallback((event: PointerEvent) => {
    if (event.pointerType !== "touch") return;
    touchRef.current.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try {
      if (scrollRef.current && !scrollRef.current.hasPointerCapture(event.pointerId)) scrollRef.current.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic tests and some embedded webviews can dispatch touch-like pointer events
      // that are not active capture targets. Pinch tracking still works without capture.
    }
    if (touchRef.current.pointers.size === 2) {
      const points = [...touchRef.current.pointers.values()];
      const rect = scrollRef.current!.getBoundingClientRect();
      touchRef.current.startDistance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      touchRef.current.startPxPerMs = pxPerMs;
      touchRef.current.anchorX = (points[0].x + points[1].x) / 2 - rect.left;
    }
  }, [pxPerMs, scrollRef]);

  const onTouchPointerMove = useCallback((event: PointerEvent) => {
    if (event.pointerType !== "touch" || !touchRef.current.pointers.has(event.pointerId)) return;
    touchRef.current.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (touchRef.current.pointers.size !== 2 || touchRef.current.startDistance <= 0) return;
    event.preventDefault();
    const points = [...touchRef.current.pointers.values()];
    const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    zoomToPxAt(touchRef.current.anchorX, touchRef.current.startPxPerMs * (distance / touchRef.current.startDistance));
  }, [zoomToPxAt]);

  const onTouchPointerEnd = useCallback((event: PointerEvent) => {
    if (event.pointerType !== "touch") return;
    touchRef.current.pointers.delete(event.pointerId);
    if (touchRef.current.pointers.size < 2) touchRef.current.startDistance = 0;
    try {
      if (scrollRef.current?.hasPointerCapture(event.pointerId)) scrollRef.current.releasePointerCapture(event.pointerId);
    } catch {
      // See setPointerCapture note above.
    }
  }, [scrollRef]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.addEventListener("pointerdown", onTouchPointerDown);
    node.addEventListener("pointermove", onTouchPointerMove);
    node.addEventListener("pointerup", onTouchPointerEnd);
    node.addEventListener("pointercancel", onTouchPointerEnd);
    return () => {
      node.removeEventListener("pointerdown", onTouchPointerDown);
      node.removeEventListener("pointermove", onTouchPointerMove);
      node.removeEventListener("pointerup", onTouchPointerEnd);
      node.removeEventListener("pointercancel", onTouchPointerEnd);
    };
  }, [onTouchPointerDown, onTouchPointerEnd, onTouchPointerMove, scrollRef]);

  return (
    <div className={["vtg", rowHeaderHidden && "vtg--row-header-hidden", className].filter(Boolean).join(" ")} style={{ "--vtg-row-header-width": `${effectiveRowHeaderWidth}px`, "--vtg-header-height": `${headerHeight}px` } as React.CSSProperties}>
      <div className="vtg__corner" aria-hidden={rowHeaderHidden}>{rowHeaderHidden ? null : columns.map((column) => <div className="vtg__column-header" key={column.id} style={{ width: column.width ?? measuredRowHeaderWidth }}>{column.header ?? column.id}</div>)}</div>
      <div className="vtg__time-header" ref={timeHeaderRef}>
        <div style={{ width: HORIZONTAL_SPACE, height: headerHeight, position: "relative" }}>
          {ticks.map((tick) => <div className={["vtg__header-tick", tick.major && "vtg__header-tick--major"].filter(Boolean).join(" ")} key={tick.key} style={{ left: INITIAL_SCROLL_LEFT + (tick.timeMs - initialStartMs) * pxPerMs, height: headerHeight }}>{tick.label}</div>)}
        </div>
      </div>
      <div className="vtg__row-header-pane" ref={rowHeaderRef} aria-hidden={rowHeaderHidden}>
        <div style={{ height: totalHeight, position: "relative" }}>
          {visibleRows.map((row, i) => <div className={["vtg__row-header", row.className].filter(Boolean).join(" ")} key={row.id} style={{ top: (firstRow + i) * rowHeight, height: rowHeight }}>{columns.map((column) => <div className="vtg__row-cell" key={column.id} style={{ width: column.width ?? measuredRowHeaderWidth }}>{column.renderCell ? column.renderCell(row) : row.label}</div>)}</div>)}
        </div>
        {!rowHeaderHidden && rowHeaderResizable ? <div aria-label="Resize row header" className="vtg__row-resizer" role="separator" onPointerDown={startResize} onPointerMove={moveResize} onPointerUp={stopResize} onPointerCancel={stopResize} /> : null}
      </div>
      <div className="vtg__body-scroll" onScroll={onScroll} ref={scrollRef}>
        <div className="vtg__spacer" style={{ width: HORIZONTAL_SPACE, height: totalHeight }}>
          <div className="vtg__canvas" style={{ width: HORIZONTAL_SPACE, height: totalHeight }}>
            {rows.length === 0 ? <div className="vtg__empty">No rows</div> : null}
            {visibleRows.map((row, i) => <div className={["vtg__row", row.className].filter(Boolean).join(" ")} key={row.id} style={{ top: (firstRow + i) * rowHeight, height: rowHeight }} />)}
            {ticks.map((tick) => <div className={["vtg__tick", tick.major && "vtg__tick--major"].filter(Boolean).join(" ")} key={tick.key} style={{ left: INITIAL_SCROLL_LEFT + (tick.timeMs - initialStartMs) * pxPerMs, top: scrollTop, height: size.height }} />)}
            {visibleEvents.map((event) => {
              const rowIndex = rowIndexById.get(event.rowId);
              if (rowIndex == null) return null;
              const layout = getEventLayout(event, rowIndex, initialStartMs, INITIAL_SCROLL_LEFT, pxPerMs, rowHeight);
              return <div className={["vtg__event", event.className].filter(Boolean).join(" ")} key={event.id} style={{ ...layout, "--vtg-event": event.color } as React.CSSProperties} title={typeof event.title === "string" ? event.title : undefined}>{renderEvent ? renderEvent(event) : event.title}</div>;
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
