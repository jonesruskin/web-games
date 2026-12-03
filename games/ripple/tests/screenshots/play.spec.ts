import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { collectTextBoxes, overlaps } from "./layout";

const here = dirname(fileURLToPath(import.meta.url));
const OUTPUT = join(here, "output");
mkdirSync(OUTPUT, { recursive: true });

/** The required sizes (studio rules, GDD Section 9). */
const SIZES = [
  { name: "phone-800x450", width: 800, height: 450 },
  { name: "tablet-1080x607", width: 1080, height: 607 },
  { name: "desktop-1920x1080", width: 1920, height: 1080 },
] as const;

const MIN_TEXT_PX_AT_800 = 14;
const MIN_TAP_PX = 44;
/** The software renderer on CI draws a frame in about a second: give the scene time to settle. */
const SETTLE_MS = 2500;

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
}

async function openGame(page: Page) {
  // `hq` keeps the resolution fixed: software rendering would otherwise lower it.
  await page.goto("/?platform=mock&reset&hq");
  await page.waitForFunction(() => window.__ripple !== undefined);
  await expect(page.getByTestId("commission-card")).toBeVisible();
  await page.waitForTimeout(SETTLE_MS);
}

async function checkLayout(page: Page, width: number, height: number) {
  const boxes = await collectTextBoxes(page);
  expect(boxes.length).toBeGreaterThanOrEqual(5);
  for (const b of boxes) {
    expect.soft(b.clipped, `"${b.text}" is clipped`).toBe(false);
    expect.soft(b.left, `"${b.text}" left edge`).toBeGreaterThanOrEqual(0);
    expect.soft(b.top, `"${b.text}" top edge`).toBeGreaterThanOrEqual(0);
    expect.soft(b.right, `"${b.text}" right edge`).toBeLessThanOrEqual(width);
    expect.soft(b.bottom, `"${b.text}" bottom edge`).toBeLessThanOrEqual(height);
    if (width === 800) expect.soft(b.fontSize, `"${b.text}" font size at 800×450`).toBeGreaterThanOrEqual(MIN_TEXT_PX_AT_800);
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      expect.soft(overlaps(a, b), `"${a.text}" overlaps "${b.text}"`).toBe(false);
    }
  }
  // One round trip: the software renderer makes every call into the page slow.
  const targets = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("#ui button")).flatMap((b) => {
      const r = b.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || getComputedStyle(b).visibility === "hidden") return [];
      return [{ label: b.textContent?.trim() || b.getAttribute("aria-label") || "button", size: Math.min(r.width, r.height) }];
    }),
  );
  for (const t of targets) expect.soft(t.size, `"${t.label}" tap target`).toBeGreaterThanOrEqual(MIN_TAP_PX);
}

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.use({ viewport: { width: size.width, height: size.height } });
    test.setTimeout(180_000);

    test("opens straight into play, readable, with the 3D island", async ({ page }) => {
      const errors = trackErrors(page);
      await openGame(page);
      expect(await page.evaluate(() => window.__ripple?.renderer)).toBe("three");
      await checkLayout(page, size.width, size.height);
      await page.screenshot({ path: join(OUTPUT, `${size.name}-start.png`) });

      await page.getByTestId("dial-input").fill("1990");
      await page.waitForTimeout(SETTLE_MS);
      await checkLayout(page, size.width, size.height);
      await page.screenshot({ path: join(OUTPUT, `${size.name}-1990.png`) });
      expect(errors).toEqual([]);
    });
  });
}

test.describe("play a letter", () => {
  test.use({ viewport: { width: 800, height: 450 } });
  test.setTimeout(240_000);

  test("rewind, plant a seed, watch the century change, read the ledger", async ({ page }) => {
    const errors = trackErrors(page);
    await openGame(page);
    await expect(page.getByTestId("exists")).toHaveText(/never born/i);

    await page.getByTestId("dial-input").fill("1905");
    await page.waitForTimeout(500);
    const pt = await page.evaluate(() => window.__ripple?.tilePoint(49));
    expect(pt).toBeTruthy();
    await page.mouse.click(pt!.x, pt!.y);
    await expect(page.getByTestId("nudge-menu")).toBeVisible({ timeout: 30_000 });
    await checkLayout(page, 800, 450);
    await page.screenshot({ path: join(OUTPUT, "phone-800x450-menu.png") });

    await page.getByTestId("nudge-plant").click({ noWaitAfter: true });
    await expect(page.getByTestId("result")).toBeVisible({ timeout: 180_000 });
    await expect(page.getByTestId("result-title")).toContainText(/exists/i);
    await expect(page.getByTestId("ledger")).toContainText("1905");
    await checkLayout(page, 800, 450);
    await page.screenshot({ path: join(OUTPUT, "phone-800x450-result.png") });
    expect(await page.evaluate(() => window.__ripple?.view().complete)).toBe(true);
    expect(errors).toEqual([]);
  });
});
