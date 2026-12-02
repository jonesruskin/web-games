import type { Page } from "@playwright/test";

export interface TextBox {
  text: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  fontSize: number;
  clipped: boolean;
}

/** Every visible element that directly holds text, with its box and whether its text is clipped. */
/** The overlay ignores pointer input (taps go to the scene); hit-testing needs it on while measuring. */
const PROBE_ON = `(() => { let s = document.getElementById("probe-style"); if (!s) { s = document.createElement("style"); s.id = "probe-style"; s.textContent = "#ui, #ui * { pointer-events: auto !important; }"; document.head.appendChild(s); } })()`;
const PROBE_OFF = `document.getElementById("probe-style")?.remove()`;

export async function collectTextBoxes(page: Page): Promise<TextBox[]> {
  await page.evaluate(PROBE_ON);
  try {
    return await measure(page);
  } finally {
    await page.evaluate(PROBE_OFF);
  }
}

function measure(page: Page): Promise<TextBox[]> {
  return page.evaluate(() => {
    const boxes: TextBox[] = [];
    const all = document.querySelectorAll<HTMLElement>("#ui *");
    for (const el of all) {
      const ownText = Array.from(el.childNodes)
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent ?? "")
        .join("")
        .trim();
      if (!ownText) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0) continue;
      // Measure the text itself, not the element's padding.
      const range = document.createRange();
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const clipped = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
      // Skip text that's scrolled out of its container (drawer lists) or covered entirely.
      const cx = (r.left + r.right) / 2;
      const cy = (r.top + r.bottom) / 2;
      const atCenter = document.elementFromPoint(cx, cy);
      if (!atCenter || (!el.contains(atCenter) && !atCenter.contains(el))) continue;
      boxes.push({
        text: ownText,
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        fontSize: parseFloat(style.fontSize),
        clipped: clipped && style.overflow !== "visible",
      });
    }
    return boxes;
  });
}

/**
 * True if text boxes a and b intersect where both can be seen. Text that an opaque
 * card, panel, bar or banner deliberately covers is "covered", not overlapping.
 */
export async function visibleOverlaps(page: Page, a: TextBox, b: TextBox): Promise<boolean> {
  if (!overlaps(a, b)) return false;
  const x = (Math.max(a.left, b.left) + Math.min(a.right, b.right)) / 2;
  const y = (Math.max(a.top, b.top) + Math.min(a.bottom, b.bottom)) / 2;
  await page.evaluate(PROBE_ON);
  try {
    return await probeCover(page, x, y);
  } finally {
    await page.evaluate(PROBE_OFF);
  }
}

function probeCover(page: Page, x: number, y: number): Promise<boolean> {
  return page.evaluate(
    ({ x, y }) => {
      const top = document.elementFromPoint(x, y);
      const cover = top?.closest(".drawer, .card, .card-dock, .moment, .banner, .toast, .top-bar, .bottom-bar, .hint, .intro");
      return !cover;
    },
    { x, y },
  );
}

export function overlaps(a: TextBox, b: TextBox, tolerance = 0.5): boolean {
  return (
    a.left < b.right - tolerance &&
    b.left < a.right - tolerance &&
    a.top < b.bottom - tolerance &&
    b.top < a.bottom - tolerance
  );
}
