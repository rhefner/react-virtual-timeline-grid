import type { ReactNode } from "react";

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
  overscanRows?: number;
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
