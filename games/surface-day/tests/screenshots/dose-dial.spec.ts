import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { collectTextBoxes, overlaps } from "./layout";

const here = dirname(fileURLToPath(import.meta.url));
const OUTPUT = join(here, "output");
mkdirSync(OUTPUT, { recursive: true });

/** The required sizes (GDD Sections 2 and 19). */
const SIZES = [
  { name: "phone-800x450", width: 800, height: 450 },
  { name: "tablet-1080x607", width: 1080, height: 607 },
  { name: "desktop-1920x1080", width: 1920, height: 1080 },
] as const;

const MIN_BODY_TEXT_PX_AT_800 = 14;

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
}

async function openGame(page: Page, query = "") {
  await page.goto(`/?platform=mock${query}`);
  await expect(page.getByTestId("dose-value")).toHaveText(/\d/);
  await page.waitForFunction(() => window.__surfaceDay !== undefined);
}

async function checkLayout(page: Page, width: number, height: number) {
  const boxes = await collectTextBoxes(page);
  expect(boxes.length).toBeGreaterThanOrEqual(6);
  for (const b of boxes) {
    expect.soft(b.clipped, `"${b.text}" is clipped`).toBe(false);
    expect.soft(b.left, `"${b.text}" left edge`).toBeGreaterThanOrEqual(0);
    expect.soft(b.top, `"${b.text}" top edge`).toBeGreaterThanOrEqual(0);
    expect.soft(b.right, `"${b.text}" right edge`).toBeLessThanOrEqual(width);
    expect.soft(b.bottom, `"${b.text}" bottom edge`).toBeLessThanOrEqual(height);
    if (width === 800) {
      expect.soft(b.fontSize, `"${b.text}" font size at 800×450`).toBeGreaterThanOrEqual(MIN_BODY_TEXT_PX_AT_800);
    }
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      expect.soft(overlaps(a, b), `"${a.text}" overlaps "${b.text}"`).toBe(false);
    }
  }
}

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test("starts on frame one with a live dose dial and readable text", async ({ page }) => {
      const errors = trackErrors(page);
      await openGame(page);

      // No menu, no start button: the dial is already counting.
      const info = await page.evaluate(() => ({
        platform: window.__surfaceDay!.platform,
        renderer: window.__surfaceDay!.renderer,
      }));
      expect(info.platform).toBe("mock");
      expect(info.renderer).toBe("pixi");
      await expect(page.locator("#scene canvas")).toBeVisible();
      await expect(page.getByTestId("next-halving")).toHaveText(/Next halving \d+:\d\d/);
      await expect(page.getByTestId("year")).toHaveText(/Year \d+\.\d\d/);
      await expect(page.getByTestId("next-threshold")).toHaveText("Ring 1 opens at 200");

      const yearBefore = await page.getByTestId("year").textContent();
      const doseBefore = await page.getByTestId("dose-value").textContent();
      await page.waitForTimeout(1500);
      expect(await page.getByTestId("year").textContent()).not.toBe(yearBefore);
      expect(await page.getByTestId("dose-value").textContent()).not.toBe(doseBefore);

      await checkLayout(page, size.width, size.height);
      await page.screenshot({ path: join(OUTPUT, `${size.name}.png`) });
      expect(errors).toEqual([]);
    });

    test("stays readable with the longest threshold text", async ({ page }) => {
      await openGame(page, "&year=80");
      await expect(page.getByTestId("next-threshold")).toHaveText("Surface Day possible at 2.0");
      await checkLayout(page, size.width, size.height);
      await page.screenshot({ path: join(OUTPUT, `${size.name}-late.png`) });
    });
  });
}

test.describe("behaviour", () => {
  test.use({ viewport: { width: 800, height: 450 } });

  test("the first halving countdown matches the GDD opening (0:40 at the start)", async ({ page }) => {
    // Freeze time so the opening values can be read exactly, then step it forward.
    const t0 = new Date("2026-12-07T09:00:00Z");
    await page.clock.install({ time: t0 });
    await page.clock.pauseAt(new Date(t0.getTime() + 1000));
    await page.goto("/?platform=mock&reset");
    await expect(page.getByTestId("next-halving")).toHaveText("Next halving 0:40");
    // D(0.55) = 738.47 by the GDD formula.
    await expect(page.getByTestId("dose-value")).toHaveText("738");
    await expect(page.getByTestId("year")).toHaveText("Year 0.55");
    await page.clock.runFor(3000);
    await expect(page.getByTestId("next-halving")).toHaveText("Next halving 0:37");
    await expect(page.getByTestId("dose-value")).toHaveText("726"); // GDD Section 3, 0:03
  });

  test("progress is saved and restored on reload", async ({ page }) => {
    await page.goto("/?platform=mock&reset");
    await expect(page.getByTestId("dose-value")).toHaveText(/\d/);
    await page.waitForTimeout(2000);
    const tickBefore = await page.evaluate(() => (window.__surfaceDay!.snapshot() as { tick: number }).tick);
    expect(tickBefore).toBeGreaterThan(10);
    // Hiding the tab triggers a save (hard rule 6).
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.goto("/?platform=mock");
    await page.waitForFunction(() => window.__surfaceDay !== undefined);
    const tickAfter = await page.evaluate(() => (window.__surfaceDay!.snapshot() as { tick: number }).tick);
    expect(tickAfter).toBeGreaterThanOrEqual(tickBefore);
  });

  test("the built game opens straight from disk (file://)", async ({ page }) => {
    const errors = trackErrors(page);
    const indexHtml = resolve(here, "../../dist/index.html");
    await page.goto(pathToFileURL(indexHtml).href);
    await expect(page.getByTestId("dose-value")).toHaveText(/\d/);
    await expect(page.locator("#scene canvas")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
