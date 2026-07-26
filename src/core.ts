export interface CoreTimelineRow {
  id: string;
}

export interface CoreTimelineEvent {
  id: string;
  rowId: string;
  startMs: number;
  endMs: number;
}

export interface CoreViewport {
  initialStartMs: number;
  scrollLeft: number;
  scrollTop: number;
  width: number;
  height: number;
  pxPerMs: number;
  originScrollLeft: number;
}

export interface VisibleRowWindow<Row extends CoreTimelineRow = CoreTimelineRow> {
  firstRow: number;
  lastRow: number;
  rows: Row[];
}

export interface VisibleEventWindow<Event extends CoreTimelineEvent = CoreTimelineEvent> {
  events: Event[];
  rowIndexById: Map<string, number>;
}

export interface ZoomResult {
  pxPerMs: number;
  scrollLeft: number;
}

export function clamp(value: number, min: number, max: number) {
  if (Number.isNaN(value) || max < min) return min;
  return Math.min(max, Math.max(min, value));
}

export function intersects(startA: number, endA: number, startB: number, endB: number) {
  return startA <= endB && endA >= startB;
}

export function viewportTimeRange(viewport: CoreViewport) {
  const startMs = viewport.initialStartMs + (viewport.scrollLeft - viewport.originScrollLeft) / viewport.pxPerMs;
  const endMs = startMs + Math.max(1, viewport.width) / viewport.pxPerMs;
  return { startMs, endMs };
}

export function getVisibleRows<Row extends CoreTimelineRow>(rows: Row[], scrollTop: number, viewportHeight: number, rowHeight: number, overscanRows: number): VisibleRowWindow<Row> {
  if (rows.length === 0) return { firstRow: 0, lastRow: -1, rows: [] };
  const firstRow = clamp(Math.floor(scrollTop / rowHeight) - overscanRows, 0, rows.length - 1);
  const lastRow = clamp(Math.ceil((scrollTop + Math.max(viewportHeight, 1)) / rowHeight) + overscanRows, 0, rows.length - 1);
  return { firstRow, lastRow, rows: rows.slice(firstRow, lastRow + 1) };
}

export function getVisibleEvents<Event extends CoreTimelineEvent>(events: Event[], visibleRowIds: Set<string>, rowIndexById: Map<string, number>, startMs: number, endMs: number): VisibleEventWindow<Event> {
  return {
    events: events.filter((event) => visibleRowIds.has(event.rowId) && intersects(event.startMs, event.endMs, startMs, endMs)),
    rowIndexById,
  };
}

export function indexEventsByRow<Event extends CoreTimelineEvent>(events: Event[]) {
  const byRow = new Map<string, Event[]>();
  for (const event of events) {
    const rowEvents = byRow.get(event.rowId);
    if (rowEvents) rowEvents.push(event);
    else byRow.set(event.rowId, [event]);
  }
  return byRow;
}

export function getVisibleEventsForRows<Row extends CoreTimelineRow, Event extends CoreTimelineEvent>(rows: Row[], eventsByRow: Map<string, Event[]>, startMs: number, endMs: number) {
  const visible: Event[] = [];
  for (const row of rows) {
    const rowEvents = eventsByRow.get(row.id);
    if (!rowEvents) continue;
    for (const event of rowEvents) if (intersects(event.startMs, event.endMs, startMs, endMs)) visible.push(event);
  }
  return visible;
}

export function getZoomedViewport(args: {
  initialStartMs: number;
  scrollLeft: number;
  originScrollLeft: number;
  anchorX: number;
  oldPxPerMs: number;
  nextPxPerMs: number;
  minPxPerMs: number;
  maxPxPerMs: number;
}): ZoomResult {
  const pxPerMs = clamp(args.nextPxPerMs, args.minPxPerMs, args.maxPxPerMs);
  const anchorTime = args.initialStartMs + (args.scrollLeft - args.originScrollLeft + args.anchorX) / args.oldPxPerMs;
  return {
    pxPerMs,
    scrollLeft: args.originScrollLeft + (anchorTime - args.initialStartMs) * pxPerMs - args.anchorX,
  };
}

export function getEventLayout(event: CoreTimelineEvent, rowIndex: number, initialStartMs: number, originScrollLeft: number, pxPerMs: number, rowHeight: number) {
  return {
    left: originScrollLeft + (event.startMs - initialStartMs) * pxPerMs,
    top: rowIndex * rowHeight + 6,
    width: Math.max(3, (event.endMs - event.startMs) * pxPerMs),
    height: Math.max(18, rowHeight - 12),
  };
}
