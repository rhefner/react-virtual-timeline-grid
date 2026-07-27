import type { TimelineThemeTokens } from "./types";

export interface ChakraTimelineThemeOptions {
  colorPalette?: string;
  radius?: string;
  font?: string;
}

export function createChakraTimelineTheme({ colorPalette = "cyan", radius = "var(--chakra-radii-xl, 12px)", font = "var(--chakra-fonts-body, system-ui, sans-serif)" }: ChakraTimelineThemeOptions = {}): Partial<TimelineThemeTokens> {
  return {
    bg: "var(--chakra-colors-bg, #0b1020)",
    panel: "var(--chakra-colors-bg-panel, #111827)",
    line: "var(--chakra-colors-border-muted, rgba(148, 163, 184, 0.22))",
    lineStrong: `var(--chakra-colors-${colorPalette}-400, rgba(125, 211, 252, 0.52))`,
    text: "var(--chakra-colors-fg, #e5e7eb)",
    muted: "var(--chakra-colors-fg-muted, #94a3b8)",
    event: `var(--chakra-colors-${colorPalette}-500, #06b6d4)`,
    eventText: `var(--chakra-colors-${colorPalette}-contrast, white)`,
    radius,
    font,
  };
}
