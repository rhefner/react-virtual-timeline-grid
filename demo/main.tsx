import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { VirtualTimeline, type TimelineEvent, type TimelineRow, type TimelineZoomModifierKey } from "../src";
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
  const [zoomModifier, setZoomModifier] = useState<TimelineZoomModifierKey>("ctrlOrMeta");
  const [showColumns, setShowColumns] = useState(true);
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
      </header>
      <VirtualTimeline
        rows={rows}
        events={events}
        initialStartMs={now - 12 * 60 * 60 * 1000}
        initialPxPerMs={0.00012}
        rowHeight={42}
        rowHeaderHidden={!showColumns}
        zoomWheelModifier={zoomModifier}
        rowColumns={[
          { id: "system", header: "System", width: 180, renderCell: (row) => row.label },
          { id: "kind", header: "Kind", width: 92, renderCell: (row) => <span className={`badge kind-${row.kind}`}>{row.kind}</span> },
          { id: "region", header: "Region", width: 76, renderCell: (row) => row.region },
        ]}
        renderEvent={(event) => <span>{event.title}</span>}
      />
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
