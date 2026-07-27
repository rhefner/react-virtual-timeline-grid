import type { CSSProperties, ReactNode } from "react";

export type TimelineZoomModifierKey = "ctrl" | "meta" | "alt" | "shift" | "ctrlOrMeta" | "none";
export type TimelineZoomModifierPredicate = (event: WheelEvent) => boolean;

export interface TimelineRow {
  id: string;
  label: ReactNode;
  height?: number;
  className?: string;
  data?: unknown;
}

export interface TimelineEvent {
  id: string;
  rowId: string;
  startMs: number;
  endMs: number;
  title?: ReactNode;
  className?: string;
  color?: string;
  data?: unknown;
}

export interface TimelineCellClick<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent> {
  row: Row;
  rowIndex: number;
  timeMs: number;
  event?: Event;
  nativeEvent: React.MouseEvent<HTMLElement>;
}

export interface TimelineViewport {
  startMs: number;
  endMs: number;
  pxPerMs: number;
  scrollTop: number;
  scrollLeft?: number;
}

export interface TimelineZoomOptions {
  /** X coordinate inside the scroll viewport. Defaults to viewport center. */
  anchorX?: number;
}

export interface VirtualTimelineHandle {
  zoomIn(options?: TimelineZoomOptions): void;
  zoomOut(options?: TimelineZoomOptions): void;
  zoomToPxPerMs(pxPerMs: number, options?: TimelineZoomOptions): void;
  getViewport(): TimelineViewport | null;
}

export interface TimelineRowColumn<Row extends TimelineRow = TimelineRow> {
  id: string;
  header?: ReactNode;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  hidden?: boolean;
  resizable?: boolean;
  renderCell?: (row: Row) => ReactNode;
}

export interface TimelineThemeTokens {
  bg: string;
  panel: string;
  line: string;
  lineStrong: string;
  text: string;
  muted: string;
  event: string;
  eventText: string;
  radius: string;
  font: string;
}

export interface VirtualTimelineProps<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent> {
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
  rowHeaderResizable?: boolean;
  rowHeaderMinWidth?: number;
  rowHeaderMaxWidth?: number;
  rowHeaderResizeStep?: number;
  rowColumns?: TimelineRowColumn<Row>[];
  onRowHeaderWidthChange?: (width: number) => void;
  overscanRows?: number;
  zoomWheelModifier?: TimelineZoomModifierKey | TimelineZoomModifierPredicate;
  /** Enables mouse/pen click-drag panning over the graph body without requiring scrollbars. */
  dragPan?: boolean;
  locale?: string;
  timeZone?: string;
  theme?: Partial<TimelineThemeTokens>;
  height?: CSSProperties["height"];
  style?: CSSProperties;
  ariaLabel?: string;
  emptyContent?: ReactNode;
  className?: string;
  renderRowHeader?: (row: Row) => ReactNode;
  renderEvent?: (event: Event) => ReactNode;
  onCellClick?: (cell: TimelineCellClick<Row, Event>) => void;
  onEventClick?: (event: Event, nativeEvent: React.MouseEvent<HTMLElement>) => void;
  onViewportChange?: (viewport: TimelineViewport) => void;
}

export interface TimeTick {
  key: string;
  timeMs: number;
  label: string;
  major: boolean;
}
