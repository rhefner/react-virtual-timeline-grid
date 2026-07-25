import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { VirtualTimeline, type TimelineEvent, type TimelineRow, type TimelineZoomModifierKey } from "../src";
import "../src/VirtualTimeline.css";
import "./style.css";

const now = Date.now();
const rows: TimelineRow[] = Array.from({ length: 10_000 }, (_, index) => ({
  id: `system-${index}`,
  label: `system-${String(index).padStart(5, "0")}`,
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
  return (
    <main>
      <header>
        <h1>react-virtual-timeline-grid</h1>
        <p>10k rows / 80k events. Wheel scrolls vertically. Shift+wheel scrolls horizontally. The selected modifier + wheel zooms around the pointer.</p>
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
      </header>
      <VirtualTimeline rows={rows} events={events} initialStartMs={now - 12 * 60 * 60 * 1000} initialPxPerMs={0.00012} rowHeight={42} zoomWheelModifier={zoomModifier} renderEvent={(event) => <span>{event.title}</span>} />
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
