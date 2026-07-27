import { Box, type BoxProps } from "@chakra-ui/react";
import { forwardRef, type ReactElement, type ReactNode, type Ref } from "react";
import { VirtualTimeline } from "./VirtualTimeline";
import { createChakraTimelineTheme } from "./chakraTheme";
import type { TimelineEvent, TimelineRow, TimelineThemeTokens, VirtualTimelineHandle, VirtualTimelineProps } from "./types";

export interface ChakraVirtualTimelineProps<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent> extends Omit<VirtualTimelineProps<Row, Event>, "theme" | "className" | "style"> {
  /** Chakra Box props for the adapter container. Use this for Chakra spacing, borders, bg, shadow, layout, etc. */
  containerProps?: BoxProps;
  /** Extra content rendered above the grid inside the Chakra container. */
  header?: ReactNode;
  /** Timeline CSS token overrides. Defaults are Chakra CSS-token-backed values. */
  theme?: Partial<TimelineThemeTokens>;
  /** Chakra color palette used to derive timeline defaults, e.g. cyan, blue, teal, purple. */
  colorPalette?: string;
}

function ChakraVirtualTimelineBase<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent>({ containerProps, header, theme, colorPalette = "cyan", ...timelineProps }: ChakraVirtualTimelineProps<Row, Event>, ref: Ref<VirtualTimelineHandle>) {
  return (
    <Box bg="bg" borderColor="border.muted" borderRadius="xl" borderWidth="1px" color="fg" overflow="hidden" {...containerProps}>
      {header}
      <VirtualTimeline {...timelineProps} ref={ref} theme={{ ...createChakraTimelineTheme({ colorPalette }), ...theme }} />
    </Box>
  );
}

export const ChakraVirtualTimeline = forwardRef(ChakraVirtualTimelineBase) as <Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent>(props: ChakraVirtualTimelineProps<Row, Event> & { ref?: Ref<VirtualTimelineHandle> }) => ReactElement | null;
