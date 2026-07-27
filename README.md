# react-virtual-timeline-grid

SSR-safe, high-performance timeline/Gantt grid for visualizing resources over time.

The package now has two layers:

- **Framework-agnostic core**: pure TypeScript math/utilities for visible row windows, event filtering, pixel layout, and anchored zoom.
- **Adapters**:
  - React adapter: `VirtualTimeline`
  - Static JS adapter: `createVirtualTimelineGrid` from `react-virtual-timeline-grid/vanilla`

Built for:

- vertical virtualization for rows/resources
- horizontal time virtualization by math, not DOM columns
- anchored zoom at mouse/touch focal point
- real scroll containers for native vertical/horizontal scrolling
- customizable/resizable/hideable left-side columns
- render props for React/Chakra UI integration
- static JS/Vite/Solid-friendly core APIs
- React 18/19 compatible; core math utilities are SSR safe, while UI adapters (`VirtualTimeline` and `createVirtualTimelineGrid`) are client-side renderers

## Status

Early prototype. The current branch is focused on API shape, interaction fidelity, and test harness coverage before deeper theming/framework packages.

## React usage

```tsx
import { VirtualTimeline } from "react-virtual-timeline-grid";
import "react-virtual-timeline-grid/styles.css";

<ChakraProvider>
  <VirtualTimeline
    rows={systems}
    events={deployments}
    initialStartMs={Date.now() - 12 * 60 * 60 * 1000}
    initialPxPerMs={0.00012}
    height="70vh"
    rowHeight={42}
    ariaLabel="Deployment timeline"
    locale="en-US"
    timeZone="UTC"
    zoomWheelModifier="ctrlOrMeta"
    rowColumns={[
      { id: "name", header: "System", width: 220, renderCell: (row) => <Text>{row.label}</Text> },
      { id: "kind", header: "Kind", width: 96, renderCell: (row) => <Badge>{row.data.kind}</Badge> },
    ]}
    renderEvent={(event) => <Box px="2">{event.title}</Box>}
  />
</ChakraProvider>
```

## Static JS usage

```js
import { createVirtualTimelineGrid } from "react-virtual-timeline-grid/vanilla";
import "react-virtual-timeline-grid/styles.css";

const handle = createVirtualTimelineGrid(document.querySelector("#timeline"), {
  rows,
  events,
  initialStartMs: Date.now() - 12 * 60 * 60 * 1000,
});

handle.update({ events: nextEvents });
handle.destroy();
```

## Architecture

This is **not** a web-component-first implementation wrapped by React. The current shape is:

1. `src/core.ts` — pure TypeScript, framework-agnostic math/state helpers.
2. `VirtualTimeline` — React adapter consuming the core.
3. `react-virtual-timeline-grid/vanilla` — static JS imperative adapter consuming the same core.

A custom-element/web-component adapter can be added as another thin adapter, but React should not be forced through a web component because that would make Chakra/Radix/Material render props and composition harder.

## Theming and framework UI kits

The base component exposes stable CSS variables and a `theme` prop. Frameworks should style the shell/tokens and use render props for actual cells/events:

```tsx
<VirtualTimeline
  theme={{
    bg: "var(--chakra-colors-gray-950)",
    panel: "var(--chakra-colors-gray-900)",
    line: "var(--chakra-colors-whiteAlpha-300)",
    text: "var(--chakra-colors-gray-100)",
    muted: "var(--chakra-colors-gray-400)",
    radius: "var(--chakra-radii-xl)",
    font: "var(--chakra-fonts-body)",
  }}
  renderEvent={(event) => <Badge colorPalette="cyan">{event.title}</Badge>}
/>
```

Recommended framework integration model:

- **Chakra UI / React**: first-class example package using `theme`, `rowColumns`, `renderEvent`, and Chakra tokens/components.
- **Radix**: use Radix primitives in render props for popovers, context menus, tooltips, and dialogs.
- **Tailwind**: apply a wrapper class and map design tokens through CSS variables, no Tailwind runtime dependency.
- **Material UI**: use MUI theme tokens/components through render props; do not make MUI a peer dependency of core.
- **Solid/Vite/static JS**: consume `core.ts` or the vanilla adapter; Solid gets a thin adapter later.

## Design notes

The time axis is not rendered as thousands of DOM columns. Item positions are calculated as:

```ts
x = originScrollLeft + (event.startMs - initialStartMs) * pxPerMs
width = (event.endMs - event.startMs) * pxPerMs
```

Only visible rows and intersecting events are rendered. Zoom preserves an anchor timestamp:

```ts
anchorTime = initialStartMs + (scrollLeft - originScrollLeft + anchorX) / oldPxPerMs
newScrollLeft = originScrollLeft + (anchorTime - initialStartMs) * newPxPerMs - anchorX
```

## Interaction model

- Wheel: native vertical scroll.
- Shift+wheel: native horizontal scroll unless `zoomWheelModifier="shift"`.
- Configured modifier + wheel: anchored zoom.
- Touch: native pan plus two-pointer pinch zoom.
- Left columns: renderable, hideable, and resizable by pointer/touch or keyboard (`ArrowLeft`/`ArrowRight`, `Home`, `End`).
- Keyboard viewport controls: focus the timeline viewport, then use arrows/PageUp/PageDown to pan and `+`/`-` to zoom around center.
- Shell sizing: use the `height` prop or normal `style`/`className` overrides instead of relying on the prototype default.
- Empty state: customize with `emptyContent`.
- Tick labels: deterministic `en-US`/`UTC` by default; override with `locale` and `timeZone` for app/user locale.

## Test harness

```bash
npm run typecheck      # TypeScript API checks
npm run test           # Vitest unit tests for framework-agnostic core
npm run build          # React + vanilla ESM/CJS bundles
npm run check:pack     # assert package CSS and declaration files are publishable
npm run test:e2e       # Playwright desktop/mobile interaction tests
npm run test:perf      # Playwright performance smoke
npm run test:all       # complete local gate
```

Current harness covers:

- core viewport/time math
- deterministic tick label formatting
- visible row and event filtering
- anchored zoom invariants
- rendering custom left columns
- wheel/shift-wheel/zoom behavior
- hide and resize left columns
- keyboard-accessible row header resize
- keyboard pan and zoom
- `onViewportChange` demo/readout updates
- mobile/touch pinch zoom
- package declaration/CSS publishability
- large-demo render budget and virtualization bounds

## Local development

```bash
npm install
npm run test:all
npm run dev -- --host 0.0.0.0 --port 5177 --strictPort
```
