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
    const all = document.querySelectorAll<HTMLElement>("#ui *");
    for (const el of all) {
      const textNodes = Array.from(el.childNodes).filter((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim());
      const ownText = textNodes
        .map((n) => n.textContent ?? "")
        .join("")
        .trim();
      if (!ownText) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0) continue;
      // Measure the text itself, not the element's padding.
      const range = document.createRange();
      // Only the element's own text, not its child elements (a tick mark beside a label is fine).
      const first = textNodes[0];
      const last = textNodes[textNodes.length - 1];
      if (!first || !last) continue;
      range.setStartBefore(first);
      range.setEndAfter(last);
      const r = range.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const clipped = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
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
