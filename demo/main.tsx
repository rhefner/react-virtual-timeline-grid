import React from "react";
import { createRoot } from "react-dom/client";
import { VirtualTimeline, type TimelineEvent, type TimelineRow } from "../src";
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
  return (
    <main>
      <header>
        <h1>react-virtual-timeline-grid</h1>
        <p>10k rows / 80k events. Scroll both directions. Hold Ctrl/Cmd and wheel to zoom around the pointer.</p>
      </header>
      <VirtualTimeline rows={rows} events={events} initialStartMs={now - 12 * 60 * 60 * 1000} initialPxPerMs={0.00012} rowHeight={42} renderEvent={(event) => <span>{event.title}</span>} />
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
