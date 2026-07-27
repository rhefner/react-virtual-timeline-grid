import "./VirtualTimeline.css";
import { buildRowLayouts, getStackedEventLayout, getVisibleEventsForRows, getVisibleRowsByLayout, getZoomedViewport, indexEventsByRow, viewportTimeRange } from "./core";
import { makeTicks } from "./timeMath";
import type { TimelineEvent, TimelineRow, TimelineThemeTokens, TimelineViewport, TimelineZoomModifierKey, TimelineZoomModifierPredicate, TimelineZoomOptions } from "./types";

export interface VanillaTimelineRowColumn<Row extends TimelineRow = TimelineRow> {
  id: string;
  header?: string | HTMLElement;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  hidden?: boolean;
  renderCell?: (row: Row) => string | HTMLElement;
}

export interface VanillaTimelineCellClick<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent> {
  row: Row;
  rowIndex: number;
  timeMs: number;
  event?: Event;
  nativeEvent: MouseEvent;
}

export interface VanillaTimelineOptions<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent> {
  rows: Row[];
  events: Event[];
  initialStartMs: number;
  initialPxPerMs?: number;
  minPxPerMs?: number;
  maxPxPerMs?: number;
  rowHeight?: number | ((row: Row, index: number) => number);
  eventStacking?: "overlay" | "stack";
  eventLaneHeight?: number;
  eventLaneGap?: number;
  headerHeight?: number;
  rowHeaderWidth?: number;
  rowHeaderHidden?: boolean;
  rowColumns?: VanillaTimelineRowColumn<Row>[];
  overscanRows?: number;
  zoomWheelModifier?: TimelineZoomModifierKey | TimelineZoomModifierPredicate;
  dragPan?: boolean;
  locale?: string;
  timeZone?: string;
  theme?: Partial<TimelineThemeTokens>;
  height?: string | number;
  className?: string;
  emptyContent?: string | HTMLElement;
  renderRowHeader?: (row: Row) => string | HTMLElement;
  renderEvent?: (event: Event) => string | HTMLElement;
  onCellClick?: (cell: VanillaTimelineCellClick<Row, Event>) => void;
  onEventClick?: (event: Event, nativeEvent: MouseEvent) => void;
  onViewportChange?: (viewport: TimelineViewport) => void;
}

export interface VanillaTimelineHandle<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent> {
  element: HTMLElement;
  zoomIn(options?: TimelineZoomOptions): void;
  zoomOut(options?: TimelineZoomOptions): void;
  zoomToPxPerMs(pxPerMs: number, options?: TimelineZoomOptions): void;
  getViewport(): TimelineViewport | null;
  update(options: Partial<VanillaTimelineOptions<Row, Event>>): void;
  destroy(): void;
}

const HORIZONTAL_SPACE = 2_000_000;
const INITIAL_SCROLL_LEFT = HORIZONTAL_SPACE / 2;
const DEFAULT_INITIAL_PX_PER_MS = 0.00012;
const DEFAULT_MIN_PX_PER_MS = 0.000002;
const DEFAULT_MAX_PX_PER_MS = 0.08;
let vanillaTimelineId = 0;
const DEFAULT_THEME: TimelineThemeTokens = {
  bg: "#0b1020",
  panel: "#111827",
  line: "rgba(148, 163, 184, 0.2)",
  lineStrong: "rgba(125, 211, 252, 0.5)",
  text: "#e5e7eb",
  muted: "#94a3b8",
  event: "#38bdf8",
  eventText: "#ffffff",
  radius: "12px",
  font: "system-ui, sans-serif",
};

function appendContent(node: HTMLElement, content: string | HTMLElement | undefined) {
  if (content instanceof HTMLElement) node.append(content);
  else if (content != null) node.textContent = content;
}

function zoomModifierActive(modifier: TimelineZoomModifierKey | TimelineZoomModifierPredicate | undefined, event: WheelEvent) {
  const selected = modifier ?? "ctrlOrMeta";
  if (typeof selected === "function") return selected(event);
  if (selected === "none") return true;
  if (selected === "ctrlOrMeta") return event.ctrlKey || event.metaKey;
  return selected === "ctrl" ? event.ctrlKey : selected === "meta" ? event.metaKey : selected === "alt" ? event.altKey : event.shiftKey;
}

function applyTheme(root: HTMLElement, theme: Partial<TimelineThemeTokens> | undefined) {
  const tokens = { ...DEFAULT_THEME, ...theme };
  root.style.setProperty("--vtg-bg", tokens.bg);
  root.style.setProperty("--vtg-panel", tokens.panel);
  root.style.setProperty("--vtg-line", tokens.line);
  root.style.setProperty("--vtg-line-strong", tokens.lineStrong);
  root.style.setProperty("--vtg-text", tokens.text);
  root.style.setProperty("--vtg-muted", tokens.muted);
  root.style.setProperty("--vtg-event", tokens.event);
  root.style.setProperty("--vtg-event-text", tokens.eventText);
  root.style.setProperty("--vtg-radius", tokens.radius);
  root.style.setProperty("--vtg-font", tokens.font);
}

export function createVirtualTimelineGrid<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent>(container: HTMLElement, options: VanillaTimelineOptions<Row, Event>): VanillaTimelineHandle<Row, Event> {
  let opts = { initialPxPerMs: DEFAULT_INITIAL_PX_PER_MS, minPxPerMs: DEFAULT_MIN_PX_PER_MS, maxPxPerMs: DEFAULT_MAX_PX_PER_MS, eventStacking: "overlay" as const, eventLaneHeight: 24, eventLaneGap: 4, headerHeight: 44, rowHeaderWidth: 220, overscanRows: 8, zoomWheelModifier: "ctrlOrMeta" as const, dragPan: true, ...options };
  let pxPerMs = opts.initialPxPerMs ?? DEFAULT_INITIAL_PX_PER_MS;
  let scrollTop = 0;
  let scrollLeft = INITIAL_SCROLL_LEFT;
  let lastViewportKey = "";
  const instructionsId = `vtg-vanilla-instructions-${++vanillaTimelineId}`;
  const root = document.createElement("div");
  root.className = ["vtg", opts.className].filter(Boolean).join(" ");
  root.style.setProperty("--vtg-row-header-width", `${opts.rowHeaderWidth}px`);
  root.style.setProperty("--vtg-header-height", `${opts.headerHeight}px`);
  if (opts.height != null) root.style.height = typeof opts.height === "number" ? `${opts.height}px` : opts.height;
  applyTheme(root, opts.theme);
  root.innerHTML = `<div class="vtg__sr-only" id="${instructionsId}">Use arrow keys to pan the timeline, Page Up and Page Down to scroll rows by page, and plus or minus to zoom around the center.</div><div class="vtg__corner"></div><div class="vtg__time-header"></div><div class="vtg__row-header-pane"></div><div class="vtg__body-scroll"><div class="vtg__spacer"><div class="vtg__canvas"></div></div></div>`;
  container.append(root);
  const corner = root.querySelector(".vtg__corner") as HTMLElement;
  const header = root.querySelector(".vtg__time-header") as HTMLElement;
  const rowPane = root.querySelector(".vtg__row-header-pane") as HTMLElement;
  const scroll = root.querySelector(".vtg__body-scroll") as HTMLElement;
  const spacer = root.querySelector(".vtg__spacer") as HTMLElement;
  const canvas = root.querySelector(".vtg__canvas") as HTMLElement;
  root.setAttribute("role", "region");
  root.setAttribute("aria-label", "Virtual timeline grid");
  corner.setAttribute("role", "row");
  corner.setAttribute("aria-label", "Row header columns");
  header.setAttribute("role", "region");
  header.setAttribute("aria-label", "Timeline time axis");
  rowPane.setAttribute("role", "region");
  rowPane.setAttribute("aria-label", "Timeline row headers");
  scroll.setAttribute("role", "region");
  scroll.setAttribute("aria-label", "Timeline viewport");
  scroll.setAttribute("aria-roledescription", "timeline");
  scroll.setAttribute("aria-describedby", instructionsId);
  scroll.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown ArrowLeft ArrowRight PageUp PageDown + -");
  scroll.tabIndex = 0;
  rowPane.style.overflow = "hidden";
  scroll.scrollLeft = INITIAL_SCROLL_LEFT;

  const getBaseHeight = (row: Row, index: number) => typeof opts.rowHeight === "function" ? opts.rowHeight(row, index) : row.height ?? opts.rowHeight ?? 42;
  const getColumns = () => opts.rowColumns?.filter((column) => !column.hidden) ?? [{ id: "resources", header: "Resources", renderCell: (row: Row) => String(row.label ?? row.id) }];
  const getHeaderWidth = () => opts.rowHeaderHidden ? 0 : opts.rowHeaderWidth ?? 220;

  function syncChrome() {
    root.className = ["vtg", opts.rowHeaderHidden && "vtg--row-header-hidden", opts.className].filter(Boolean).join(" ");
    root.style.setProperty("--vtg-row-header-width", `${getHeaderWidth()}px`);
    root.style.setProperty("--vtg-header-height", `${opts.headerHeight}px`);
    root.style.gridTemplateColumns = opts.rowHeaderHidden ? "0px 1fr" : "var(--vtg-row-header-width) 1fr";
    if (opts.height != null) root.style.height = typeof opts.height === "number" ? `${opts.height}px` : opts.height;
    applyTheme(root, opts.theme);
    rowPane.style.display = opts.rowHeaderHidden ? "none" : "block";
    rowPane.setAttribute("aria-hidden", String(Boolean(opts.rowHeaderHidden)));
    corner.style.display = opts.rowHeaderHidden ? "none" : "flex";
    corner.setAttribute("aria-hidden", String(Boolean(opts.rowHeaderHidden)));
  }

  function emitViewport(range: { startMs: number; endMs: number }) {
    const key = `${Math.round(range.startMs)}:${Math.round(range.endMs)}:${pxPerMs}:${Math.round(scrollTop)}:${Math.round(scroll.scrollLeft)}`;
    if (lastViewportKey === key) return;
    lastViewportKey = key;
    opts.onViewportChange?.({ startMs: range.startMs, endMs: range.endMs, pxPerMs, scrollTop, scrollLeft: scroll.scrollLeft });
  }

  function render() {
    syncChrome();
    const width = scroll.clientWidth || 1;
    const height = scroll.clientHeight || 1;
    const eventsByRow = indexEventsByRow(opts.events);
    const rowLayouts = buildRowLayouts({ rows: opts.rows, eventsByRow, getBaseHeight, eventStacking: opts.eventStacking === "stack", eventLaneHeight: opts.eventLaneHeight ?? 24, eventLaneGap: opts.eventLaneGap ?? 4 });
    const totalHeight = Math.max(rowLayouts.totalHeight, height + 1);
    spacer.style.width = canvas.style.width = `${HORIZONTAL_SPACE}px`;
    spacer.style.height = canvas.style.height = `${totalHeight}px`;
    if (scrollLeft === INITIAL_SCROLL_LEFT && scroll.scrollLeft !== INITIAL_SCROLL_LEFT) {
      scroll.scrollLeft = INITIAL_SCROLL_LEFT;
      scrollLeft = scroll.scrollLeft;
    }
    const range = viewportTimeRange({ initialStartMs: opts.initialStartMs, scrollLeft, scrollTop, width, height, pxPerMs, originScrollLeft: INITIAL_SCROLL_LEFT });
    emitViewport(range);
    const visible = getVisibleRowsByLayout(opts.rows, rowLayouts.rowTops, rowLayouts.rowHeights, scrollTop, height, opts.overscanRows ?? 8);
    const events = getVisibleEventsForRows(visible.rows, eventsByRow, range.startMs, range.endMs);
    header.innerHTML = `<div style="width:${HORIZONTAL_SPACE}px;height:${opts.headerHeight}px;position:relative"></div>`;
    const headerInner = header.firstElementChild as HTMLElement;
    const columns = getColumns();
    corner.innerHTML = "";
    if (!opts.rowHeaderHidden) {
      corner.style.display = "flex";
      for (const column of columns) {
        const cell = document.createElement("div");
        cell.className = "vtg__column-header";
        cell.setAttribute("role", "columnheader");
        cell.style.width = `${column.width ?? 120}px`;
        appendContent(cell, column.header);
        corner.append(cell);
      }
    }
    rowPane.innerHTML = `<div style="height:${totalHeight}px;position:relative"></div>`;
    const rowInner = rowPane.firstElementChild as HTMLElement;
    canvas.innerHTML = "";
    for (const tick of makeTicks(range.startMs, range.endMs, pxPerMs, opts.locale, opts.timeZone)) {
      const tickEl = document.createElement("div");
      tickEl.className = `vtg__header-tick ${tick.major ? "vtg__header-tick--major" : ""}`;
      tickEl.style.left = `${INITIAL_SCROLL_LEFT + (tick.timeMs - opts.initialStartMs) * pxPerMs}px`;
      tickEl.style.height = `${opts.headerHeight}px`;
      tickEl.textContent = tick.label;
      headerInner.append(tickEl);
    }
    visible.rows.forEach((row) => {
      const rowLayout = rowLayouts.rowLayoutById.get(row.id);
      if (!rowLayout) return;
      const rowIndex = opts.rows.findIndex((candidate) => candidate.id === row.id);
      const rowHeader = document.createElement("div");
      rowHeader.className = "vtg__row-header";
      rowHeader.id = `vtg-vanilla-row-header-${row.id}`;
      rowHeader.setAttribute("role", "row");
      rowHeader.setAttribute("aria-rowindex", String(rowIndex + 1));
      rowHeader.style.top = `${rowLayout.top - scrollTop}px`;
      rowHeader.style.height = `${rowLayout.height}px`;
      if (opts.renderRowHeader) appendContent(rowHeader, opts.renderRowHeader(row));
      else {
        rowHeader.style.display = "flex";
        columns.forEach((column, columnIndex) => {
          const cell = document.createElement("div");
          cell.className = "vtg__row-cell";
          cell.setAttribute("role", columnIndex === 0 ? "rowheader" : "gridcell");
          cell.setAttribute("aria-colindex", String(columnIndex + 1));
          cell.style.width = `${column.width ?? 120}px`;
          appendContent(cell, column.renderCell ? column.renderCell(row) : String(row.label ?? row.id));
          rowHeader.append(cell);
        });
      }
      rowInner.append(rowHeader);
      const rowEl = document.createElement("div");
      rowEl.className = "vtg__row";
      rowEl.setAttribute("role", "row");
      rowEl.setAttribute("aria-rowindex", String(rowIndex + 1));
      if (!opts.rowHeaderHidden) rowEl.setAttribute("aria-labelledby", rowHeader.id);
      rowEl.style.top = `${rowLayout.top}px`;
      rowEl.style.height = `${rowLayout.height}px`;
      canvas.append(rowEl);
    });
    if (opts.rows.length === 0 && opts.emptyContent) {
      const empty = document.createElement("div");
      empty.className = "vtg__empty";
      empty.setAttribute("aria-live", "polite");
      empty.setAttribute("role", "status");
      appendContent(empty, opts.emptyContent);
      canvas.append(empty);
    }
    for (const event of events) {
      const rowLayout = rowLayouts.rowLayoutById.get(event.rowId);
      if (!rowLayout) continue;
      const layout = opts.eventStacking === "stack"
        ? getStackedEventLayout(event, rowLayout, rowLayouts.eventLaneById.get(event.id), opts.initialStartMs, INITIAL_SCROLL_LEFT, pxPerMs, opts.eventLaneHeight ?? 24, opts.eventLaneGap ?? 4)
        : {
          left: INITIAL_SCROLL_LEFT + (event.startMs - opts.initialStartMs) * pxPerMs,
          top: rowLayout.top + 6,
          width: Math.max(3, (event.endMs - event.startMs) * pxPerMs),
          height: Math.max(18, rowLayout.height - 12),
        };
      const eventEl = document.createElement("button");
      eventEl.type = "button";
      eventEl.className = ["vtg__event", event.className].filter(Boolean).join(" ");
      eventEl.setAttribute("aria-label", String(event.title ?? event.id));
      Object.assign(eventEl.style, { left: `${layout.left}px`, top: `${layout.top}px`, width: `${layout.width}px`, height: `${layout.height}px` });
      if (event.color) eventEl.style.setProperty("--vtg-event", event.color);
      appendContent(eventEl, opts.renderEvent ? opts.renderEvent(event) : String(event.title ?? event.id));
      eventEl.addEventListener("click", (nativeEvent) => opts.onEventClick?.(event, nativeEvent));
      canvas.append(eventEl);
    }
  }

  const onScroll = () => { scrollTop = scroll.scrollTop; scrollLeft = scroll.scrollLeft; rowPane.scrollTop = 0; header.scrollLeft = scrollLeft; render(); };
  const onWheel = (event: WheelEvent) => {
    if (!zoomModifierActive(opts.zoomWheelModifier, event)) return;
    event.preventDefault();
    const rect = scroll.getBoundingClientRect();
    const nextPxPerMs = pxPerMs * (event.deltaY < 0 ? 1.15 : 1 / 1.15);
    const zoomed = getZoomedViewport({ initialStartMs: opts.initialStartMs, scrollLeft, originScrollLeft: INITIAL_SCROLL_LEFT, anchorX: event.clientX - rect.left, oldPxPerMs: pxPerMs, nextPxPerMs, minPxPerMs: opts.minPxPerMs ?? DEFAULT_MIN_PX_PER_MS, maxPxPerMs: opts.maxPxPerMs ?? DEFAULT_MAX_PX_PER_MS });
    pxPerMs = zoomed.pxPerMs;
    scroll.scrollLeft = zoomed.scrollLeft;
    scrollLeft = zoomed.scrollLeft;
    render();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const rowStep = typeof opts.rowHeight === "number" ? opts.rowHeight : 42;
    const panStep = event.shiftKey ? 240 : 80;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      scroll.scrollTop += event.key === "ArrowDown" ? rowStep : -rowStep;
      onScroll();
      return;
    }
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      scroll.scrollLeft += event.key === "ArrowRight" ? panStep : -panStep;
      onScroll();
      return;
    }
    if (event.key === "PageDown" || event.key === "PageUp") {
      event.preventDefault();
      scroll.scrollTop += event.key === "PageDown" ? Math.max(rowStep, scroll.clientHeight - rowStep) : -Math.max(rowStep, scroll.clientHeight - rowStep);
      onScroll();
      return;
    }
    if (event.key === "+" || event.key === "=" || event.key === "-") {
      event.preventDefault();
      const nextPxPerMs = pxPerMs * (event.key === "-" ? 1 / 1.22 : 1.22);
      const zoomed = getZoomedViewport({ initialStartMs: opts.initialStartMs, scrollLeft, originScrollLeft: INITIAL_SCROLL_LEFT, anchorX: scroll.clientWidth / 2, oldPxPerMs: pxPerMs, nextPxPerMs, minPxPerMs: opts.minPxPerMs ?? DEFAULT_MIN_PX_PER_MS, maxPxPerMs: opts.maxPxPerMs ?? DEFAULT_MAX_PX_PER_MS });
      pxPerMs = zoomed.pxPerMs;
      scroll.scrollLeft = zoomed.scrollLeft;
      scrollLeft = zoomed.scrollLeft;
      render();
    }
  };
  let pan: { pointerId: number; startX: number; startY: number; startLeft: number; startTop: number; dragged: boolean } | null = null;
  let suppressClick = false;
  const onPointerDown = (event: PointerEvent) => {
    if (!opts.dragPan || event.button !== 0 || event.pointerType === "touch" || (event.target as HTMLElement).closest(".vtg__event")) return;
    pan = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, startLeft: scroll.scrollLeft, startTop: scroll.scrollTop, dragged: false };
    try { scroll.setPointerCapture(event.pointerId); } catch { /* ignore synthetic capture failures */ }
    const onMove = (moveEvent: PointerEvent) => {
      if (!pan || pan.pointerId !== moveEvent.pointerId) return;
      const dx = moveEvent.clientX - pan.startX;
      const dy = moveEvent.clientY - pan.startY;
      if (Math.abs(dx) + Math.abs(dy) > 3) pan.dragged = true;
      moveEvent.preventDefault();
      scroll.scrollLeft = pan.startLeft - dx;
      scroll.scrollTop = pan.startTop - dy;
      onScroll();
    };
    const onUp = (upEvent: PointerEvent) => {
      if (pan?.dragged) suppressClick = true;
      pan = null;
      try { if (scroll.hasPointerCapture(upEvent.pointerId)) scroll.releasePointerCapture(upEvent.pointerId); } catch { /* see setPointerCapture note */ }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };
  const onClick = (nativeEvent: MouseEvent) => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    if (!opts.onCellClick) return;
    const rect = scroll.getBoundingClientRect();
    const y = scrollTop + nativeEvent.clientY - rect.top;
    const x = scrollLeft - INITIAL_SCROLL_LEFT + nativeEvent.clientX - rect.left;
    const eventsByRow = indexEventsByRow(opts.events);
    const rowLayouts = buildRowLayouts({ rows: opts.rows, eventsByRow, getBaseHeight, eventStacking: opts.eventStacking === "stack", eventLaneHeight: opts.eventLaneHeight ?? 24, eventLaneGap: opts.eventLaneGap ?? 4 });
    const rowIndex = rowLayouts.rowTops.findIndex((top, index) => y >= top && y <= top + rowLayouts.rowHeights[index]);
    const row = rowIndex >= 0 ? opts.rows[rowIndex] : undefined;
    if (!row) return;
    const timeMs = opts.initialStartMs + x / pxPerMs;
    const event = opts.events.find((candidate) => candidate.rowId === row.id && candidate.startMs <= timeMs && candidate.endMs >= timeMs);
    opts.onCellClick({ row, rowIndex, timeMs, event, nativeEvent });
  };
  const getViewport = (): TimelineViewport | null => ({
    startMs: opts.initialStartMs + (scrollLeft - INITIAL_SCROLL_LEFT) / pxPerMs,
    endMs: opts.initialStartMs + (scrollLeft - INITIAL_SCROLL_LEFT + Math.max(1, scroll.clientWidth)) / pxPerMs,
    pxPerMs,
    scrollTop,
    scrollLeft,
  });
  const zoomToPxPerMs = (nextPxPerMs: number, options: TimelineZoomOptions = {}) => {
    const zoomed = getZoomedViewport({ initialStartMs: opts.initialStartMs, scrollLeft, originScrollLeft: INITIAL_SCROLL_LEFT, anchorX: options.anchorX ?? scroll.clientWidth / 2, oldPxPerMs: pxPerMs, nextPxPerMs, minPxPerMs: opts.minPxPerMs ?? DEFAULT_MIN_PX_PER_MS, maxPxPerMs: opts.maxPxPerMs ?? DEFAULT_MAX_PX_PER_MS });
    if (zoomed.pxPerMs === pxPerMs && zoomed.scrollLeft === scrollLeft) return;
    pxPerMs = zoomed.pxPerMs;
    scroll.scrollLeft = zoomed.scrollLeft;
    scrollLeft = zoomed.scrollLeft;
    render();
  };
  scroll.addEventListener("scroll", onScroll);
  scroll.addEventListener("wheel", onWheel, { passive: false });
  scroll.addEventListener("keydown", onKeyDown);
  scroll.addEventListener("pointerdown", onPointerDown);
  scroll.addEventListener("click", onClick);
  render();

  return {
    element: root,
    zoomIn(options = {}) { zoomToPxPerMs(pxPerMs * 1.22, options); },
    zoomOut(options = {}) { zoomToPxPerMs(pxPerMs / 1.22, options); },
    zoomToPxPerMs,
    getViewport,
    update(next) {
      const hadPx = "initialPxPerMs" in next;
      opts = { ...opts, ...next };
      if (hadPx && next.initialPxPerMs != null) pxPerMs = next.initialPxPerMs;
      render();
    },
    destroy() {
      scroll.removeEventListener("scroll", onScroll);
      scroll.removeEventListener("wheel", onWheel);
      scroll.removeEventListener("keydown", onKeyDown);
      scroll.removeEventListener("pointerdown", onPointerDown);
      scroll.removeEventListener("click", onClick);
      root.remove();
    },
  };
}
