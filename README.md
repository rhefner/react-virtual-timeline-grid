# react-virtual-timeline-grid

SSR-safe, high-performance React timeline/Gantt grid for visualizing resources over time.

Built for:

- vertical virtualization for rows/resources
- horizontal time virtualization by math, not DOM columns
- anchored zoom at mouse position or viewport center
- real scroll containers for vertical/horizontal navigation
- customizable row headers and event rendering
- React 18/19 compatible and SSR safe

## Status

Early prototype. The first committed component is intentionally small and dependency-light.

## Usage

```tsx
import { VirtualTimeline } from "react-virtual-timeline-grid";
import "react-virtual-timeline-grid/styles.css";

<VirtualTimeline
  rows={systems}
  events={deployments}
  initialStartMs={Date.now() - 12 * 60 * 60 * 1000}
  initialPxPerMs={0.00012}
  rowHeight={42}
  renderRowHeader={(row) => <strong>{row.label}</strong>}
  renderEvent={(event) => <span>{event.title}</span>}
/>
```

## Design notes

The time axis is not rendered as thousands of DOM columns. Item positions are calculated as:

```ts
x = (event.startMs - visibleStartMs) * pxPerMs
width = (event.endMs - event.startMs) * pxPerMs
```

Only visible rows and intersecting events are rendered. Zoom preserves an anchor timestamp:

```ts
anchorTime = visibleStartMs + anchorX / oldPxPerMs
newVisibleStartMs = anchorTime - anchorX / newPxPerMs
```

## Local development

```bash
npm install
npm run typecheck
npm run build
npm run dev
```
