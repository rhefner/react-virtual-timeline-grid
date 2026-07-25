import { expect, test } from "@playwright/test";

test("renders rows/events and custom left columns", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("react-virtual-timeline-grid")).toBeVisible();
  await expect(page.getByText("Zoom wheel modifier")).toBeVisible();
  await expect(page.locator(".vtg__column-header", { hasText: "System" })).toBeVisible();
  await expect(page.locator(".vtg__event").first()).toBeVisible();
  await expect(page.locator(".vtg__event")).toHaveCount(await page.locator(".vtg__event").count());
});

test("wheel behavior: normal vertical, shift horizontal, configured modifier zoom", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop wheel semantics are covered in the desktop project");
  await page.goto("/");
  const body = page.locator(".vtg__body-scroll");
  const box = await body.boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.move(box!.x + 500, box!.y + 250);

  const read = () => page.evaluate(() => {
    const scroll = document.querySelector(".vtg__body-scroll") as HTMLDivElement;
    const event = document.querySelector(".vtg__event") as HTMLDivElement;
    return { scrollTop: scroll.scrollTop, scrollLeft: scroll.scrollLeft, eventWidth: event.getBoundingClientRect().width };
  });

  const before = await read();
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(100);
  const vertical = await read();
  expect(vertical.scrollTop).toBeGreaterThan(before.scrollTop);
  expect(vertical.scrollLeft).toBe(before.scrollLeft);

  await page.keyboard.down("Shift");
  await page.mouse.wheel(0, 500);
  await page.keyboard.up("Shift");
  await page.waitForTimeout(100);
  const horizontal = await read();
  expect(horizontal.scrollLeft).toBeGreaterThan(vertical.scrollLeft);
  expect(horizontal.eventWidth).toBe(vertical.eventWidth);

  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -500);
  await page.keyboard.up("Control");
  await page.waitForTimeout(200);
  const zoomed = await read();
  expect(zoomed.eventWidth).toBeGreaterThan(horizontal.eventWidth);
});

test("left columns can be hidden and row header can be resized", async ({ page }) => {
  await page.goto("/");
  const grid = page.locator(".vtg");
  await expect(grid).not.toHaveClass(/vtg--row-header-hidden/);
  await page.getByLabel("show left columns").uncheck();
  await expect(grid).toHaveClass(/vtg--row-header-hidden/);
  await page.getByLabel("show left columns").check();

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
});

test("touch pinch zoom increases event width", async ({ page, isMobile }) => {
  test.skip(!isMobile, "pinch test runs in mobile/touch project");
  await page.goto("/");
  const body = page.locator(".vtg__body-scroll");
  const box = await body.boundingBox();
  expect(box).not.toBeNull();
  const before = await page.locator(".vtg__event").first().boundingBox();
  await page.touchscreen.tap(box!.x + 220, box!.y + 220);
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
  await page.waitForTimeout(200);
  const after = await page.locator(".vtg__event").first().boundingBox();
  expect(after!.width).toBeGreaterThan(before!.width);
});
