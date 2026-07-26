import React, { useCallback, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { VirtualTimeline, type TimelineEvent, type TimelineRow, type TimelineViewport, type TimelineZoomModifierKey } from "../src";
import "../src/VirtualTimeline.css";
import "./style.css";

type DemoRow = TimelineRow & { kind: "api" | "worker" | "db"; region: string };

const now = Date.now();
const kinds: DemoRow["kind"][] = ["api", "worker", "db"];
const regions = ["iad", "sfo", "dfw", "lhr", "nrt"];
const rows: DemoRow[] = Array.from({ length: 10_000 }, (_, index) => ({
  id: `system-${index}`,
  label: `system-${String(index).padStart(5, "0")}`,
  kind: kinds[index % kinds.length],
  region: regions[index % regions.length],
}));

const colors = ["#38bdf8", "#22c55e", "#f97316", "#a78bfa", "#ef4444"];
const events: TimelineEvent[] = Array.from({ length: 80_000 }, (_, index) => {
  const row = index < 1_000 ? index % 40 : Math.floor((index * 37) % rows.length);
  const start = now + ((index * 23) % (36 * 60)) * 60_000 - 12 * 60 * 60_000;
  const duration = (15 + ((index * 97) % 360)) * 60_000;
  return { id: `event-${index}`, rowId: `system-${row}`, startMs: start, endMs: start + duration, title: `job-${index}`, color: colors[index % colors.length] };
});

function App() {
  const demoParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const [zoomModifier, setZoomModifier] = useState<TimelineZoomModifierKey>("ctrlOrMeta");
  const [showColumns, setShowColumns] = useState(() => demoParams.get("columns") !== "0");
  const [viewport, setViewport] = useState<TimelineViewport | null>(null);
  const showEmptyState = demoParams.get("empty") === "1";
  const rowHeaderResizable = demoParams.get("resizable") !== "0";
  const demoRows = showEmptyState ? [] : rows;
  const demoEvents = showEmptyState ? [] : events;
  const fmt = useMemo(() => new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }), []);
  const rowColumns = useMemo(() => [
    { id: "system", header: "System", width: 180, renderCell: (row: DemoRow) => row.label },
    { id: "kind", header: "Kind", width: 92, renderCell: (row: DemoRow) => <span className={`badge kind-${row.kind}`}>{row.kind}</span> },
    { id: "region", header: "Region", width: 76, renderCell: (row: DemoRow) => row.region },
  ], []);
  const renderEvent = useCallback((event: TimelineEvent) => <span>{event.title}</span>, []);
  return (
    <main>
      <header>
        <h1>react-virtual-timeline-grid</h1>
        <p>Framework-agnostic core + React adapter. Wheel scrolls vertically, Shift+wheel scrolls horizontally, selected modifier + wheel zooms around the pointer. Pinch on touchscreens zooms.</p>
        <label className="demo-control">
          Zoom wheel modifier
          <select value={zoomModifier} onChange={(event) => setZoomModifier(event.target.value as TimelineZoomModifierKey)}>
            <option value="ctrlOrMeta">Ctrl/Cmd</option>
            <option value="ctrl">Ctrl</option>
            <option value="meta">Cmd/Meta</option>
            <option value="alt">Alt/Option</option>
            <option value="shift">Shift</option>
            <option value="none">No modifier</option>
          </select>
        </label>
        <label className="demo-control">
          <input checked={showColumns} onChange={(event) => setShowColumns(event.target.checked)} type="checkbox" />
          show left columns
        </label>
        <output aria-live="polite" className="demo-viewport" data-testid="viewport-readout">
          {viewport
            ? `visible ${fmt.format(viewport.startMs)}–${fmt.format(viewport.endMs)} · zoom ${viewport.pxPerMs.toExponential(2)} · row ${Math.floor(viewport.scrollTop / 42)}`
            : "visible window pending"}
        </output>
        <p className="demo-hints">Keyboard: focus the grid, arrows pan, PageUp/PageDown page rows, +/- zoom. Drag or focus the left divider to resize columns.</p>
      </header>
      <VirtualTimeline
        rows={demoRows}
        events={demoEvents}
        initialStartMs={now - 12 * 60 * 60 * 1000}
        initialPxPerMs={0.00012}
        emptyContent="No timeline rows match the current demo view."
        rowHeight={42}
        rowHeaderHidden={!showColumns}
        rowHeaderResizable={rowHeaderResizable}
        zoomWheelModifier={zoomModifier}
        onViewportChange={setViewport}
        rowColumns={rowColumns}
        renderEvent={renderEvent}
      />
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
