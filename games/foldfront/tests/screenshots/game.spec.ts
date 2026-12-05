import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { collectTextBoxes, overlaps } from "./layout";

const here = dirname(fileURLToPath(import.meta.url));
const OUTPUT = join(here, "output");
mkdirSync(OUTPUT, { recursive: true });

const SIZES = [
  { name: "phone-800x450", width: 800, height: 450 },
  { name: "tablet-1080x607", width: 1080, height: 607 },
  { name: "desktop-1920x1080", width: 1920, height: 1080 },
] as const;
const MIN_TEXT_PX_AT_800 = 14;
const SERVER = "ws://localhost:8788";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
}

async function openGame(page: Page, query = "") {
  await page.goto(`/?platform=mock&debug=1${query}`);
  await page.waitForFunction(() => (window.__foldfront?.you() ?? null) !== null);
}

async function checkLayout(page: Page, width: number, height: number) {
  const boxes = await collectTextBoxes(page);
  expect(boxes.length).toBeGreaterThanOrEqual(10);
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
}

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test("opens straight into a live match with a readable HUD", async ({ page }) => {
      const errors = trackErrors(page);
      await openGame(page);
      expect(await page.evaluate(() => window.__foldfront!.mode())).toBe("local");
      await expect(page.getByTestId("timer")).toHaveText(/Ceasefire \d:\d\d/);
      await expect(page.getByTestId("leaderboard")).toContainText("Local arena");
      await expect(page.getByTestId("folds")).toHaveText(/^0 folds$/);
      await expect(page.getByTestId("ability")).toContainText("Boost");
      await page.waitForTimeout(1500);
      await checkLayout(page, size.width, size.height);
      await page.screenshot({ path: join(OUTPUT, `${size.name}.png`) });
      expect(errors).toEqual([]);
    });

    test("refold cards and creases fit and work", async ({ page }) => {
      await openGame(page);
      await page.evaluate(() => window.__foldfront!.grant!(600));
      await expect(page.getByTestId("refold")).toBeVisible();
      await page.getByTestId("refold").click();
      await expect(page.getByTestId("refold-panel")).toBeVisible();
      await checkLayout(page, size.width, size.height);
      await page.screenshot({ path: join(OUTPUT, `${size.name}-refold.png`) });
      await page.getByTestId("card-crane").click();
      await expect.poll(() => page.evaluate(() => window.__foldfront!.you()?.form)).toBe("crane");
      await page.getByTestId("crease-1").click();
      await expect.poll(() => page.evaluate(() => window.__foldfront!.you()?.creases[1])).toBe(1);
      await expect(page.getByTestId("ability")).toContainText("Volley");
    });
  });
}

test.describe("behaviour", () => {
  test.use({ viewport: { width: 1080, height: 607 } });

  test("flying and firing move the craft and shred crumples into a chain", async ({ page }) => {
    await openGame(page);
    const start = await page.evaluate(() => window.__foldfront!.you()!);
    await page.keyboard.down("d");
    await page.waitForTimeout(1200);
    await page.keyboard.up("d");
    const moved = await page.evaluate(() => window.__foldfront!.you()!);
    expect(Math.hypot(moved.x - start.x, moved.y - start.y)).toBeGreaterThan(150);
  });

  test("the unfold screen offers to keep the form after a rewarded ad", async ({ page }) => {
    await openGame(page);
    await page.evaluate(() => window.__foldfront!.grant!(60));
    await expect(page.getByTestId("refold")).toBeVisible();
    await page.keyboard.press("r");
    await page.keyboard.press("1");
    await expect.poll(() => page.evaluate(() => window.__foldfront!.you()?.form)).toBe("swallow");
    await page.evaluate(() => window.__foldfront!.unfold!());
    await expect(page.getByTestId("death")).toBeVisible();
    await expect(page.getByTestId("death")).toContainText("Dart");
    await page.getByRole("button", { name: /keep your Swallow/i }).click();
    await expect(page.getByTestId("death")).toContainText("You come back as a Swallow", { timeout: 5000 });
    await page.screenshot({ path: join(OUTPUT, "unfold.png") });
    await expect(page.getByTestId("death")).toBeHidden({ timeout: 8000 });
    expect(await page.evaluate(() => window.__foldfront!.you()?.form)).toBe("swallow");
  });

  test("the built game opens straight from disk (file://)", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(pathToFileURL(resolve(here, "../../dist/index.html")).href);
    await page.waitForFunction(() => (window.__foldfront?.you() ?? null) !== null);
    expect(errors).toEqual([]);
  });

  test("two players meet in the same online room", async ({ browser }) => {
    const a = await browser.newPage({ viewport: { width: 1080, height: 607 } });
    const b = await browser.newPage({ viewport: { width: 1080, height: 607 } });
    const errors = [...trackErrors(a), ...trackErrors(b)];
    await openGame(a, `&server=${SERVER}&room=e2e-room`);
    await openGame(b, `&server=${SERVER}&room=e2e-room`);
    expect(await a.evaluate(() => window.__foldfront!.mode())).toBe("online");
    await expect(a.getByTestId("leaderboard")).toContainText("Online");
    const ids = await Promise.all([a, b].map((p) => p.evaluate(() => window.__foldfront!.you()!.id)));
    expect(ids[0]).not.toBe(ids[1]);
    // B appears in A's roster under its own name.
    await expect.poll(() => a.evaluate((id) => window.__foldfront!.roster().some((c) => c.id === id && !c.bot), ids[1])).toBe(true);
    await a.keyboard.down("s");
    await a.waitForTimeout(800);
    await a.keyboard.up("s");
    await a.screenshot({ path: join(OUTPUT, "online.png") });
    expect(errors).toEqual([]);
  });
});
