"use client";

import { Box, type BoxProps } from "@chakra-ui/react";
import { forwardRef, useMemo, type ComponentType, type ReactElement, type ReactNode, type Ref } from "react";
import { VirtualTimeline } from "./VirtualTimeline";
import { createChakraTimelineTheme } from "./chakraTheme";
import type { TimelineEvent, TimelineRow, TimelineRowColumn, TimelineThemeTokens, VirtualTimelineHandle, VirtualTimelineProps } from "./types";

export type ChakraTimelinePartProps<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent> = {
  root?: BoxProps;
  header?: BoxProps;
  graphFrame?: BoxProps;
  columnHeader?: BoxProps;
  rowCell?: BoxProps;
  event?: BoxProps;
  emptyState?: BoxProps;
};

export interface ChakraTimelineComponents<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent> {
  Root?: ComponentType<BoxProps>;
  Header?: ComponentType<BoxProps>;
  GraphFrame?: ComponentType<BoxProps>;
  ColumnHeader?: ComponentType<BoxProps & { column: TimelineRowColumn<Row> }>;
  RowCell?: ComponentType<BoxProps & { column: TimelineRowColumn<Row>; columnIndex: number; row: Row }>;
  Event?: ComponentType<BoxProps & { event: Event }>;
  EmptyState?: ComponentType<BoxProps>;
}

export interface ChakraVirtualTimelineProps<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent> extends Omit<VirtualTimelineProps<Row, Event>, "theme" | "className" | "style"> {
  /** Chakra Root props for the outer compound timeline component. */
  containerProps?: BoxProps;
  /** Named Chakra part prop overrides for graph areas. */
  partProps?: ChakraTimelinePartProps<Row, Event>;
  /** Replace any Chakra graph part with a custom component. */
  components?: ChakraTimelineComponents<Row, Event>;
  /** Extra content rendered in the Header part above the graph. */
  header?: ReactNode;
  /** Timeline CSS token overrides. Defaults are Chakra CSS-token-backed values. */
  theme?: Partial<TimelineThemeTokens>;
  /** Chakra color palette used to derive timeline defaults, e.g. cyan, blue, teal, purple. */
  colorPalette?: string;
}

export function ChakraTimelineRoot(props: BoxProps) { return <Box bg="bg" borderColor="border.muted" borderRadius="xl" borderWidth="1px" color="fg" overflow="hidden" {...props} />; }
export function ChakraTimelineHeader(props: BoxProps) { return <Box borderBottom="1px solid" borderColor="border.muted" p="3" {...props} />; }
export function ChakraTimelineGraphFrame(props: BoxProps) { return <Box minH="0" overflow="hidden" {...props} />; }
export function ChakraTimelineColumnHeader<Row extends TimelineRow>({ column: _column, ...props }: BoxProps & { column: TimelineRowColumn<Row> }) { return <Box alignItems="center" display="flex" fontWeight="bold" h="full" minW="0" px="3" {...props} />; }
export function ChakraTimelineRowCell<Row extends TimelineRow>({ column: _column, columnIndex: _columnIndex, row: _row, ...props }: BoxProps & { column: TimelineRowColumn<Row>; columnIndex: number; row: Row }) { return <Box alignItems="center" display="flex" h="full" minW="0" px="3" {...props} />; }
export function ChakraTimelineEvent<Event extends TimelineEvent>({ event: _event, ...props }: BoxProps & { event: Event }) { return <Box alignItems="center" borderRadius="md" display="flex" h="full" justifyContent="flex-start" minW="0" px="2" {...props} />; }
export function ChakraTimelineEmptyState(props: BoxProps) { return <Box color="fg.muted" fontWeight="medium" p="4" {...props} />; }

function ChakraVirtualTimelineBase<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent>({ components, containerProps, header, partProps, theme, colorPalette = "cyan", rowColumns, renderRowHeader, renderEvent, emptyContent, ...timelineProps }: ChakraVirtualTimelineProps<Row, Event>, ref: Ref<VirtualTimelineHandle>) {
  const Root = components?.Root ?? ChakraTimelineRoot;
  const Header = components?.Header ?? ChakraTimelineHeader;
  const GraphFrame = components?.GraphFrame ?? ChakraTimelineGraphFrame;
  const ColumnHeader = components?.ColumnHeader ?? ChakraTimelineColumnHeader<Row>;
  const RowCell = components?.RowCell ?? ChakraTimelineRowCell<Row>;
  const EventPart = components?.Event ?? ChakraTimelineEvent<Event>;
  const EmptyState = components?.EmptyState ?? ChakraTimelineEmptyState;
  const chakraColumns = useMemo(() => {
    const columns = rowColumns?.length ? rowColumns : [{ id: "label", header: "Resources", width: 220, minWidth: 96, resizable: true, renderCell: (row: Row) => renderRowHeader ? renderRowHeader(row) : row.label }];
    return columns.map((column, columnIndex) => ({ ...column, header: <ColumnHeader column={column} {...partProps?.columnHeader}>{column.header ?? column.id}</ColumnHeader>, renderCell: (row: Row) => <RowCell column={column} columnIndex={columnIndex} row={row} {...partProps?.rowCell}>{column.renderCell ? column.renderCell(row) : row.label}</RowCell> }));
  }, [ColumnHeader, RowCell, partProps?.columnHeader, partProps?.rowCell, renderRowHeader, rowColumns]);
  return (
    <Root {...containerProps} {...partProps?.root}>
      {header ? <Header {...partProps?.header}>{header}</Header> : null}
      <GraphFrame {...partProps?.graphFrame}>
        <VirtualTimeline {...timelineProps} ref={ref} emptyContent={<EmptyState {...partProps?.emptyState}>{emptyContent ?? "No rows"}</EmptyState>} renderEvent={(event) => <EventPart event={event} {...partProps?.event}>{renderEvent ? renderEvent(event) : event.title}</EventPart>} rowColumns={chakraColumns} theme={{ ...createChakraTimelineTheme({ colorPalette }), ...theme }} />
      </GraphFrame>
    </Root>
  );
}

export const ChakraVirtualTimeline = forwardRef(ChakraVirtualTimelineBase) as <Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent>(props: ChakraVirtualTimelineProps<Row, Event> & { ref?: Ref<VirtualTimelineHandle> }) => ReactElement | null;
