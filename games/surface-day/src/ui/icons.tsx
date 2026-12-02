/** Small line icons drawn in SVG (no icon fonts, no outside assets). */
const P: Record<string, string> = {
  food: "M12 3 C7 7 7 13 12 21 C17 13 17 7 12 3 Z M12 7 V18",
  water: "M12 3 C16 9 18 12 18 15 A6 6 0 0 1 6 15 C6 12 8 9 12 3 Z",
  power: "M13 2 L5 13 H11 L10 22 L19 10 H13 Z",
  morale: "M12 3 A9 9 0 1 1 11.99 3 Z M8 14 Q12 18 16 14 M9 9.5 h0.01 M15 9.5 h0.01",
  scrap: "M12 8 A4 4 0 1 1 11.99 8 Z M12 2 V5 M12 19 V22 M2 12 H5 M19 12 H22 M5 5 L7 7 M17 17 L19 19 M19 5 L17 7 M7 17 L5 19",
  build: "M3 21 H21 M5 21 V10 L12 4 L19 10 V21 M10 21 V14 H14 V21",
  family: "M8 8 A3 3 0 1 1 7.99 8 Z M16 9 A2.5 2.5 0 1 1 15.99 9 Z M3 20 C3 15 13 15 13 20 M13 18 C13 14 21 14 21 19",
  surface: "M2 18 H22 M5 18 L9 11 L12 15 L15 9 L19 18 M17 5 A2 2 0 1 1 16.99 5 Z",
  archive: "M4 4 H10 V20 H4 Z M10 4 H14 V20 H10 Z M15 5 L19 4 L22 19 L18 20 Z",
  close: "M6 6 L18 18 M18 6 L6 18",
  heart: "M12 20 C5 14 3 11 3 8 A4.5 4.5 0 0 1 12 6 A4.5 4.5 0 0 1 21 8 C21 11 19 14 12 20 Z",
  lock: "M7 11 V8 A5 5 0 0 1 17 8 V11 M5 11 H19 V21 H5 Z",
  check: "M5 12 L10 17 L19 7",
  crate: "M3 7 L12 3 L21 7 V17 L12 21 L3 17 Z M3 7 L12 11 L21 7 M12 11 V21",
  sound: "M4 9 H8 L13 5 V19 L8 15 H4 Z M16 9 Q18 12 16 15 M18.5 7 Q22 12 18.5 17",
  muted: "M4 9 H8 L13 5 V19 L8 15 H4 Z M16 9 L22 15 M22 9 L16 15",
  radio: "M3 9 H21 V20 H3 Z M6 9 L17 3 M8 14.5 A2 2 0 1 1 7.99 14.5 Z M13 13 H18 M13 16 H18",
};
P.knowledge ??= P.archive ?? "";

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg class={`icon icon-${name}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={P[name] ?? ""} fill="none" stroke="currentColor" stroke-width={2} stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}
