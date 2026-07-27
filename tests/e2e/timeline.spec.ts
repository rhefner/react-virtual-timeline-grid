import { expect, test, type Page } from "@playwright/test";

const readViewport = (page: Page) => page.evaluate(() => {
  const scroll = document.querySelector(".vtg__body-scroll") as HTMLDivElement;
  const event = document.querySelector(".vtg__event") as HTMLDivElement | null;
  return { scrollTop: scroll.scrollTop, scrollLeft: scroll.scrollLeft, eventWidth: event?.getBoundingClientRect().width ?? 0 };
});

test("renders rows/events and custom left columns", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("react-virtual-timeline-grid")).toBeVisible();
  await expect(page.getByText("Zoom wheel modifier")).toBeVisible();
  await expect(page.locator(".vtg__column-header", { hasText: "System" })).toBeVisible();
  await expect(page.locator(".vtg__column-header", { hasText: "System" })).toHaveAttribute("role", "columnheader");
  await expect(page.locator(".vtg__row-header").first()).toHaveAttribute("aria-rowindex", "1");
  await expect(page.locator(".vtg__row-cell").first()).toHaveAttribute("role", "rowheader");
  await expect(page.locator(".vtg__row-cell").nth(1)).toHaveAttribute("role", "gridcell");
  await expect(page.locator(".vtg__row-cell").nth(1)).toHaveAttribute("aria-colindex", "2");
  await expect(page.locator(".vtg__event").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Timeline viewport" })).toHaveAttribute("aria-roledescription", "timeline");
  await expect(page.locator(".vtg__event").first()).not.toHaveAttribute("aria-rowindex");
  await expect(page.getByRole("region", { name: "Timeline viewport" })).toHaveAttribute("aria-keyshortcuts", /ArrowUp/);
  await expect(page.getByRole("region", { name: "Timeline viewport" })).toHaveAccessibleDescription(/Use arrow keys to pan/);
  await expect(page.getByTestId("viewport-readout")).toContainText("visible");
  await expect(page.getByTestId("viewport-readout")).toContainText(/x \d+px/);
  expect(await page.locator(".vtg__event").count()).toBeGreaterThan(0);
});

test("color mode toggle themes React, Chakra, and vanilla examples", async ({ page }) => {
  await page.goto("/");
  for (const mode of ["react", "chakra", "vanilla"] as const) {
    await page.getByLabel("Framework view").selectOption(mode);
    const root = mode === "vanilla" ? page.locator("[data-testid='vanilla-preview'] .vtg") : page.locator(".vtg").first();
    await expect(root).toBeVisible();
    const dark = await root.evaluate((node) => getComputedStyle(node).backgroundColor);
    await page.getByLabel("Color mode").selectOption("light");
    const light = await root.evaluate((node) => getComputedStyle(node).backgroundColor);
    expect(light).not.toBe(dark);
    await page.getByLabel("Color mode").selectOption("dark");
    await expect.poll(async () => root.evaluate((node) => getComputedStyle(node).backgroundColor)).toBe(dark);
  }
});

test("programmatic zoom buttons work across React, Chakra, and vanilla adapters", async ({ page }) => {
  await page.goto("/");
  for (const mode of ["react", "chakra", "vanilla"] as const) {
    await page.getByLabel("Framework view").selectOption(mode);
    const eventLocator = mode === "vanilla" ? page.locator("[data-testid='vanilla-preview'] .vtg__event").first() : page.locator(".vtg__event").first();
    await expect(eventLocator).toBeVisible();
    const before = (await eventLocator.boundingBox())!.width;
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect.poll(async () => (await eventLocator.boundingBox())?.width ?? 0).toBeGreaterThan(before);
    const zoomed = (await eventLocator.boundingBox())!.width;
    await page.getByRole("button", { name: "Zoom out" }).click();
    await expect.poll(async () => (await eventLocator.boundingBox())?.width ?? Number.POSITIVE_INFINITY).toBeLessThan(zoomed);
    await page.getByRole("button", { name: "Reset zoom" }).click();
    await expect(page.getByTestId("viewport-readout")).toContainText("zoom 1.20e-4");
  }
});

test("unstacked overlay keeps event bars equal height across variable rows", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop viewport has enough visible variable-row event samples for overlay height regression coverage");
  await page.goto("/");
  await page.getByLabel("stack overlapping events").uncheck();
  for (const mode of ["react", "chakra", "vanilla"] as const) {
    await page.getByLabel("Framework view").selectOption(mode);
    const body = mode === "vanilla" ? page.locator("[data-testid='vanilla-preview'] .vtg__body-scroll") : page.locator(".vtg__body-scroll");
    await body.evaluate((node) => { (node as HTMLElement).scrollTop = 1_650; node.dispatchEvent(new Event("scroll", { bubbles: true })); });
    const events = mode === "vanilla" ? page.locator("[data-testid='vanilla-preview'] .vtg__event") : page.locator(".vtg__event");
    await expect(events.first()).toBeVisible();
    const heights = await events.evaluateAll((nodes) => nodes.slice(0, 12).map((node) => Math.round(node.getBoundingClientRect().height)));
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
  }
});

test("announces empty state without rendering event cells", async ({ page }) => {
  await page.goto("/?empty=1");
  const viewport = page.getByRole("region", { name: "Timeline viewport" });
  await expect(viewport).toHaveAccessibleDescription(/Use arrow keys to pan/);
  await expect(page.locator(".vtg__empty")).toHaveAttribute("role", "status");
  await expect(page.locator(".vtg__empty")).toContainText("No timeline rows match the current demo view.");
  await expect(page.locator(".vtg__event")).toHaveCount(0);
});

test("wheel behavior: normal vertical, shift horizontal, configured modifier zoom", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop wheel semantics are covered in the desktop project");
  await page.goto("/");
  const body = page.locator(".vtg__body-scroll");
  const box = await body.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + 500, box!.y + 250);

  const before = await readViewport(page);
  await page.mouse.wheel(0, 500);
  await expect.poll(async () => (await readViewport(page)).scrollTop).toBeGreaterThan(before.scrollTop);
  const vertical = await readViewport(page);
  expect(vertical.scrollTop).toBeGreaterThan(before.scrollTop);
  expect(vertical.scrollLeft).toBe(before.scrollLeft);

  await page.keyboard.down("Shift");
  await page.mouse.wheel(0, 500);
  await page.keyboard.up("Shift");
  await expect.poll(async () => (await readViewport(page)).scrollLeft).toBeGreaterThan(vertical.scrollLeft);
  const horizontal = await readViewport(page);
  expect(horizontal.scrollLeft).toBeGreaterThan(vertical.scrollLeft);

  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -500);
  await page.keyboard.up("Control");
  await expect.poll(async () => (await readViewport(page)).eventWidth).toBeGreaterThan(horizontal.eventWidth);
  const zoomed = await readViewport(page);
  expect(zoomed.eventWidth).toBeGreaterThan(horizontal.eventWidth);
});

test("graph body can be click-drag panned in React and vanilla adapters", async ({ page, isMobile }) => {
  test.skip(isMobile, "mouse drag panning is covered in desktop; touch keeps native pan/pinch behavior");
  await page.goto("/");
  for (const mode of ["react", "vanilla"] as const) {
    await page.getByLabel("Framework view").selectOption(mode);
    const body = mode === "vanilla" ? page.locator("[data-testid='vanilla-preview'] .vtg__body-scroll") : page.locator(".vtg__body-scroll");
    const box = await body.boundingBox();
    expect(box).not.toBeNull();
    const before = await body.evaluate((node) => ({ left: (node as HTMLElement).scrollLeft, top: (node as HTMLElement).scrollTop }));
    await body.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      node.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, clientX: rect.left + 900, clientY: rect.top + 260, pointerId: 7, pointerType: "mouse" }));
      window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, button: 0, clientX: rect.left + 740, clientY: rect.top + 120, pointerId: 7, pointerType: "mouse" }));
      window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0, clientX: rect.left + 740, clientY: rect.top + 120, pointerId: 7, pointerType: "mouse" }));
    });
    await expect.poll(async () => body.evaluate((node) => ({ left: (node as HTMLElement).scrollLeft, top: (node as HTMLElement).scrollTop }))).toEqual(expect.objectContaining({ left: expect.any(Number), top: expect.any(Number) }));
    const after = await body.evaluate((node) => ({ left: (node as HTMLElement).scrollLeft, top: (node as HTMLElement).scrollTop }));
    expect(after.left).toBeGreaterThan(before.left + 80);
    expect(after.top).toBeGreaterThan(before.top + 60);
  }
});

test("left columns can be hidden and row header can be resized", async ({ page, isMobile }) => {
  await page.goto("/");
  const grid = page.locator(".vtg");
  await expect(grid).not.toHaveClass(/vtg--row-header-hidden/);
  await page.getByLabel("show left columns").uncheck();
  await expect(grid).toHaveClass(/vtg--row-header-hidden/);
  await page.getByLabel("show left columns").check();

  test.skip(isMobile, "mouse resize semantics are covered in desktop; touch resize has a dedicated mobile test");

  const before = await page.locator(".vtg__corner").boundingBox();
  const resizer = page.locator(".vtg__row-resizer");
  const box = await resizer.boundingBox();
  expect(before).not.toBeNull();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + 3, box!.y + 40);
  await page.mouse.down();
  await page.mouse.move(box!.x + 80, box!.y + 40);
  await page.mouse.up();
  const after = await page.locator(".vtg__corner").boundingBox();
  expect(after!.width).toBeGreaterThan(before!.width + 40);

  const shrinkBox = await resizer.boundingBox();
  expect(shrinkBox).not.toBeNull();
  await page.mouse.move(shrinkBox!.x + 3, shrinkBox!.y + 40);
  await page.mouse.down();
  await page.mouse.move(shrinkBox!.x - 130, shrinkBox!.y + 40);
  await page.mouse.up();
  const shrunk = await page.locator(".vtg__corner").boundingBox();
  expect(shrunk!.width).toBeLessThan(after!.width - 80);
});

test("demo URL params can start with hidden or locked row headers", async ({ page }) => {
  await page.goto("/?columns=0&resizable=0");
  const grid = page.locator(".vtg");
  await expect(grid).toHaveClass(/vtg--row-header-hidden/);
  await expect(page.getByLabel("show left columns")).not.toBeChecked();
  await expect(page.getByRole("separator", { name: "Resize row header" })).toHaveCount(0);

  await page.getByLabel("show left columns").check();
  await expect(grid).not.toHaveClass(/vtg--row-header-hidden/);
  await expect(page.getByRole("separator", { name: "Resize row header" })).toHaveCount(0);
});

test("left column resize works with touch pointer events", async ({ page, isMobile }) => {
  test.skip(!isMobile, "touch resize test runs in mobile/touch project");
  await page.goto("/");
  const before = await page.locator(".vtg__corner").boundingBox();
  await page.evaluate(() => {
    const resizer = document.querySelector(".vtg__row-resizer") as HTMLElement;
    const rect = resizer.getBoundingClientRect();
    const dispatch = (type: string, x: number) => resizer.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 5, pointerType: "touch", clientX: x, clientY: rect.top + 80 }));
    dispatch("pointerdown", rect.left + rect.width / 2);
    window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, cancelable: true, pointerId: 5, pointerType: "touch", clientX: rect.left + rect.width / 2 + 90, clientY: rect.top + 80 }));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true, pointerId: 5, pointerType: "touch", clientX: rect.left + rect.width / 2 + 90, clientY: rect.top + 80 }));
  });
  await expect.poll(async () => (await page.locator(".vtg__corner").boundingBox())!.width).toBeGreaterThan(before!.width + 50);
  const after = await page.locator(".vtg__corner").boundingBox();
  expect(after!.width).toBeGreaterThan(before!.width + 50);

  await page.evaluate(() => {
    const resizer = document.querySelector(".vtg__row-resizer") as HTMLElement;
    const rect = resizer.getBoundingClientRect();
    const startX = rect.left + rect.width / 2;
    resizer.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId: 6, pointerType: "touch", clientX: startX, clientY: rect.top + 80 }));
    window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, cancelable: true, pointerId: 6, pointerType: "touch", clientX: startX - 140, clientY: rect.top + 80 }));
    window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true, pointerId: 6, pointerType: "touch", clientX: startX - 140, clientY: rect.top + 80 }));
  });
  await expect.poll(async () => (await page.locator(".vtg__corner").boundingBox())!.width).toBeLessThan(after!.width - 80);
  const shrunk = await page.locator(".vtg__corner").boundingBox();
  expect(shrunk!.width).toBeLessThan(after!.width - 80);
});

test("row header resizer is keyboard accessible", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard resize is covered in desktop browser project");
  await page.goto("/");
  const resizer = page.getByRole("separator", { name: "Resize row header" });
  await expect(resizer).toHaveAttribute("aria-orientation", "vertical");
  const before = await page.locator(".vtg__corner").boundingBox();
  await resizer.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  const grown = await page.locator(".vtg__corner").boundingBox();
  expect(grown!.width).toBeGreaterThan(before!.width + 20);
  await expect(resizer).toHaveAttribute("aria-valuenow", String(Math.round(grown!.width)));
  await expect(resizer).toHaveAttribute("aria-valuetext", `${Math.round(grown!.width)} pixels`);
  await page.keyboard.press("Home");
  const min = await page.locator(".vtg__corner").boundingBox();
  expect(min!.width).toBeLessThan(grown!.width - 100);
  await expect(resizer).toHaveAttribute("aria-valuenow", String(Math.round(min!.width)));
  await page.keyboard.press("End");
  const max = await page.locator(".vtg__corner").boundingBox();
  expect(max!.width).toBeGreaterThan(min!.width + 300);
  await expect(resizer).toHaveAttribute("aria-valuenow", String(Math.round(max!.width)));
});

test("timeline viewport supports keyboard pan and zoom", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard viewport controls are covered in desktop browser project");
  await page.goto("/");
  const body = page.getByLabel("Timeline viewport");
  await body.focus();
  const read = () => page.evaluate(() => {
    const scroll = document.querySelector(".vtg__body-scroll") as HTMLDivElement;
    const event = document.querySelector(".vtg__event") as HTMLDivElement;
    return { scrollTop: scroll.scrollTop, scrollLeft: scroll.scrollLeft, eventWidth: event.getBoundingClientRect().width };
  });
  const before = await read();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  const panned = await read();
  expect(panned.scrollTop).toBeGreaterThan(before.scrollTop);
  expect(panned.scrollLeft).toBeGreaterThan(before.scrollLeft);
  await page.keyboard.press("+");
  await expect.poll(async () => (await read()).eventWidth).toBeGreaterThan(panned.eventWidth);
  const zoomed = await read();
  expect(zoomed.eventWidth).toBeGreaterThan(panned.eventWidth);
  await page.keyboard.press("-");
  await expect.poll(async () => (await read()).eventWidth).toBeLessThan(zoomed.eventWidth);
  const zoomedOut = await read();
  expect(zoomedOut.eventWidth).toBeLessThan(zoomed.eventWidth);
});

test("headers stay visually synced with body scroll", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    const scroll = document.querySelector(".vtg__body-scroll") as HTMLDivElement;
    scroll.scrollTop = 900;
    scroll.scrollLeft += 700;
    scroll.dispatchEvent(new Event("scroll", { bubbles: true }));
  });
  await expect.poll(async () => page.evaluate(() => {
    const scroll = document.querySelector(".vtg__body-scroll") as HTMLDivElement;
    const rowMatrix = new DOMMatrixReadOnly(getComputedStyle((document.querySelector(".vtg__row-header-layer") as HTMLElement)).transform);
    const timeMatrix = new DOMMatrixReadOnly(getComputedStyle((document.querySelector(".vtg__time-header > div") as HTMLElement)).transform);
    return Math.round(rowMatrix.m42) === -scroll.scrollTop && Math.round(timeMatrix.m41) === -scroll.scrollLeft;
  })).toBe(true);
  const synced = await page.evaluate(() => {
    const scroll = document.querySelector(".vtg__body-scroll") as HTMLDivElement;
    const rowMatrix = new DOMMatrixReadOnly(getComputedStyle((document.querySelector(".vtg__row-header-layer") as HTMLElement)).transform);
    const timeMatrix = new DOMMatrixReadOnly(getComputedStyle((document.querySelector(".vtg__time-header > div") as HTMLElement)).transform);
    return { scrollTop: scroll.scrollTop, scrollLeft: scroll.scrollLeft, rowHeaderY: rowMatrix.m42, timeHeaderX: timeMatrix.m41 };
  });
  expect(Math.round(synced.rowHeaderY)).toBe(-synced.scrollTop);
  expect(Math.round(synced.timeHeaderX)).toBe(-synced.scrollLeft);
});

test("touch pinch zoom increases event width", async ({ page, isMobile }) => {
  test.skip(!isMobile, "pinch test runs in mobile/touch project");
  await page.goto("/");
  const body = page.locator(".vtg__body-scroll");
  const box = await body.boundingBox();
  expect(box).not.toBeNull();
  const before = await page.locator(".vtg__event").first().boundingBox();
  await page.evaluate(() => {
    const el = document.querySelector(".vtg__body-scroll") as HTMLElement;
    const rect = el.getBoundingClientRect();
    const dispatch = (type: string, id: number, x: number, y: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: "touch", clientX: rect.left + x, clientY: rect.top + y }));
    dispatch("pointerdown", 1, 180, 220);
    dispatch("pointerdown", 2, 260, 220);
    dispatch("pointermove", 1, 120, 220);
    dispatch("pointermove", 2, 320, 220);
    dispatch("pointerup", 1, 120, 220);
    dispatch("pointerup", 2, 320, 220);
  });
  await expect.poll(async () => (await page.locator(".vtg__event").first().boundingBox())?.width ?? 0).toBeGreaterThan(before!.width);
});

test("framework toggle, cell clicks, and stacked overlap lanes render", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Framework view")).toHaveValue("react");
  await page.evaluate(() => {
    const grid = document.querySelector(".vtg__body-scroll") as HTMLElement;
    const rect = grid.getBoundingClientRect();
    grid.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: rect.left + 120, clientY: rect.top + 80 }));
  });
  await expect(page.getByTestId("cell-click-readout")).not.toContainText("click a row/time cell");

  const rowHeights = await page.locator(".vtg__row").evaluateAll((rows) => rows.slice(0, 6).map((row) => row.getBoundingClientRect().height));
  expect(Math.max(...rowHeights)).toBeGreaterThan(42);

  await page.getByLabel("Framework view").selectOption("chakra");
  await expect(page.getByLabel("Framework view")).toHaveValue("chakra");
  await expect(page.locator(".vtg")).toBeVisible();
  const chakraReadout = await page.getByTestId("cell-click-readout").textContent();
  await page.evaluate(() => {
    const grid = document.querySelector(".vtg__body-scroll") as HTMLElement;
    const rect = grid.getBoundingClientRect();
    grid.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: rect.left + 220, clientY: rect.top + 180 }));
  });
  await expect.poll(async () => page.getByTestId("cell-click-readout").textContent()).not.toBe(chakraReadout);
  await page.getByLabel("Framework view").selectOption("vanilla");
  await expect(page.getByTestId("vanilla-preview").locator(".vtg")).toBeVisible();
  await expect(page.locator("[data-testid='vanilla-preview'] .vtg__body-scroll")).toHaveAttribute("aria-roledescription", "timeline");
  await expect(page.locator("[data-testid='vanilla-preview'] .vtg__body-scroll")).toHaveAttribute("aria-keyshortcuts", /ArrowUp/);
  await expect(page.locator("[data-testid='vanilla-preview'] .vtg__row-header").first()).toHaveAttribute("aria-rowindex", "1");
  const vanillaReadout = await page.getByTestId("cell-click-readout").textContent();
  await page.locator("[data-testid='vanilla-preview'] .vtg__body-scroll").evaluate((grid) => {
    const rect = grid.getBoundingClientRect();
    grid.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: rect.left + 260, clientY: rect.top + 220 }));
  });
  await expect.poll(async () => page.getByTestId("cell-click-readout").textContent()).not.toBe(vanillaReadout);
  const vanillaHeights = await page.locator("[data-testid='vanilla-preview'] .vtg__row").evaluateAll((rows) => rows.slice(0, 6).map((row) => row.getBoundingClientRect().height));
  expect(Math.max(...vanillaHeights)).toBeGreaterThan(42);
  const beforeHeaders = await page.locator("[data-testid='vanilla-preview'] .vtg__row-header").evaluateAll((headers) => headers.slice(0, 3).map((header) => header.textContent));
  await page.locator("[data-testid='vanilla-preview'] .vtg__body-scroll").evaluate((scroll) => {
    scroll.scrollTop = 5_000;
    scroll.dispatchEvent(new Event("scroll", { bubbles: true }));
  });
  await expect.poll(async () => page.locator("[data-testid='vanilla-preview'] .vtg__row-header").evaluateAll((headers) => headers.slice(0, 3).map((header) => header.textContent))).not.toEqual(beforeHeaders);
  const visibleHeaderCount = await page.locator("[data-testid='vanilla-preview'] .vtg__row-header").evaluateAll((headers) => {
    const pane = document.querySelector("[data-testid='vanilla-preview'] .vtg__row-header-pane") as HTMLElement;
    const paneRect = pane.getBoundingClientRect();
    return headers.filter((header) => {
      const rect = header.getBoundingClientRect();
      return rect.bottom > paneRect.top && rect.top < paneRect.bottom && (header.textContent ?? "").trim().length > 0;
    }).length;
  });
  expect(visibleHeaderCount).toBeGreaterThanOrEqual(3);
});

test("overlay events use fixed lane height inside variable-height rows", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("stack overlapping events").uncheck();
  const firstRow = page.locator(".vtg__row").first();
  const rowBox = await firstRow.boundingBox();
  const eventBox = await firstRow.locator(".vtg__event").first().boundingBox();
  expect(rowBox).not.toBeNull();
  expect(eventBox).not.toBeNull();
  expect(Math.round(eventBox!.height)).toBe(24);
  expect(eventBox!.y).toBeGreaterThan(rowBox!.y);
  expect(eventBox!.y + eventBox!.height).toBeLessThan(rowBox!.y + rowBox!.height);
});
