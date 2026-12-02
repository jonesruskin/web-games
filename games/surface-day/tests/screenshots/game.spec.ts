import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { collectTextBoxes, visibleOverlaps } from "./layout";

const here = dirname(fileURLToPath(import.meta.url));
const OUTPUT = join(here, "output");
mkdirSync(OUTPUT, { recursive: true });

/** The required sizes (GDD Sections 2 and 19). */
const SIZES = [
  { name: "phone-800x450", width: 800, height: 450 },
  { name: "tablet-1080x607", width: 1080, height: 607 },
  { name: "desktop-1920x1080", width: 1920, height: 1080 },
] as const;

const MIN_TEXT_PX_AT_800 = 14;
const MIN_TAP_PX = 44;

type SD = NonNullable<Window["__surfaceDay"]>;
interface StateView {
  tick: number;
  rooms: { id: number; type: string; floor: number; col: number; buildTicks: number }[];
  dwellers: { id: number; founderId: string | null; job: number | null }[];
  expedition: unknown;
  stats: { births: number };
}
const state = (page: Page) => page.evaluate(() => (window.__surfaceDay as SD).state() as StateView);

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
}

async function skipIntro(page: Page) {
  const intro = page.getByTestId("intro");
  for (let i = 0; i < 10 && (await intro.count()) > 0; i++) await intro.click({ timeout: 2000 }).catch(() => {});
  await expect(intro).toHaveCount(0);
}

async function openGame(page: Page, query = "") {
  await page.goto(`/?platform=mock&reset${query}`);
  await page.waitForFunction(() => window.__surfaceDay !== undefined);
  await skipIntro(page);
  await expect(page.getByTestId("dose-value")).toHaveText(/\d/);
}

async function checkLayout(page: Page, width: number, height: number, minTexts = 8) {
  const boxes = await collectTextBoxes(page);
  expect(boxes.length).toBeGreaterThanOrEqual(minTexts);
  for (const b of boxes) {
    expect.soft(b.clipped, `"${b.text}" is clipped`).toBe(false);
    expect.soft(b.left, `"${b.text}" left edge`).toBeGreaterThanOrEqual(-0.5);
    expect.soft(b.top, `"${b.text}" top edge`).toBeGreaterThanOrEqual(-0.5);
    expect.soft(b.right, `"${b.text}" right edge`).toBeLessThanOrEqual(width + 0.5);
    expect.soft(b.bottom, `"${b.text}" bottom edge`).toBeLessThanOrEqual(height + 0.5);
    if (width === 800) expect.soft(b.fontSize, `"${b.text}" font size at 800×450`).toBeGreaterThanOrEqual(MIN_TEXT_PX_AT_800);
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      expect.soft(await visibleOverlaps(page, a, b), `"${a.text}" overlaps "${b.text}"`).toBe(false);
    }
  }
  // Every visible button is at least 44 px tall and wide (GDD Section 18).
  const small = await page.evaluate((min) => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("#ui button")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden") continue;
      if (r.height < min - 0.5 || r.width < min - 0.5) out.push(`${el.textContent?.trim() || el.getAttribute("aria-label")} ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    return out;
  }, MIN_TAP_PX);
  expect.soft(small, "buttons smaller than 44 px").toEqual([]);
}

/** Hold a dweller to open their card (a quick tap rushes the room they work in). */
async function tapDweller(page: Page, founder: string) {
  const pt = await page.evaluate((f) => {
    const sd = window.__surfaceDay as SD;
    const id = sd.founderId(f);
    return id === null ? null : sd.dwellerPoint(id);
  }, founder);
  expect(pt).not.toBeNull();
  await page.mouse.move(pt!.x, pt!.y);
  await page.mouse.down();
  await page.waitForTimeout(600);
  await page.mouse.up();
}

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test("opens on the story, then a readable, live shelter with both bars", async ({ page }) => {
      const errors = trackErrors(page);
      await page.goto("/?platform=mock&reset");
      await expect(page.getByTestId("intro")).toContainText("far-off war");
      await page.waitForFunction(() => window.__surfaceDay !== undefined);
      await checkLayout(page, size.width, size.height, 2);
      await page.screenshot({ path: join(OUTPUT, `${size.name}-opening.png`) });
      await skipIntro(page);

      expect(await page.evaluate(() => (window.__surfaceDay as SD).renderer)).toBe("pixi");
      for (const id of ["stat-food", "stat-water", "stat-power", "stat-morale", "stat-scrap", "dose-value", "next-halving", "year"]) {
        await expect(page.getByTestId(id)).toBeVisible();
      }
      for (const id of ["bar-build", "bar-family", "bar-surface", "bar-archive"]) await expect(page.getByTestId(id)).toBeVisible();
      await expect(page.getByTestId("next-threshold")).toContainText("Merriwell Town opens");
      await expect(page.getByTestId("hint")).toHaveText("Tap a working room to rush it");
      await expect(page.getByTestId("missions")).toContainText("Rush rooms 3 times");
      const tick = (await state(page)).tick;
      await page.waitForTimeout(1200);
      expect((await state(page)).tick).toBeGreaterThan(tick);
      await checkLayout(page, size.width, size.height);
      await page.screenshot({ path: join(OUTPUT, `${size.name}.png`) });
      expect(errors).toEqual([]);
    });

    test("every panel opens and stays readable", async ({ page }) => {
      await openGame(page, "&intro=0&year=5");
      for (const p of ["build", "family", "surface", "archive"]) {
        await page.getByTestId(`bar-${p}`).click();
        await expect(page.getByTestId(`panel-${p}`)).toBeVisible();
        await checkLayout(page, size.width, size.height);
        await page.screenshot({ path: join(OUTPUT, `${size.name}-panel-${p}.png`) });
      }
      await page.getByTestId("bar-archive").click();
      await expect(page.getByTestId("panel-archive")).toHaveCount(0);
    });

    test("cards for a dweller and a room", async ({ page }) => {
      await openGame(page, "&intro=0");
      await tapDweller(page, "mira");
      await expect(page.getByTestId("dweller-card")).toContainText("Mira Okafor");
      await expect(page.getByTestId("dweller-card")).toContainText("Green Thumb");
      await checkLayout(page, size.width, size.height);
      await page.screenshot({ path: join(OUTPUT, `${size.name}-dweller.png`) });
      await page.getByTestId("dweller-card").getByRole("button", { name: "Close" }).click();
      const g = await page.evaluate(() => (window.__surfaceDay as SD).cellPoint(1, 1));
      await page.mouse.move(g!.x + 30, g!.y - 20);
      await page.mouse.down();
      await page.waitForTimeout(600);
      await page.mouse.up();
      await expect(page.getByTestId("room-card")).toContainText("Generator");
      await checkLayout(page, size.width, size.height);
      await page.screenshot({ path: join(OUTPUT, `${size.name}-room.png`) });
    });
  });
}

test.describe("playing (800×450)", () => {
  test.use({ viewport: { width: 800, height: 450 } });

  test("drag a dweller onto a room to put them to work", async ({ page }) => {
    await openGame(page, "&intro=0");
    // Rosa stops working, then is dragged into the Hydroponics room.
    await tapDweller(page, "rosa");
    await page.getByTestId("dweller-card").getByRole("button", { name: "Stop working" }).click();
    const rosa = await page.evaluate(() => (window.__surfaceDay as SD).founderId("rosa"));
    expect((await state(page)).dwellers.find((d) => d.id === rosa)?.job).toBeNull();
    await page.waitForTimeout(300);
    const from = await page.evaluate((id) => (window.__surfaceDay as SD).dwellerPoint(id!), rosa);
    const to = await page.evaluate(() => (window.__surfaceDay as SD).cellPoint(0, 2));
    await page.mouse.move(from!.x, from!.y);
    await page.mouse.down();
    await page.mouse.move(from!.x + 20, from!.y + 5, { steps: 3 });
    await page.mouse.move(to!.x, to!.y, { steps: 8 });
    await page.mouse.up();
    const s = await state(page);
    const hydro = s.rooms.find((r) => r.type === "hydroponics")!;
    expect(s.dwellers.find((d) => d.id === rosa)?.job).toBe(hydro.id);
  });

  test("build a room from the Build panel", async ({ page }) => {
    await openGame(page, "&intro=0");
    await page.getByTestId("bar-build").click();
    await page.getByTestId("build-quarters").click();
    await expect(page.getByTestId("mode-banner")).toContainText("Quarters");
    await checkLayout(page, 800, 450);
    await page.screenshot({ path: join(OUTPUT, "phone-800x450-placing.png") });
    const c = await page.evaluate(() => (window.__surfaceDay as SD).cellPoint(1, 2));
    await page.mouse.click(c!.x, c!.y);
    const s = await state(page);
    expect(s.rooms.some((r) => r.type === "quarters" && r.floor === 1 && r.col === 2)).toBe(true);
    await expect(page.getByTestId("stat-scrap")).toHaveAttribute("aria-label", /Scrap 19/);
  });

  test("rush a room: tap it, earn food, build a combo, then claim the first goal", async ({ page }) => {
    await openGame(page, "&intro=0");
    const food0 = (await page.evaluate(() => (window.__surfaceDay as SD).state() as { resources: { food: number } })).resources.food;
    const c = await page.evaluate(() => (window.__surfaceDay as SD).cellPoint(0, 2));
    for (let i = 0; i < 4; i++) {
      await page.mouse.click(c!.x - 30 + i * 6, c!.y - 15);
      await page.waitForTimeout(100);
    }
    await expect(page.getByTestId("combo")).toBeVisible();
    const food1 = (await page.evaluate(() => (window.__surfaceDay as SD).state() as { resources: { food: number } })).resources.food;
    expect(food1).toBeGreaterThan(food0 + 5);
    await page.screenshot({ path: join(OUTPUT, "phone-800x450-rush.png") });
    const scrap0 = (await page.evaluate(() => (window.__surfaceDay as SD).state() as { resources: { scrap: number } })).resources.scrap;
    await page.getByTestId("claim-m01").click({ force: true });
    const scrap1 = (await page.evaluate(() => (window.__surfaceDay as SD).state() as { resources: { scrap: number } })).resources.scrap;
    expect(scrap1).toBe(scrap0 + 15);
  });

  test("play a Geiger Sweep in the Library Stacks and bring the haul home", async ({ page }) => {
    await openGame(page, "&intro=0");
    await page.getByTestId("bar-surface").click();
    await expect(page.getByTestId("zone-stacks")).toBeVisible();
    await checkLayout(page, 800, 450);
    await page.getByTestId("go-stacks").click();
    await expect(page.getByTestId("sweep")).toBeVisible();
    for (let k = 0; k < 4; k++) {
      const fog = page.locator(".tile--reach").first();
      if ((await fog.count()) === 0) break;
      await fog.click();
    }
    await expect(page.getByTestId("sweep-dose")).toHaveText(/Dose \d+/);
    await checkLayout(page, 800, 450, 4);
    await page.screenshot({ path: join(OUTPUT, "phone-800x450-sweep.png") });
    // Unless a hotspot forced the scout back, head home and see the result.
    if (await page.getByTestId("sweep-home").count()) await page.getByTestId("sweep-home").click();
    await expect(page.getByTestId("sweep-result")).toBeVisible();
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(OUTPUT, "phone-800x450-sweep-result.png") });
    await page.getByTestId("sweep-result-ok").click();
    expect(((await state(page)) as unknown as { stats: { expeditions: number } }).stats.expeditions).toBe(1);
  });

  test("a birth gets the big reveal: parents, baby and traits (fast-forwarded)", async ({ page }) => {
    await openGame(page, "&intro=0&speed=40");
    await expect(page.getByTestId("birth-reveal")).toContainText("Iris", { timeout: 20_000 });
    await expect(page.getByTestId("birth-reveal")).toContainText("Spark");
    await page.waitForTimeout(1600);
    await checkLayout(page, 800, 450, 4);
    await page.screenshot({ path: join(OUTPUT, "phone-800x450-birth.png") });
    await page.getByTestId("reveal-ok").click();
    await expect(page.getByTestId("birth-reveal")).toHaveCount(0);
  });

  test("coming back after a night: the Quiet Years screen, then Double it", async ({ page }) => {
    const errors = trackErrors(page);
    await openGame(page, "&intro=0&away=480");
    const card = page.getByTestId("quiet-years");
    await expect(card).toBeVisible();
    await expect(card).toContainText(/16\.0 years passed/);
    await expect(card).toContainText(/Surface dose \d+ → \d+/);
    await page.waitForTimeout(600);
    await checkLayout(page, 800, 450, 6);
    await page.screenshot({ path: join(OUTPUT, "phone-800x450-quiet-years.png") });
    // Spend the stores so doubling has room, then watch the (mock) ad.
    await page.evaluate(() => {
      const s = (window.__surfaceDay as SD).state() as { resources: { food: number; water: number } };
      s.resources.food = 1;
      s.resources.water = 1;
    });
    await page.getByTestId("quiet-double").click();
    await expect(card).toContainText("Doubled!", { timeout: 10_000 });
    await page.getByTestId("quiet-ok").click();
    await expect(card).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("the daily Radio card pays once a day", async ({ page }) => {
    const errors = trackErrors(page);
    await openGame(page, "&intro=0&year=5&today=2026-12-02");
    const gift = page.getByTestId("gift");
    await expect(gift).toBeVisible();
    await checkLayout(page, 800, 450, 6);
    await page.screenshot({ path: join(OUTPUT, "phone-800x450-gift.png") });
    const before = await page.evaluate(() => ((window.__surfaceDay as SD).state() as { resources: { scrap: number } }).resources.scrap);
    await page.getByTestId("gift-claim").click({ force: true });
    await expect(gift).toHaveCount(0);
    const after = await page.evaluate(() => ((window.__surfaceDay as SD).state() as { resources: { scrap: number } }).resources.scrap);
    expect(after).toBeGreaterThan(before);
    await expect(page.getByText(/Wren|frequency|Static|song|little ones/).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("the first halving countdown matches the GDD opening (0:40, dose 738, then 0:37 / 726)", async ({ page }) => {
    const t0 = new Date("2026-12-07T09:00:00Z");
    await page.clock.install({ time: t0 });
    await page.clock.pauseAt(new Date(t0.getTime() + 1000));
    await page.goto("/?platform=mock&reset");
    await expect(page.getByTestId("next-halving")).toHaveText("Next halving 0:40");
    await expect(page.getByTestId("dose-value")).toHaveText("738");
    await expect(page.getByTestId("year")).toHaveText("Gen 1 · Year 0.55");
    await page.clock.runFor(3000);
    await expect(page.getByTestId("next-halving")).toHaveText("Next halving 0:37");
    await expect(page.getByTestId("dose-value")).toHaveText("726");
  });

  test("progress is saved and restored on reload", async ({ page }) => {
    await page.goto("/?platform=mock&reset");
    await page.waitForFunction(() => window.__surfaceDay !== undefined);
    await page.waitForTimeout(2000);
    const before = (await state(page)).tick;
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.goto("/?platform=mock");
    await page.waitForFunction(() => window.__surfaceDay !== undefined);
    expect((await state(page)).tick).toBeGreaterThanOrEqual(before);
    await expect(page.getByTestId("intro")).toHaveCount(0);
  });

  test("runs smoothly (frame rate at 800×450)", async ({ page }) => {
    await openGame(page, "&intro=0");
    await page.waitForTimeout(800);
    const fps = await page.evaluate(
      () =>
        new Promise<number>((done) => {
          let n = 0;
          const t0 = performance.now();
          const f = () => {
            n++;
            if (performance.now() - t0 < 2000) requestAnimationFrame(f);
            else done(n / 2);
          };
          requestAnimationFrame(f);
        }),
    );
    // Locally (software WebGL, 4 cores) this runs at 60 fps. GitHub's 2-core runners render
    // WebGL in software at about 23 fps, so CI uses a lower floor that still catches regressions.
    expect(fps).toBeGreaterThan(process.env.CI ? 15 : 25);
  });

  test("the built game opens straight from disk (file://)", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(pathToFileURL(resolve(here, "../../dist/index.html")).href);
    await expect(page.getByTestId("dose-value")).toHaveText(/\d/);
    await expect(page.locator("#scene canvas")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
