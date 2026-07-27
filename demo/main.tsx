import { ChakraProvider, defaultSystem, Theme } from "@chakra-ui/react";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ChakraTimeline, ChakraVirtualTimeline, VirtualTimeline, type TimelineEvent, type TimelineRow, type TimelineViewport, type TimelineZoomModifierKey, type VirtualTimelineHandle } from "../src";
import { createVirtualTimelineGrid, type VanillaTimelineCellClick, type VanillaTimelineHandle } from "../src/vanilla";
import "../src/VirtualTimeline.css";
import "./style.css";

type DemoRow = TimelineRow & { kind: "api" | "worker" | "db"; region: string };
type FrameworkMode = "react" | "chakra" | "vanilla";
type DemoColorMode = "dark" | "light";

const now = Date.now();
const kinds: DemoRow["kind"][] = ["api", "worker", "db"];
const regions = ["iad", "sfo", "dfw", "lhr", "nrt"];
const rows: DemoRow[] = Array.from({ length: 10_000 }, (_, index) => ({
  id: `system-${index}`,
  label: `system-${String(index).padStart(5, "0")}`,
  kind: kinds[index % kinds.length],
  region: regions[index % regions.length],
  height: index % 11 === 0 ? 56 : 42,
}));

const colors = ["#38bdf8", "#22c55e", "#f97316", "#a78bfa", "#ef4444"];

function getDemoTimelineTheme(colorMode: DemoColorMode) {
  return colorMode === "dark" ? {
    bg: "#020617",
    panel: "#0f172a",
    line: "rgba(148, 163, 184, 0.22)",
    lineStrong: "rgba(56, 189, 248, 0.52)",
    text: "#e2e8f0",
    muted: "#94a3b8",
    event: "#0891b2",
    eventText: "#ffffff",
    radius: "12px",
    font: "system-ui, sans-serif",
  } : {
    bg: "#f8fafc",
    panel: "#ffffff",
    line: "rgba(15, 23, 42, 0.16)",
    lineStrong: "rgba(14, 116, 144, 0.46)",
    text: "#0f172a",
    muted: "#475569",
    event: "#0891b2",
    eventText: "#ffffff",
    radius: "12px",
    font: "system-ui, sans-serif",
  };
}

const events: TimelineEvent[] = Array.from({ length: 80_000 }, (_, index) => {
  const row = index < 1_000 ? index % 40 : Math.floor((index * 37) % rows.length);
  const start = now + ((index * 23) % (36 * 60)) * 60_000 - 12 * 60 * 60_000;
  const duration = (15 + ((index * 97) % 360)) * 60_000;
  return { id: `event-${index}`, rowId: `system-${row}`, startMs: start, endMs: start + duration, title: `job-${index}`, color: colors[index % colors.length] };
});

function VanillaPreview({ demoEvents, demoRows, onCellClick, onHandleReady, rowHeaderHidden, stackOverlaps, theme, zoomWheelModifier, onViewportChange }: { demoEvents: TimelineEvent[]; demoRows: DemoRow[]; onCellClick: (cell: VanillaTimelineCellClick<DemoRow, TimelineEvent>) => void; onHandleReady: (handle: VanillaTimelineHandle<DemoRow, TimelineEvent> | null) => void; rowHeaderHidden: boolean; stackOverlaps: boolean; theme: ReturnType<typeof getDemoTimelineTheme>; zoomWheelModifier: TimelineZoomModifierKey; onViewportChange: (viewport: TimelineViewport) => void }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    const textCell = (value: string, className?: string) => {
      const span = document.createElement("span");
      if (className) span.className = className;
      span.textContent = value;
      return span;
    };
    const handle = createVirtualTimelineGrid(ref.current, {
      rows: demoRows,
      events: demoEvents,
      initialStartMs: now - 12 * 60 * 60 * 1000,
      initialPxPerMs: 0.00012,
      rowHeight: (row) => row.height ?? 42,
      eventStacking: stackOverlaps ? "stack" : "overlay",
      eventLaneHeight: 24,
      eventLaneGap: 4,
      rowHeaderHidden,
      rowHeaderWidth: 348,
      theme,
      zoomWheelModifier,
      onCellClick,
      onViewportChange,
      rowColumns: [
        { id: "system", header: "System", width: 180, renderCell: (row) => String(row.label) },
        { id: "kind", header: "Kind", width: 92, renderCell: (row) => textCell(row.kind.toUpperCase(), `badge kind-${row.kind}`) },
        { id: "region", header: "Region", width: 76, renderCell: (row) => row.region },
      ],
      renderEvent: (event) => String(event.title ?? event.id),
    });
    onHandleReady(handle);
    return () => {
      onHandleReady(null);
      handle.destroy();
    };
  }, [demoEvents, demoRows, onCellClick, onHandleReady, onViewportChange, rowHeaderHidden, stackOverlaps, theme, zoomWheelModifier]);
  return <div className="demo-framework-panel" data-testid="vanilla-preview" ref={ref} />;
}

function App() {
  const demoParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const timelineRef = useRef<VirtualTimelineHandle | null>(null);
  const vanillaHandleRef = useRef<VanillaTimelineHandle<DemoRow, TimelineEvent> | null>(null);
  const [zoomModifier, setZoomModifier] = useState<TimelineZoomModifierKey>("ctrlOrMeta");
  const [showColumns, setShowColumns] = useState(() => demoParams.get("columns") !== "0");
  const [viewport, setViewport] = useState<TimelineViewport | null>(null);
  const [framework, setFramework] = useState<FrameworkMode>("react");
  const [colorMode, setColorMode] = useState<DemoColorMode>("dark");
  const [stackOverlaps, setStackOverlaps] = useState(true);
  const [lastClick, setLastClick] = useState("click a row/time cell or event");
  const showEmptyState = demoParams.get("empty") === "1";
  const rowHeaderResizable = demoParams.get("resizable") !== "0";
  const demoRows = showEmptyState ? [] : rows;
  const demoEvents = showEmptyState ? [] : events;
  const fmt = useMemo(() => new Intl.DateTimeFormat("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }), []);
  const demoTimelineTheme = useMemo(() => getDemoTimelineTheme(colorMode), [colorMode]);
  const rowColumns = useMemo(() => [
    { id: "system", header: "System", width: 180, renderCell: (row: DemoRow) => row.label },
    { id: "kind", header: "Kind", width: 92, renderCell: (row: DemoRow) => <span className={`badge kind-${row.kind}`}>{row.kind}</span> },
    { id: "region", header: "Region", width: 76, renderCell: (row: DemoRow) => row.region },
  ], []);
  const renderEvent = useCallback((event: TimelineEvent) => <span>{event.title}</span>, []);
  const onCellClick = useCallback((cell: { event?: TimelineEvent; row: DemoRow; timeMs: number }) => {
    const kind = cell.event ? `event ${cell.event.id}` : "empty cell";
    setLastClick(`${kind} · ${cell.row.id} · ${fmt.format(cell.timeMs)}`);
  }, [fmt]);
  const currentZoomHandle = useCallback(() => framework === "vanilla" ? vanillaHandleRef.current : timelineRef.current, [framework]);
  const zoomIn = useCallback(() => currentZoomHandle()?.zoomIn(), [currentZoomHandle]);
  const zoomOut = useCallback(() => currentZoomHandle()?.zoomOut(), [currentZoomHandle]);
  const zoomReset = useCallback(() => currentZoomHandle()?.zoomToPxPerMs(0.00012), [currentZoomHandle]);
  const setVanillaHandle = useCallback((handle: VanillaTimelineHandle<DemoRow, TimelineEvent> | null) => { vanillaHandleRef.current = handle; }, []);
  const timelineProps = {
    rows: demoRows,
    events: demoEvents,
    initialStartMs: now - 12 * 60 * 60 * 1000,
    initialPxPerMs: 0.00012,
    emptyContent: "No timeline rows match the current demo view.",
    rowHeight: (row: DemoRow) => row.height ?? 42,
    eventStacking: stackOverlaps ? "stack" as const : "overlay" as const,
    eventLaneHeight: 24,
    eventLaneGap: 4,
    rowHeaderHidden: !showColumns,
    rowHeaderResizable,
    zoomWheelModifier: zoomModifier,
    theme: demoTimelineTheme,
    onCellClick,
    onViewportChange: setViewport,
    rowColumns,
    renderEvent,
  };
  const timeline = <VirtualTimeline {...timelineProps} ref={timelineRef} />;
  const renderedTimeline = framework === "chakra" ? (
    <Theme appearance={colorMode} colorPalette="cyan" hasBackground>
      <ChakraVirtualTimeline<DemoRow, TimelineEvent> {...timelineProps} ref={timelineRef} colorPalette="cyan" components={{ Event: ChakraTimeline.Event, RowCell: ChakraTimeline.RowCell }} header={<strong>Composable Chakra timeline parts</strong>} partProps={{ event: { shadow: "sm" }, graphFrame: { bg: "bg.subtle" }, header: { color: "cyan.fg", fontWeight: "bold" }, root: { p: "2", shadow: "lg" }, rowCell: { color: "fg" } }} theme={undefined} />
    </Theme>
  ) : timeline;
  return (
    <Theme appearance={colorMode} colorPalette="cyan" hasBackground>
      <main data-theme={colorMode}>
      <header>
        <h1>react-virtual-timeline-grid</h1>
        <p>Framework-agnostic core + real React, Chakra UI, and vanilla adapter demos. Click cells/events, stack overlaps into lanes, drag/keyboard-resize left columns, and zoom with wheel/touch.</p>
        <label className="demo-control" htmlFor="framework-view">
          Framework view
          <select id="framework-view" value={framework} onChange={(event) => setFramework(event.target.value as FrameworkMode)}>
            <option value="react">React adapter</option>
            <option value="chakra">Chakra UI demo</option>
            <option value="vanilla">Vanilla/static JS adapter</option>
          </select>
        </label>
        <label className="demo-control" htmlFor="color-mode">
          Color mode
          <select id="color-mode" value={colorMode} onChange={(event) => setColorMode(event.target.value as DemoColorMode)}>
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
        </label>
        <label className="demo-control" htmlFor="zoom-wheel-modifier">
          Zoom wheel modifier
          <select id="zoom-wheel-modifier" value={zoomModifier} onChange={(event) => setZoomModifier(event.target.value as TimelineZoomModifierKey)}>
            <option value="ctrlOrMeta">Ctrl/Cmd</option>
            <option value="ctrl">Ctrl</option>
            <option value="meta">Cmd/Meta</option>
            <option value="alt">Alt/Option</option>
            <option value="shift">Shift</option>
            <option value="none">No modifier</option>
          </select>
        </label>
        <div aria-label="Programmatic zoom controls" className="demo-control demo-zoom-actions" role="group">
          <button onClick={zoomOut} type="button">Zoom out</button>
          <button onClick={zoomReset} type="button">Reset zoom</button>
          <button onClick={zoomIn} type="button">Zoom in</button>
        </div>
        <label className="demo-control">
          <input checked={showColumns} onChange={(event) => setShowColumns(event.target.checked)} type="checkbox" /> show left columns
        </label>
        <label className="demo-control">
          <input checked={stackOverlaps} onChange={(event) => setStackOverlaps(event.target.checked)} type="checkbox" /> stack overlapping events
        </label>
        <output aria-live="polite" className="demo-viewport" data-testid="viewport-readout">
          {viewport ? `visible ${fmt.format(viewport.startMs)}–${fmt.format(viewport.endMs)} · zoom ${viewport.pxPerMs.toExponential(2)} · row ${Math.floor(viewport.scrollTop / 42)} · x ${Math.round(viewport.scrollLeft ?? 0)}px` : "visible window pending"}
        </output>
        <output aria-live="polite" className="demo-viewport" data-testid="cell-click-readout">{lastClick}</output>
        <p className="demo-hints">Keyboard: focus the grid, arrows pan, PageUp/PageDown page rows, +/- zoom. Drag or focus the left divider to resize columns.</p>
      </header>
      {framework === "vanilla" ? <VanillaPreview demoEvents={demoEvents} demoRows={demoRows} onCellClick={onCellClick} onHandleReady={setVanillaHandle} onViewportChange={setViewport} rowHeaderHidden={!showColumns} stackOverlaps={stackOverlaps} theme={demoTimelineTheme} zoomWheelModifier={zoomModifier} /> : renderedTimeline}
      </main>
    </Theme>
  );
}

createRoot(document.getElementById("root")!).render(<ChakraProvider value={defaultSystem}><App /></ChakraProvider>);
