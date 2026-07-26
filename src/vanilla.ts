import "./VirtualTimeline.css";
import { getEventLayout, getVisibleEvents, getVisibleRows, viewportTimeRange } from "./core";
import { makeTicks } from "./timeMath";
import type { TimelineEvent, TimelineRow } from "./types";

export interface VanillaTimelineOptions<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent> {
  rows: Row[];
  events: Event[];
  initialStartMs: number;
  initialPxPerMs?: number;
  rowHeight?: number;
  headerHeight?: number;
  rowHeaderWidth?: number;
  locale?: string;
  timeZone?: string;
  renderRowHeader?: (row: Row) => string | HTMLElement;
  renderEvent?: (event: Event) => string | HTMLElement;
}

export interface VanillaTimelineHandle<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent> {
  element: HTMLElement;
  update(options: Partial<VanillaTimelineOptions<Row, Event>>): void;
  destroy(): void;
}

const HORIZONTAL_SPACE = 2_000_000;
const INITIAL_SCROLL_LEFT = HORIZONTAL_SPACE / 2;

function appendContent(node: HTMLElement, content: string | HTMLElement | undefined) {
  if (content instanceof HTMLElement) node.append(content);
  else if (content != null) node.textContent = content;
}

export function createVirtualTimelineGrid<Row extends TimelineRow = TimelineRow, Event extends TimelineEvent = TimelineEvent>(container: HTMLElement, options: VanillaTimelineOptions<Row, Event>): VanillaTimelineHandle<Row, Event> {
  let opts = { initialPxPerMs: 0.00012, rowHeight: 42, headerHeight: 44, rowHeaderWidth: 220, ...options };
  let scrollTop = 0;
  let scrollLeft = INITIAL_SCROLL_LEFT;
  const root = document.createElement("div");
  root.className = "vtg";
  root.style.setProperty("--vtg-row-header-width", `${opts.rowHeaderWidth}px`);
  root.style.setProperty("--vtg-header-height", `${opts.headerHeight}px`);
  root.innerHTML = `<div class="vtg__corner">Resources</div><div class="vtg__time-header"></div><div class="vtg__row-header-pane"></div><div class="vtg__body-scroll"><div class="vtg__spacer"><div class="vtg__canvas"></div></div></div>`;
  container.append(root);
  const header = root.querySelector(".vtg__time-header") as HTMLElement;
  const rowPane = root.querySelector(".vtg__row-header-pane") as HTMLElement;
  const scroll = root.querySelector(".vtg__body-scroll") as HTMLElement;
  const spacer = root.querySelector(".vtg__spacer") as HTMLElement;
  const canvas = root.querySelector(".vtg__canvas") as HTMLElement;
  rowPane.style.overflow = "hidden";
  scroll.scrollLeft = INITIAL_SCROLL_LEFT;

  function render() {
    const width = scroll.clientWidth || 1;
    const height = scroll.clientHeight || 1;
    const pxPerMs = opts.initialPxPerMs ?? 0.00012;
    const rowHeight = opts.rowHeight ?? 42;
    const totalHeight = Math.max(opts.rows.length * rowHeight, height + 1);
    spacer.style.width = canvas.style.width = `${HORIZONTAL_SPACE}px`;
    spacer.style.height = canvas.style.height = `${totalHeight}px`;
    if (scrollLeft === INITIAL_SCROLL_LEFT && scroll.scrollLeft !== INITIAL_SCROLL_LEFT) {
      scroll.scrollLeft = INITIAL_SCROLL_LEFT;
      scrollLeft = scroll.scrollLeft;
    }
    const range = viewportTimeRange({ initialStartMs: opts.initialStartMs, scrollLeft, scrollTop, width, height, pxPerMs, originScrollLeft: INITIAL_SCROLL_LEFT });
    const rowIndexById = new Map(opts.rows.map((row, index) => [row.id, index]));
    const visible = getVisibleRows(opts.rows, scrollTop, height, rowHeight, 8);
    const visibleIds = new Set(visible.rows.map((row) => row.id));
    const events = getVisibleEvents(opts.events, visibleIds, rowIndexById, range.startMs, range.endMs).events;
    header.innerHTML = `<div style="width:${HORIZONTAL_SPACE}px;height:${opts.headerHeight}px;position:relative"></div>`;
    const headerInner = header.firstElementChild as HTMLElement;
    rowPane.innerHTML = `<div style="height:${totalHeight}px;position:relative"></div>`;
    const rowInner = rowPane.firstElementChild as HTMLElement;
    canvas.innerHTML = "";
    for (const tick of makeTicks(range.startMs, range.endMs, pxPerMs, opts.locale, opts.timeZone)) {
      const tickEl = document.createElement("div");
      tickEl.className = `vtg__header-tick ${tick.major ? "vtg__header-tick--major" : ""}`;
      tickEl.style.left = `${INITIAL_SCROLL_LEFT + (tick.timeMs - opts.initialStartMs) * pxPerMs}px`;
      tickEl.style.height = `${opts.headerHeight}px`;
      tickEl.textContent = tick.label;
      headerInner.append(tickEl);
    }
    visible.rows.forEach((row, i) => {
      const rowTop = (visible.firstRow + i) * rowHeight;
      const rowHeader = document.createElement("div");
      rowHeader.className = "vtg__row-header";
      rowHeader.style.top = `${rowTop - scrollTop}px`;
      rowHeader.style.height = `${rowHeight}px`;
      appendContent(rowHeader, opts.renderRowHeader ? opts.renderRowHeader(row) : String(row.label ?? row.id));
      rowInner.append(rowHeader);
      const rowEl = document.createElement("div");
      rowEl.className = "vtg__row";
      rowEl.style.top = `${rowTop}px`;
      rowEl.style.height = rowHeader.style.height;
      canvas.append(rowEl);
    });
    for (const event of events) {
      const rowIndex = rowIndexById.get(event.rowId);
      if (rowIndex == null) continue;
      const layout = getEventLayout(event, rowIndex, opts.initialStartMs, INITIAL_SCROLL_LEFT, pxPerMs, rowHeight);
      const eventEl = document.createElement("div");
      eventEl.className = "vtg__event";
      Object.assign(eventEl.style, { left: `${layout.left}px`, top: `${layout.top}px`, width: `${layout.width}px`, height: `${layout.height}px` });
      appendContent(eventEl, opts.renderEvent ? opts.renderEvent(event) : String(event.title ?? event.id));
      canvas.append(eventEl);
    }
  }

  const onScroll = () => { scrollTop = scroll.scrollTop; scrollLeft = scroll.scrollLeft; rowPane.scrollTop = 0; header.scrollLeft = scrollLeft; render(); };
  scroll.addEventListener("scroll", onScroll);
  render();

  return {
    element: root,
    update(next) { opts = { ...opts, ...next }; render(); },
    destroy() { scroll.removeEventListener("scroll", onScroll); root.remove(); },
  };
}
