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
export function collectTextBoxes(page: Page): Promise<TextBox[]> {
  return page.evaluate(() => {
    const boxes: TextBox[] = [];
    const all = document.querySelectorAll<HTMLElement>("#hud *");
    for (const el of all) {
      const textNodes = Array.from(el.childNodes).filter((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim());
      const ownText = textNodes.map((n) => n.textContent ?? "").join("").trim();
      if (!ownText) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0) continue;
      // Measure only this element's own text, not its children or padding.
      let r = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity, width: 0, height: 0 };
      for (const n of textNodes) {
        const range = document.createRange();
        range.selectNode(n);
        const b = range.getBoundingClientRect();
        if (b.width === 0 || b.height === 0) continue;
        r = {
          left: Math.min(r.left, b.left),
          top: Math.min(r.top, b.top),
          right: Math.max(r.right, b.right),
          bottom: Math.max(r.bottom, b.bottom),
          width: 1,
          height: 1,
        };
      }
      if (r.width === 0 || r.height === 0) continue;
      // Long names end in an ellipsis on purpose; that is not clipping.
      const clipped = style.textOverflow !== "ellipsis" && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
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

export function overlaps(a: TextBox, b: TextBox, tolerance = 0.5): boolean {
  return (
    a.left < b.right - tolerance &&
    b.left < a.right - tolerance &&
    a.top < b.bottom - tolerance &&
    b.top < a.bottom - tolerance
  );
}
