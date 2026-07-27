"use client";

import { forwardRef, memo, useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type ReactElement, type Ref, type RefObject, type PointerEvent as ReactPointerEvent } from "react";
import "./VirtualTimeline.css";
import { buildRowLayouts, clamp, getOverlayEventLayout, getStackedEventLayout, getVisibleEventsForRows, getVisibleRowsByLayout, getZoomedViewport, indexEventsByRow, viewportTimeRange } from "./core";
import { makeTicks } from "./timeMath";
import type { TimelineEvent, TimelineRow, TimelineRowColumn, TimelineThemeTokens, TimelineViewport, TimelineZoomModifierKey, TimelineZoomModifierPredicate, VirtualTimelineHandle, VirtualTimelineProps } from "./types";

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

function useDragPan(enabled: boolean, scrollRef: RefObject<HTMLDivElement | null>, applyHeaderTransforms: (top: number, left: number) => void, syncScroll: () => void) {
  const panRef = useRef<{ pointerId: number; startX: number; startY: number; startLeft: number; startTop: number; dragged: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!enabled || event.button !== 0 || event.pointerType === "touch" || (event.target as HTMLElement).closest(".vtg__event")) return;
    const node = scrollRef.current;
    if (!node) return;
    panRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, startLeft: node.scrollLeft, startTop: node.scrollTop, dragged: false };
    try { node.setPointerCapture(event.pointerId); } catch { /* capture can fail in synthetic/browser-embed events */ }
    const onMove = (moveEvent: PointerEvent) => {
      const pan = panRef.current;
      if (!pan || pan.pointerId !== moveEvent.pointerId) return;
      const dx = moveEvent.clientX - pan.startX;
      const dy = moveEvent.clientY - pan.startY;
      if (Math.abs(dx) + Math.abs(dy) > 3) pan.dragged = true;
      moveEvent.preventDefault();
      node.scrollLeft = pan.startLeft - dx;
      node.scrollTop = pan.startTop - dy;
      applyHeaderTransforms(node.scrollTop, node.scrollLeft);
      syncScroll();
    };
    const onUp = (upEvent: PointerEvent) => {
      if (panRef.current?.dragged) suppressClickRef.current = true;
      panRef.current = null;
      try { if (node.hasPointerCapture(upEvent.pointerId)) node.releasePointerCapture(upEvent.pointerId); } catch { /* see setPointerCapture note */ }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }, [applyHeaderTransforms, enabled, scrollRef, syncScroll]);
  const takeSuppressClick = useCallback(() => {
    const suppressed = suppressClickRef.current;
    suppressClickRef.current = false;
    return suppressed;
  }, []);
  return { onPointerDown, takeSuppressClick };
}

function defaultColumns<Row extends TimelineRow>(renderRowHeader?: (row: Row) => React.ReactNode): TimelineRowColumn<Row>[] {
  return [{ id: "label", header: "Resources", width: 220, minWidth: 96, resizable: true, renderCell: (row) => renderRowHeader ? renderRowHeader(row) : row.label }];
}

const themeVarNames: Record<keyof TimelineThemeTokens, string> = {
  bg: "--vtg-bg",
  panel: "--vtg-panel",
  line: "--vtg-line",
  lineStrong: "--vtg-line-strong",
  text: "--vtg-text",
  muted: "--vtg-muted",
  event: "--vtg-event",
  eventText: "--vtg-event-text",
  radius: "--vtg-radius",
  font: "--vtg-font",
};

function themeToStyle(theme?: Partial<TimelineThemeTokens>): React.CSSProperties {
  if (!theme) return {};
  return Object.fromEntries(Object.entries(theme).map(([key, value]) => [themeVarNames[key as keyof TimelineThemeTokens], value])) as React.CSSProperties;
}

interface EventItemProps<Event extends TimelineEvent> {
  event: Event;
  layout: { left: number; top: number; width: number; height: number };
  renderEvent?: (event: Event) => React.ReactNode;
}

function EventItemBase<Event extends TimelineEvent>({ event, layout, renderEvent }: EventItemProps<Event>) {
  return <button aria-label={typeof event.title === "string" ? event.title : event.id} className={["vtg__event", event.className].filter(Boolean).join(" ")} data-event-id={event.id} style={{ ...layout, "--vtg-event": event.color } as React.CSSProperties} title={typeof event.title === "string" ? event.title : undefined} type="button">{renderEvent ? renderEvent(event) : event.title}</button>;
}

const EventItem = memo(EventItemBase) as typeof EventItemBase;

function VirtualTimelineBase<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent>({ rows, events, initialStartMs, initialPxPerMs = 0.00012, minPxPerMs = 0.000002, maxPxPerMs = 0.08, rowHeight = 42, eventStacking = "overlay", eventLaneHeight = 24, eventLaneGap = 4, headerHeight = 44, rowHeaderWidth = 220, rowHeaderHidden = false, rowHeaderResizable = true, rowHeaderMinWidth = 96, rowHeaderMaxWidth = 640, rowHeaderResizeStep = 16, rowColumns, onRowHeaderWidthChange, overscanRows = 8, zoomWheelModifier = "ctrlOrMeta", dragPan = true, locale = "en-US", timeZone = "UTC", theme, height, style, ariaLabel = "Virtual timeline grid", emptyContent = "No rows", className, renderRowHeader, renderEvent, onCellClick, onEventClick, onViewportChange }: VirtualTimelineProps<Row, Event>, ref: Ref<VirtualTimelineHandle>) {
  const [scrollRef, size] = useElementSize<HTMLDivElement>();
  const instructionsId = useId();
  const rowHeaderPaneId = useId();
  const rowHeaderInnerRef = useRef<HTMLDivElement | null>(null);
  const timeHeaderInnerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(INITIAL_SCROLL_LEFT);
  const [pxPerMs, setPxPerMs] = useState(initialPxPerMs);
  const [measuredRowHeaderWidth, setMeasuredRowHeaderWidth] = useState(rowHeaderWidth);
  const [isResizingRowHeader, setIsResizingRowHeader] = useState(false);
  const [hasUserResizedRowHeader, setHasUserResizedRowHeader] = useState(false);
  const rafRef = useRef<number | null>(null);
  const zoomRafRef = useRef<number | null>(null);
  const resizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const touchRef = useRef<{ pointers: Map<number, { x: number; y: number }>; startDistance: number; startPxPerMs: number; anchorTimeMs: number }>(
    { pointers: new Map(), startDistance: 0, startPxPerMs: initialPxPerMs, anchorTimeMs: initialStartMs },
  );
  const columns = useMemo(() => (rowColumns?.length ? rowColumns : defaultColumns(renderRowHeader)).filter((column) => !column.hidden), [renderRowHeader, rowColumns]);
  const columnsNaturalWidth = columns.reduce((sum, column) => sum + (column.width ?? measuredRowHeaderWidth), 0);
  const effectiveRowHeaderWidth = rowHeaderHidden ? 0 : hasUserResizedRowHeader ? measuredRowHeaderWidth : Math.max(measuredRowHeaderWidth, columnsNaturalWidth);
  const { startMs: visibleStartMs, endMs: visibleEndMs } = viewportTimeRange({ initialStartMs, scrollLeft, scrollTop, width: size.width, height: size.height, pxPerMs, originScrollLeft: INITIAL_SCROLL_LEFT });
  const eventsByRow = useMemo(() => indexEventsByRow(events), [events]);
  const getBaseRowHeight = useCallback((row: Row, index: number) => Math.max(24, typeof rowHeight === "function" ? rowHeight(row, index) : row.height ?? rowHeight), [rowHeight]);
  const rowLayouts = useMemo(() => buildRowLayouts({ rows, eventsByRow, getBaseHeight: getBaseRowHeight, eventStacking: eventStacking === "stack", eventLaneHeight, eventLaneGap }), [eventLaneGap, eventLaneHeight, eventStacking, eventsByRow, getBaseRowHeight, rows]);
  const keyboardRowStep = typeof rowHeight === "number" ? rowHeight : 42;
  const totalHeight = Math.max(rowLayouts.totalHeight, size.height + 1);
  const { firstRow, rows: visibleRows } = getVisibleRowsByLayout(rows, rowLayouts.rowTops, rowLayouts.rowHeights, scrollTop, size.height, overscanRows);
  const visibleEvents = useMemo(() => getVisibleEventsForRows(visibleRows, eventsByRow, visibleStartMs, visibleEndMs), [eventsByRow, visibleEndMs, visibleRows, visibleStartMs]);
  const visibleEventsByRow = useMemo(() => indexEventsByRow(visibleEvents), [visibleEvents]);
  const ticks = useMemo(() => makeTicks(visibleStartMs, visibleEndMs, pxPerMs, locale, timeZone), [locale, timeZone, visibleStartMs, visibleEndMs, pxPerMs]);
  const emitViewport = useCallback((viewport: TimelineViewport) => onViewportChange?.(viewport), [onViewportChange]);
  useEffect(() => () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    if (zoomRafRef.current !== null) cancelAnimationFrame(zoomRafRef.current);
  }, []);
  useEffect(() => {
    if (!hasUserResizedRowHeader) setMeasuredRowHeaderWidth(rowHeaderWidth);
  }, [hasUserResizedRowHeader, rowHeaderWidth]);
  const setRowHeaderWidth = useCallback((width: number) => {
    const next = clamp(width, rowHeaderMinWidth, rowHeaderMaxWidth);
    setMeasuredRowHeaderWidth(next);
    onRowHeaderWidthChange?.(next);
  }, [onRowHeaderWidthChange, rowHeaderMaxWidth, rowHeaderMinWidth]);
  const applyHeaderTransforms = useCallback((top: number, left: number) => {
    if (rowHeaderInnerRef.current) rowHeaderInnerRef.current.style.transform = `translate3d(0, ${-top}px, 0)`;
    if (timeHeaderInnerRef.current) timeHeaderInnerRef.current.style.transform = `translate3d(${-left}px, 0, 0)`;
  }, []);
  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollLeft = INITIAL_SCROLL_LEFT;
    applyHeaderTransforms(node.scrollTop, INITIAL_SCROLL_LEFT);
  }, [applyHeaderTransforms, scrollRef]);
  const syncScroll = useCallback((nextPxPerMs = pxPerMs) => {
    const node = scrollRef.current;
    if (!node) return;
    const top = node.scrollTop;
    const left = node.scrollLeft;
    applyHeaderTransforms(top, left);
    setScrollTop(top);
    setScrollLeft(left);
    emitViewport({
      startMs: initialStartMs + (left - INITIAL_SCROLL_LEFT) / nextPxPerMs,
      endMs: initialStartMs + (left - INITIAL_SCROLL_LEFT + Math.max(1, node.clientWidth)) / nextPxPerMs,
      pxPerMs: nextPxPerMs,
      scrollTop: top,
      scrollLeft: left,
    });
  }, [applyHeaderTransforms, emitViewport, initialStartMs, pxPerMs, scrollRef]);
  const onScroll = useCallback(() => {
    const node = scrollRef.current;
    if (node) applyHeaderTransforms(node.scrollTop, node.scrollLeft);
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => { rafRef.current = null; syncScroll(); });
  }, [applyHeaderTransforms, scrollRef, syncScroll]);
  const zoomToPxAt = useCallback((anchorX: number, nextPx: number) => {
    const node = scrollRef.current;
    if (!node) return;
    const next = getZoomedViewport({ initialStartMs, scrollLeft: node.scrollLeft, originScrollLeft: INITIAL_SCROLL_LEFT, anchorX, oldPxPerMs: pxPerMs, nextPxPerMs: nextPx, minPxPerMs, maxPxPerMs });
    if (next.pxPerMs === pxPerMs) return;
    setPxPerMs(next.pxPerMs);
    if (zoomRafRef.current !== null) cancelAnimationFrame(zoomRafRef.current);
    zoomRafRef.current = requestAnimationFrame(() => {
      zoomRafRef.current = null;
      node.scrollLeft = next.scrollLeft;
      syncScroll(next.pxPerMs);
    });
  }, [initialStartMs, maxPxPerMs, minPxPerMs, pxPerMs, scrollRef, syncScroll]);
  const zoomAt = useCallback((anchorX: number, factor: number) => zoomToPxAt(anchorX, pxPerMs * factor), [pxPerMs, zoomToPxAt]);
  const getViewport = useCallback((): TimelineViewport | null => {
    const node = scrollRef.current;
    return node ? { startMs: initialStartMs + (node.scrollLeft - INITIAL_SCROLL_LEFT) / pxPerMs, endMs: initialStartMs + (node.scrollLeft - INITIAL_SCROLL_LEFT + Math.max(1, node.clientWidth)) / pxPerMs, pxPerMs, scrollTop: node.scrollTop, scrollLeft: node.scrollLeft } : null;
  }, [initialStartMs, pxPerMs, scrollRef]);
  useImperativeHandle(ref, () => ({ zoomIn: (options = {}) => zoomAt(options.anchorX ?? (scrollRef.current?.clientWidth ?? 0) / 2, 1.22), zoomOut: (options = {}) => zoomAt(options.anchorX ?? (scrollRef.current?.clientWidth ?? 0) / 2, 1 / 1.22), zoomToPxPerMs: (nextPxPerMs, options = {}) => zoomToPxAt(options.anchorX ?? (scrollRef.current?.clientWidth ?? 0) / 2, nextPxPerMs), getViewport }), [getViewport, scrollRef, zoomAt, zoomToPxAt]);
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
    event.stopPropagation();
    resizeRef.current = { startX: event.clientX, startWidth: effectiveRowHeaderWidth };
    setHasUserResizedRowHeader(true);
    setIsResizingRowHeader(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Touch/webview fallback uses window pointer listeners below.
    }
    const onMove = (moveEvent: PointerEvent) => {
      if (!resizeRef.current) return;
      moveEvent.preventDefault();
      setRowHeaderWidth(resizeRef.current.startWidth + moveEvent.clientX - resizeRef.current.startX);
    };
    const onUp = () => {
      resizeRef.current = null;
      setIsResizingRowHeader(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }, [effectiveRowHeaderWidth, setRowHeaderWidth]);
  const onResizeKeyDown = useCallback((event: React.KeyboardEvent) => {
    if (!rowHeaderResizable || rowHeaderHidden) return;
    const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (direction) {
      event.preventDefault();
      setHasUserResizedRowHeader(true);
      setRowHeaderWidth(effectiveRowHeaderWidth + direction * rowHeaderResizeStep);
      return;
    }
    if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setHasUserResizedRowHeader(true);
      setRowHeaderWidth(event.key === "Home" ? rowHeaderMinWidth : rowHeaderMaxWidth);
    }
  }, [effectiveRowHeaderWidth, rowHeaderHidden, rowHeaderMaxWidth, rowHeaderMinWidth, rowHeaderResizable, rowHeaderResizeStep, setRowHeaderWidth]);
  const onBodyKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    const node = scrollRef.current;
    if (!node) return;
    const panStep = event.shiftKey ? 240 : 80;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      node.scrollTop += event.key === "ArrowDown" ? keyboardRowStep : -keyboardRowStep;
      syncScroll();
      return;
    }
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      node.scrollLeft += event.key === "ArrowRight" ? panStep : -panStep;
      syncScroll();
      return;
    }
    if (event.key === "PageDown" || event.key === "PageUp") {
      event.preventDefault();
      node.scrollTop += event.key === "PageDown" ? Math.max(keyboardRowStep, node.clientHeight - keyboardRowStep) : -Math.max(keyboardRowStep, node.clientHeight - keyboardRowStep);
      syncScroll();
      return;
    }
    if (event.key === "+" || event.key === "=" || event.key === "-") {
      event.preventDefault();
      zoomAt(node.clientWidth / 2, event.key === "-" ? 0.82 : 1.22);
    }
  }, [keyboardRowStep, scrollRef, syncScroll, zoomAt]);
  const { onPointerDown: onBodyPointerDown, takeSuppressClick } = useDragPan(dragPan, scrollRef, applyHeaderTransforms, syncScroll);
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
      const midpointX = (points[0].x + points[1].x) / 2 - rect.left;
      touchRef.current.startDistance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      touchRef.current.startPxPerMs = pxPerMs;
      touchRef.current.anchorTimeMs = initialStartMs + (scrollRef.current!.scrollLeft - INITIAL_SCROLL_LEFT + midpointX) / pxPerMs;
    }
  }, [initialStartMs, pxPerMs, scrollRef]);
  const onTouchPointerMove = useCallback((event: PointerEvent) => {
    if (event.pointerType !== "touch" || !touchRef.current.pointers.has(event.pointerId)) return;
    touchRef.current.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (touchRef.current.pointers.size !== 2 || touchRef.current.startDistance <= 0) return;
    event.preventDefault();
    const points = [...touchRef.current.pointers.values()];
    const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    const nextPxPerMs = clamp(touchRef.current.startPxPerMs * (distance / touchRef.current.startDistance), minPxPerMs, maxPxPerMs);
    const node = scrollRef.current;
    if (!node || nextPxPerMs === pxPerMs) return;
    node.style.touchAction = "none";
    const rect = node.getBoundingClientRect();
    const midpointX = (points[0].x + points[1].x) / 2 - rect.left;
    const nextScrollLeft = INITIAL_SCROLL_LEFT + (touchRef.current.anchorTimeMs - initialStartMs) * nextPxPerMs - midpointX;
    setPxPerMs(nextPxPerMs);
    node.scrollLeft = nextScrollLeft;
    applyHeaderTransforms(node.scrollTop, nextScrollLeft);
    if (zoomRafRef.current !== null) cancelAnimationFrame(zoomRafRef.current);
    zoomRafRef.current = requestAnimationFrame(() => {
      zoomRafRef.current = null;
      syncScroll(nextPxPerMs);
    });
  }, [applyHeaderTransforms, initialStartMs, maxPxPerMs, minPxPerMs, pxPerMs, scrollRef, syncScroll]);
  const onTouchPointerEnd = useCallback((event: PointerEvent) => {
    if (event.pointerType !== "touch") return;
    touchRef.current.pointers.delete(event.pointerId);
    if (touchRef.current.pointers.size < 2) touchRef.current.startDistance = 0;
    if (touchRef.current.pointers.size < 2 && scrollRef.current) scrollRef.current.style.touchAction = "pan-x pan-y";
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
    window.addEventListener("pointermove", onTouchPointerMove, { passive: false });
    window.addEventListener("pointerup", onTouchPointerEnd);
    window.addEventListener("pointercancel", onTouchPointerEnd);
    return () => {
      node.removeEventListener("pointerdown", onTouchPointerDown);
      window.removeEventListener("pointermove", onTouchPointerMove);
      window.removeEventListener("pointerup", onTouchPointerEnd);
      window.removeEventListener("pointercancel", onTouchPointerEnd);
      node.style.touchAction = "pan-x pan-y";
    };
  }, [onTouchPointerDown, onTouchPointerEnd, onTouchPointerMove, scrollRef]);
  const onBodyClick = useCallback((nativeEvent: React.MouseEvent<HTMLDivElement>) => {
    if (takeSuppressClick()) return;
    if (!onCellClick && !onEventClick) return;
    const node = scrollRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const eventId = (nativeEvent.target as HTMLElement).closest<HTMLElement>(".vtg__event")?.dataset.eventId;
    const clickedEvent = eventId ? events.find((event) => event.id === eventId) : undefined;
    if (clickedEvent) onEventClick?.(clickedEvent, nativeEvent);
    const y = node.scrollTop + nativeEvent.clientY - rect.top;
    const rowIndex = clickedEvent ? rows.findIndex((row) => row.id === clickedEvent.rowId) : rowLayouts.rowTops.findIndex((top, index) => y >= top && y < top + rowLayouts.rowHeights[index]);
    const row = rows[rowIndex];
    if (!row) return;
    onCellClick?.({ row, rowIndex, event: clickedEvent, nativeEvent, timeMs: initialStartMs + (node.scrollLeft - INITIAL_SCROLL_LEFT + nativeEvent.clientX - rect.left) / pxPerMs });
  }, [events, initialStartMs, onCellClick, onEventClick, pxPerMs, rowLayouts.rowHeights, rowLayouts.rowTops, rows, scrollRef, takeSuppressClick]);
  return (
    <div aria-label={ariaLabel} className={["vtg", rowHeaderHidden && "vtg--row-header-hidden", className].filter(Boolean).join(" ")} role="region" style={{ ...style, ...(height != null ? { height } : {}), ...themeToStyle(theme), "--vtg-row-header-width": `${effectiveRowHeaderWidth}px`, "--vtg-header-height": `${headerHeight}px` } as React.CSSProperties}>
      <div className="vtg__sr-only" id={instructionsId}>Use arrow keys to pan the timeline, Page Up and Page Down to scroll rows by page, and plus or minus to zoom around the center.</div>
      <div className="vtg__corner" aria-hidden={rowHeaderHidden} aria-label="Row header columns" role={rowHeaderHidden ? undefined : "row"}>{rowHeaderHidden ? null : columns.map((column) => <div className="vtg__column-header" key={column.id} role="columnheader" style={{ width: column.width ?? measuredRowHeaderWidth }}>{column.header ?? column.id}</div>)}</div>
      <div className="vtg__time-header" aria-label="Timeline time axis" role="region">
        <div ref={timeHeaderInnerRef} style={{ width: HORIZONTAL_SPACE, height: headerHeight, position: "relative" }}>
          {ticks.map((tick) => <div aria-hidden="true" className={["vtg__header-tick", tick.major && "vtg__header-tick--major"].filter(Boolean).join(" ")} key={tick.key} style={{ left: INITIAL_SCROLL_LEFT + (tick.timeMs - initialStartMs) * pxPerMs, height: headerHeight }}>{tick.label}</div>)}
        </div>
      </div>
      <div className={["vtg__row-header-pane", isResizingRowHeader && "vtg__row-header-pane--resizing"].filter(Boolean).join(" ")} aria-hidden={rowHeaderHidden} aria-label="Timeline row headers" id={rowHeaderPaneId} role="region">
        <div className="vtg__row-header-viewport">
          <div className="vtg__row-header-layer" ref={rowHeaderInnerRef} style={{ height: totalHeight, position: "relative" }}>
            {visibleRows.map((row) => {
              const rowLayout = rowLayouts.rowLayoutById.get(row.id)!;
              const rowIndex = rows.findIndex((candidate) => candidate.id === row.id);
              return <div aria-rowindex={rowIndex + 1} className={["vtg__row-header", row.className].filter(Boolean).join(" ")} id={`vtg-row-header-${row.id}`} key={row.id} role="row" style={{ top: rowLayout.top, height: rowLayout.height }}>{columns.map((column, columnIndex) => <div aria-colindex={columnIndex + 1} className="vtg__row-cell" key={column.id} role={columnIndex === 0 ? "rowheader" : "gridcell"} style={{ width: column.width ?? measuredRowHeaderWidth }}>{column.renderCell ? column.renderCell(row) : row.label}</div>)}</div>;
            })}
          </div>
        </div>
        {!rowHeaderHidden && rowHeaderResizable ? <div aria-controls={rowHeaderPaneId} aria-label="Resize row header" aria-orientation="vertical" aria-valuemax={rowHeaderMaxWidth} aria-valuemin={rowHeaderMinWidth} aria-valuenow={Math.round(effectiveRowHeaderWidth)} aria-valuetext={`${Math.round(effectiveRowHeaderWidth)} pixels`} className="vtg__row-resizer" role="separator" tabIndex={0} onKeyDown={onResizeKeyDown} onPointerDown={startResize} /> : null}
      </div>
      <div aria-describedby={instructionsId} aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight PageUp PageDown + -" aria-label="Timeline viewport" aria-roledescription="timeline" className="vtg__body-scroll" onClick={onBodyClick} onKeyDown={onBodyKeyDown} onPointerDown={onBodyPointerDown} onScroll={onScroll} ref={scrollRef} role="region" tabIndex={0}>
        <div className="vtg__spacer" role="presentation" style={{ width: HORIZONTAL_SPACE, height: totalHeight }}>
          <div className="vtg__canvas" role="presentation" style={{ width: HORIZONTAL_SPACE, height: totalHeight }}>
            {rows.length === 0 ? <div aria-live="polite" className="vtg__empty" role="status">{emptyContent}</div> : null}
            {visibleRows.map((row) => {
              const rowIndex = rows.findIndex((candidate) => candidate.id === row.id);
              const rowLayout = rowLayouts.rowLayoutById.get(row.id)!;
              return <div aria-labelledby={rowHeaderHidden ? undefined : `vtg-row-header-${row.id}`} aria-rowindex={rowIndex + 1} className={["vtg__row", row.className].filter(Boolean).join(" ")} key={row.id} role="row" style={{ top: rowLayout.top, height: rowLayout.height }}>{(visibleEventsByRow.get(row.id) ?? []).map((event) => {
                const layout = eventStacking === "stack" ? getStackedEventLayout(event, rowLayout, rowLayouts.eventLaneById.get(event.id), initialStartMs, INITIAL_SCROLL_LEFT, pxPerMs, eventLaneHeight, eventLaneGap) : getOverlayEventLayout(event, rowLayout, initialStartMs, INITIAL_SCROLL_LEFT, pxPerMs, eventLaneHeight);
                return <EventItem event={event} key={event.id} layout={eventStacking === "stack" ? { ...layout, top: layout.top - rowLayout.top } : { ...layout, top: layout.top - rowLayout.top }} renderEvent={renderEvent} />;
              })}</div>;
            })}
            {ticks.map((tick) => <div aria-hidden="true" className={["vtg__tick", tick.major && "vtg__tick--major"].filter(Boolean).join(" ")} key={tick.key} style={{ left: INITIAL_SCROLL_LEFT + (tick.timeMs - initialStartMs) * pxPerMs, height: totalHeight }} />)}
          </div>
        </div>
      </div>
    </div>
  );
}

export const VirtualTimeline = forwardRef(VirtualTimelineBase) as <Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent>(props: VirtualTimelineProps<Row, Event> & { ref?: Ref<VirtualTimelineHandle> }) => ReactElement | null;
