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
/** CI runners render software WebGL two to three times slower than a dev machine. */
const SLOW = process.env.CI ? 2 : 1;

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
  await expect(page.getByTestId("topbar")).toBeVisible();
  await expect(page.getByTestId("letter-first-house")).toBeVisible();
  await page.waitForTimeout(SETTLE_MS);
}

/** Tap a tile on the 3D island (by its sim index). */
async function tapTile(page: Page, tile: number) {
  const pt = await page.evaluate((t) => window.__ripple?.tilePoint(t), tile);
  expect(pt).toBeTruthy();
  await page.mouse.click(pt!.x, pt!.y);
}

/** Follow the tutorial: tap the suggested spot and build there. */
async function build(page: Page, kind: string) {
  const tile = await page.evaluate((k) => window.__ripple?.suggest(k) ?? -1, kind);
  expect(tile, `a spot for ${kind}`).toBeGreaterThanOrEqual(0);
  // A villager walking over the plot takes the tap (their card opens): close it and tap again.
  for (let attempt = 0; attempt < 4; attempt++) {
    await tapTile(page, tile);
    const opened = await page
      .getByTestId("build-menu")
      .waitFor({ timeout: 10_000 })
      .then(() => true)
      .catch(() => false);
    if (opened) break;
    await page.keyboard.press("Escape");
  }
  await expect(page.getByTestId("build-menu")).toBeVisible({ timeout: 30_000 });
  const option = page.getByTestId(`build-${kind}`);
  if (!(await option.isVisible())) {
    // The menu has tabs (homes, food, industry, defence): find the one with this building.
    for (const tab of await page.locator("[data-testid^=tab-]").all()) {
      await tab.click();
      if (await option.isVisible()) break;
    }
  }
  await option.click();
  await expect(page.getByTestId("build-menu")).toBeHidden();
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
    test.setTimeout(180_000 * SLOW);

    test("opens straight into play, readable, with the 3D island", async ({ page }) => {
      const errors = trackErrors(page);
      await openGame(page);
      expect(await page.evaluate(() => window.__ripple?.renderer)).toBe("three");
      await expect(page.getByTestId("hint")).toBeVisible();
      await page.keyboard.press("Space");
      await checkLayout(page, size.width, size.height);
      await page.screenshot({ path: join(OUTPUT, `${size.name}-start.png`) });

      const tile = await page.evaluate(() => window.__ripple?.suggest("house") ?? -1);
      await tapTile(page, tile);
      await expect(page.getByTestId("build-menu")).toBeVisible({ timeout: 30_000 });
      await checkLayout(page, size.width, size.height);
      await page.screenshot({ path: join(OUTPUT, `${size.name}-build-menu.png`) });
      expect(errors).toEqual([]);
    });
  });
}

test.describe("play a timeline", () => {
  test.use({ viewport: { width: 1080, height: 607 } });
  test.setTimeout(1_200_000 * SLOW);

  test("build a village, foresee the flood, rewind, meet a villager", async ({ page }) => {
    const errors = trackErrors(page);
    await openGame(page);
    for (const kind of ["house", "woodcutter", "farm"]) {
      await build(page, kind);
      await page.evaluate(() => window.__ripple?.skip(2));
    }
    await page.evaluate(() => window.__ripple?.skip(4));
    await build(page, "house");
    await build(page, "fisher");
    const s1 = await page.evaluate(() => window.__ripple!.state());
    expect(s1.buildings.filter((b) => b.built).length).toBeGreaterThanOrEqual(4);

    // The flood of 1931 shows on the timeline and glows on the land before it comes.
    await page.evaluate(() => window.__ripple?.skip(1930 - window.__ripple.state().year));
    expect(await page.evaluate(() => window.__ripple?.glowTiles())).toBeGreaterThan(0);
    await page.waitForTimeout(SETTLE_MS);
    await page.screenshot({ path: join(OUTPUT, "play-flood-warning.png") });

    // Rewind ten years: time goes back, the charge is spent.
    await page.evaluate(() => window.__ripple?.skip(2));
    const before = await page.evaluate(() => window.__ripple!.state());
    await page.getByTestId("rewind").click();
    await expect(page.getByTestId("rewind-pop")).toBeVisible();
    await checkLayout(page, 1080, 607);
    await page.getByTestId("rewind-10").click();
    const after = await page.evaluate(() => window.__ripple!.state());
    expect(after.year).toBeLessThan(before.year);
    expect(after.charges).toBe(before.charges - 1);
    await page.waitForTimeout(SETTLE_MS);
    await page.screenshot({ path: join(OUTPUT, "play-rewound.png") });

    // Tap a villager: their card tells their story, and the camera can follow them.
    const id = await page.evaluate(() => window.__ripple!.villagers()[0]);
    await page.waitForTimeout(SETTLE_MS);
    const vp = await page.evaluate((v) => window.__ripple?.villagerPoint(v ?? -1), id);
    expect(vp).toBeTruthy();
    await page.mouse.click(vp!.x, vp!.y);
    await expect(page.getByTestId("villager-card")).toBeVisible();
    await checkLayout(page, 1080, 607);
    await page.screenshot({ path: join(OUTPUT, "play-villager.png") });
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("villager-card")).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("raise a city, open the journal, reach the end, sail to Fernholm", async ({ page }) => {
    const errors = trackErrors(page);
    await openGame(page);
    // A small village first (placed directly: the first test covers building by hand).
    for (const kind of ["house", "woodcutter", "farm", "house"]) await page.evaluate((k) => window.__ripple?.place(k), kind);
    await page.evaluate(() => window.__ripple?.skip(6));

    // The City era: the late buildings stand on the island (granted, so the test stays short).
    await page.evaluate(() => window.__ripple?.grant({ wood: 900, stone: 900, gold: 300, tools: 60, food: 300 }, 4));
    for (const kind of ["workshop", "market", "school", "lighthouse", "clocktower", "wonder"]) await build(page, kind);
    await page.evaluate(() => window.__ripple?.skip(12));
    const s2 = await page.evaluate(() => window.__ripple!.state());
    expect(s2.buildings.filter((b) => b.built && ["clocktower", "wonder", "lighthouse"].includes(b.kind)).length).toBeGreaterThanOrEqual(2);
    await page.waitForTimeout(SETTLE_MS);
    await page.screenshot({ path: join(OUTPUT, "play-city.png") });

    // The Chronicle lists what this player has discovered.
    await page.getByTestId("chronicle-btn").click();
    await expect(page.getByTestId("chronicle")).toBeVisible();
    await expect(page.getByTestId("picker")).toBeVisible();
    await page.screenshot({ path: join(OUTPUT, "play-journal-timelines.png") });
    await page.getByTestId("journal-chronicle").click();
    await checkLayout(page, 1080, 607);
    await page.screenshot({ path: join(OUTPUT, "play-chronicle.png") });
    await page.getByTestId("chronicle-close").click();

    // Play on to the end of the timeline.
    await page.evaluate(() => window.__ripple?.skip(220));
    await expect(page.getByTestId("end")).toBeVisible({ timeout: 60_000 });
    await checkLayout(page, 1080, 607);
    await page.screenshot({ path: join(OUTPUT, "play-end.png") });
    // A rewarded ad (the mock plays a one-second pretend ad) doubles the run's Chrono, once.
    const double = page.getByTestId("ad-double");
    if (await double.count()) {
      await double.click();
      await expect(double).toBeHidden({ timeout: 10_000 });
    }
    const buy = page.locator("[data-testid^=buy-]:not([disabled])").first();
    if (await buy.count()) await buy.click();
    await page.getByTestId("new-run").click();
    await expect(page.getByTestId("end")).toBeHidden();
    expect((await page.evaluate(() => window.__ripple!.state())).year).toBe(1900);

    // A finished timeline opens Fernholm: retire, sail there (the scene is rebuilt for the new island).
    await page.evaluate(() => window.__ripple?.skip(220));
    await expect(page.getByTestId("end")).toBeVisible({ timeout: 60_000 });
    await page.getByTestId("island-fernholm").click();
    await page.waitForFunction(() => window.__ripple !== undefined && document.querySelector(".sight-label")?.textContent?.includes("Fernholm"), null, { timeout: 60_000 });
    await page.waitForTimeout(SETTLE_MS);
    await page.screenshot({ path: join(OUTPUT, "play-fernholm.png") });
    expect(errors).toEqual([]);
  });
});
