import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./VirtualTimeline.css";
import { clamp, intersects, makeTicks } from "./timeMath";
import type { TimelineEvent, TimelineRow, TimelineViewport, TimelineZoomModifierKey, TimelineZoomModifierPredicate, VirtualTimelineProps } from "./types";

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
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollLeft = INITIAL_SCROLL_LEFT;
  }, [scrollRef]);

  const visibleStartMs = initialStartMs + (scrollLeft - INITIAL_SCROLL_LEFT) / pxPerMs;
  const visibleEndMs = visibleStartMs + Math.max(1, size.width) / pxPerMs;
  const totalHeight = Math.max(rows.length * rowHeight, size.height + 1);
  const rowIndexById = useMemo(() => new Map(rows.map((row, index) => [row.id, index])), [rows]);
  const firstRow = clamp(Math.floor(scrollTop / rowHeight) - overscanRows, 0, Math.max(0, rows.length - 1));
  const lastRow = clamp(Math.ceil((scrollTop + Math.max(size.height, 1)) / rowHeight) + overscanRows, 0, Math.max(0, rows.length - 1));
  const visibleRows = rows.slice(firstRow, lastRow + 1);
  const visibleRowIds = useMemo(() => new Set(visibleRows.map((row) => row.id)), [visibleRows]);
  const visibleEvents = useMemo(() => events.filter((event) => visibleRowIds.has(event.rowId) && intersects(event.startMs, event.endMs, visibleStartMs, visibleEndMs)), [events, visibleRowIds, visibleStartMs, visibleEndMs]);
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

  const zoomAt = useCallback((anchorX: number, factor: number) => {
    const node = scrollRef.current;
    if (!node) return;
    const oldPx = pxPerMs;
    const nextPx = clamp(oldPx * factor, minPxPerMs, maxPxPerMs);
    if (nextPx === oldPx) return;
    const anchorTime = initialStartMs + (node.scrollLeft - INITIAL_SCROLL_LEFT + anchorX) / oldPx;
    const nextScrollLeft = INITIAL_SCROLL_LEFT + (anchorTime - initialStartMs) * nextPx - anchorX;
    setPxPerMs(nextPx);
    requestAnimationFrame(() => {
      node.scrollLeft = nextScrollLeft;
      syncScroll();
    });
  }, [initialStartMs, maxPxPerMs, minPxPerMs, pxPerMs, scrollRef, syncScroll]);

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

  return (
    <div className={["vtg", className].filter(Boolean).join(" ")} style={{ "--vtg-row-header-width": `${rowHeaderWidth}px`, "--vtg-header-height": `${headerHeight}px` } as React.CSSProperties}>
      <div className="vtg__corner">Resources</div>
      <div className="vtg__time-header" ref={timeHeaderRef}>
        <div style={{ width: HORIZONTAL_SPACE, height: headerHeight, position: "relative" }}>
          {ticks.map((tick) => <div className={["vtg__header-tick", tick.major && "vtg__header-tick--major"].filter(Boolean).join(" ")} key={tick.key} style={{ left: INITIAL_SCROLL_LEFT + (tick.timeMs - initialStartMs) * pxPerMs, height: headerHeight }}>{tick.label}</div>)}
        </div>
      </div>
      <div className="vtg__row-header-pane" ref={rowHeaderRef}>
        <div style={{ height: totalHeight, position: "relative" }}>
          {visibleRows.map((row, i) => <div className={["vtg__row-header", row.className].filter(Boolean).join(" ")} key={row.id} style={{ top: (firstRow + i) * rowHeight, height: rowHeight }}>{renderRowHeader ? renderRowHeader(row) : row.label}</div>)}
        </div>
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
              const left = INITIAL_SCROLL_LEFT + (event.startMs - initialStartMs) * pxPerMs;
              const width = Math.max(3, (event.endMs - event.startMs) * pxPerMs);
              return <div className={["vtg__event", event.className].filter(Boolean).join(" ")} key={event.id} style={{ left, top: rowIndex * rowHeight + 6, width, height: Math.max(18, rowHeight - 12), "--vtg-event": event.color } as React.CSSProperties} title={typeof event.title === "string" ? event.title : undefined}>{renderEvent ? renderEvent(event) : event.title}</div>;
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
