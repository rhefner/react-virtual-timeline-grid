import type { CSSProperties, ReactNode } from "react";

export type TimelineZoomModifierKey = "ctrl" | "meta" | "alt" | "shift" | "ctrlOrMeta" | "none";
export type TimelineZoomModifierPredicate = (event: WheelEvent) => boolean;

export interface TimelineRow {
  id: string;
  label: ReactNode;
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

export interface TimelineViewport {
  startMs: number;
  endMs: number;
  pxPerMs: number;
  scrollTop: number;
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
  rowHeight?: number;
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
  onViewportChange?: (viewport: TimelineViewport) => void;
}

export interface TimeTick {
  key: string;
  timeMs: number;
  label: string;
  major: boolean;
}
