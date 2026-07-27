// @vitest-environment jsdom

import "@radix-ui/themes/styles.css";
import { Box, Theme } from "@radix-ui/themes";
import { cva } from "class-variance-authority";
import clsx from "clsx";
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";
import { act, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { twMerge } from "tailwind-merge";
import { createRoot as createSolidRoot, createSignal } from "solid-js";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ChakraTimeline, ChakraVirtualTimeline, VirtualTimeline, type TimelineEvent, type TimelineRow } from "../../src";
import { createVirtualTimelineGrid } from "../../src/vanilla";

const start = Date.UTC(2026, 0, 1);
const rows: TimelineRow[] = [{ id: "a", label: "Alpha" }];
const events: TimelineEvent[] = [{ id: "e", rowId: "a", startMs: start, endMs: start + 60_000, title: "Event" }];

class ResizeObserverMock {
  observe() {}
  disconnect() {}
}

describe("framework and styling compatibility", () => {
  it("lets Solid own lifecycle while using the vanilla adapter", () => {
    const container = document.createElement("div");
    document.body.append(container);
    createSolidRoot((dispose) => {
      const [rowLabel] = createSignal("Solid row");
      const handle = createVirtualTimelineGrid(container, { rows: [{ id: "solid", label: rowLabel() }], events: [], initialStartMs: start });
      expect(container.querySelector(".vtg__row-header")?.textContent).toContain("Solid row");
      handle.destroy();
      dispose();
    });
    expect(container.childElementCount).toBe(0);
    container.remove();
  });

  it("renders inside Radix Themes without adapter API changes", () => {
    const html = renderToString(
      <Theme>
        <Box className="radix-shell">
          <VirtualTimeline rows={rows} events={events} initialStartMs={start} />
        </Box>
      </Theme>,
    );
    expect(html).toContain("vtg");
    expect(html).toContain("radix-shell");
  });

  it("lets Chakra users replace graph parts with custom subcomponents", () => {
    const EventPart = ({ event, children }: ComponentProps<typeof ChakraTimeline.Event> & { event: TimelineEvent }) => <ChakraTimeline.Event data-slot="event" event={event}>{children}</ChakraTimeline.Event>;
    const RowCell = ({ row, children, ...props }: ComponentProps<typeof ChakraTimeline.RowCell> & { row: TimelineRow }) => <ChakraTimeline.RowCell data-row={row.id} data-slot="row-cell" row={row} {...props}>{children}</ChakraTimeline.RowCell>;
    const html = renderToString(
      <ChakraProvider value={defaultSystem}>
        <ChakraVirtualTimeline components={{ Event: EventPart, RowCell }} header={<span data-slot="header">custom header</span>} rows={rows} events={events} initialStartMs={start} />
      </ChakraProvider>,
    );
    expect(html).toContain("data-slot=\"header\"");
    expect(html).toContain("data-slot=\"event\"");
    expect(html).toContain("data-slot=\"row-cell\"");
  });

  it("accepts Tailwind/shadcn-style class composition without losing timeline classes", () => {
    const eventClass = cva("rounded-md border bg-sky-500 text-white", { variants: { state: { active: "shadow-lg", muted: "opacity-70" } } });
    const shellClass = twMerge(clsx("rounded-xl border bg-background text-foreground", false && "hidden"));
    const html = renderToString(
      <VirtualTimeline
        rows={rows}
        events={[{ ...events[0], className: eventClass({ state: "active" }) }]}
        initialStartMs={start}
        className={shellClass}
        renderEvent={(event) => <span className="text-xs font-medium">{event.title}</span>}
      />,
    );
    expect(html).toContain("rounded-xl border bg-background text-foreground");
    expect(html).toContain("rounded-md border bg-sky-500 text-white");
    expect(html).toContain("vtg__event");
  });

  it("fires an event click callback once through the timeline hit target", async () => {
    globalThis.ResizeObserver ??= ResizeObserverMock as unknown as typeof ResizeObserver;
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement("div");
    document.body.append(container);
    const onEventClick = vi.fn();
    const root = createRoot(container);

    await act(async () => {
      root.render(<VirtualTimeline rows={rows} events={events} initialStartMs={start} onEventClick={onEventClick} />);
    });

    container.querySelector<HTMLButtonElement>(".vtg__event")?.click();
    expect(onEventClick).toHaveBeenCalledTimes(1);
    expect(onEventClick.mock.calls[0][0]).toMatchObject({ id: "e" });

    await act(async () => root.unmount());
    container.remove();
  });
});
