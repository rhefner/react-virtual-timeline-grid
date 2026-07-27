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

export interface TimelineRowLayout {
  rowId: string;
  top: number;
  height: number;
  laneCount: number;
}

export interface TimelineEventLaneLayout {
  lane: number;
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

function sortableMs(value: number) {
  return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
}

export function viewportTimeRange(viewport: CoreViewport) {
  const pxPerMs = Number.isFinite(viewport.pxPerMs) && viewport.pxPerMs > 0 ? viewport.pxPerMs : 1;
  const startMs = viewport.initialStartMs + (viewport.scrollLeft - viewport.originScrollLeft) / pxPerMs;
  const endMs = startMs + Math.max(1, viewport.width) / pxPerMs;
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

export function buildRowLayouts<Row extends CoreTimelineRow, Event extends CoreTimelineEvent>(args: { rows: Row[]; eventsByRow: Map<string, Event[]>; getBaseHeight: (row: Row, index: number) => number; eventStacking: boolean; eventLaneHeight: number; eventLaneGap: number }) {
  const eventLaneById = new Map<string, TimelineEventLaneLayout>();
  const rowLayoutById = new Map<string, TimelineRowLayout>();
  const rowTops: number[] = [];
  const rowHeights: number[] = [];
  let top = 0;
  args.rows.forEach((row, index) => {
    const baseHeight = args.getBaseHeight(row, index);
    const rowEvents = args.eventsByRow.get(row.id) ?? [];
    const laneEnds: number[] = [];
    if (args.eventStacking) {
      for (const event of [...rowEvents].sort((a, b) => sortableMs(a.startMs) - sortableMs(b.startMs) || sortableMs(a.endMs) - sortableMs(b.endMs))) {
        const openLane = laneEnds.findIndex((end) => end < event.startMs);
        const lane = openLane === -1 ? laneEnds.length : openLane;
        laneEnds[lane] = Number.isFinite(event.startMs) && Number.isFinite(event.endMs) ? Math.max(event.startMs, event.endMs) : event.endMs;
        eventLaneById.set(event.id, { lane });
      }
    }
    const laneCount = Math.max(1, laneEnds.length);
    const stackedHeight = args.eventStacking ? 12 + laneCount * args.eventLaneHeight + Math.max(0, laneCount - 1) * args.eventLaneGap : baseHeight;
    const height = Math.max(baseHeight, stackedHeight);
    rowTops.push(top);
    rowHeights.push(height);
    rowLayoutById.set(row.id, { rowId: row.id, top, height, laneCount });
    top += height;
  });
  return { eventLaneById, rowHeights, rowLayoutById, rowTops, totalHeight: top };
}

export function getVisibleRowsByLayout<Row extends CoreTimelineRow>(rows: Row[], rowTops: number[], rowHeights: number[], scrollTop: number, viewportHeight: number, overscanRows: number): VisibleRowWindow<Row> {
  if (rows.length === 0) return { firstRow: 0, lastRow: -1, rows: [] };
  const end = scrollTop + Math.max(viewportHeight, 1);
  let first = rowTops.findIndex((top, index) => top + rowHeights[index] >= scrollTop);
  if (first === -1) first = rows.length - 1;
  let last = first;
  while (last < rows.length - 1 && rowTops[last] <= end) last++;
  const firstRow = clamp(first - overscanRows, 0, rows.length - 1);
  const lastRow = clamp(last + overscanRows, 0, rows.length - 1);
  return { firstRow, lastRow, rows: rows.slice(firstRow, lastRow + 1) };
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
  const oldPxPerMs = Number.isFinite(args.oldPxPerMs) && args.oldPxPerMs > 0 ? args.oldPxPerMs : pxPerMs;
  const anchorTime = args.initialStartMs + (args.scrollLeft - args.originScrollLeft + args.anchorX) / oldPxPerMs;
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

export function getOverlayEventLayout(event: CoreTimelineEvent, rowLayout: TimelineRowLayout, initialStartMs: number, originScrollLeft: number, pxPerMs: number, eventHeight = 24) {
  const height = Math.min(Math.max(18, eventHeight), Math.max(18, rowLayout.height - 12));
  return {
    left: originScrollLeft + (event.startMs - initialStartMs) * pxPerMs,
    top: rowLayout.top + Math.max(3, (rowLayout.height - height) / 2),
    width: Math.max(3, (event.endMs - event.startMs) * pxPerMs),
    height,
  };
}

export function getStackedEventLayout(event: CoreTimelineEvent, rowLayout: TimelineRowLayout, laneLayout: TimelineEventLaneLayout | undefined, initialStartMs: number, originScrollLeft: number, pxPerMs: number, eventLaneHeight: number, eventLaneGap: number) {
  const lane = laneLayout?.lane ?? 0;
  return {
    left: originScrollLeft + (event.startMs - initialStartMs) * pxPerMs,
    top: rowLayout.top + 6 + lane * (eventLaneHeight + eventLaneGap),
    width: Math.max(3, (event.endMs - event.startMs) * pxPerMs),
    height: Math.max(18, eventLaneHeight),
  };
}
