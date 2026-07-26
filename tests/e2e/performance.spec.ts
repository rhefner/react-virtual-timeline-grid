import { expect, test } from "@playwright/test";

test("large demo stays within render budget", async ({ page }) => {
  const marks: number[] = [];
  page.on("console", (msg) => {
    const text = msg.text();
    if (text.startsWith("vtg-perf:")) marks.push(Number(text.slice("vtg-perf:".length)));
  });
  const started = Date.now();
  await page.goto("/");
  await page.locator(".vtg__event").first().waitFor();
  const initialMs = Date.now() - started;
  const counts = await page.evaluate(() => ({ events: document.querySelectorAll(".vtg__event").length, rows: document.querySelectorAll(".vtg__row").length }));
  expect(counts.events).toBeGreaterThan(0);
  expect(counts.rows).toBeLessThan(80);
  expect(initialMs).toBeLessThan(5_000);

  const body = page.locator(".vtg__body-scroll");
  const scrollStarted = Date.now();
  for (let i = 0; i < 8; i++) await body.evaluate((el) => { el.scrollTop += 750; el.dispatchEvent(new Event("scroll", { bubbles: true })); });
  await expect.poll(async () => body.evaluate((el) => el.scrollTop)).toBeGreaterThan(5_000);
  expect(Date.now() - scrollStarted).toBeLessThan(2_000);
});
