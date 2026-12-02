import { crestFor } from "./crest";
import { css } from "./palette";

const SHAPES: Record<string, string> = {
  shield: "M2 2 H22 V12 C22 18 17 21 12 23 C7 21 2 18 2 12 Z",
  circle: "M12 2 A10 10 0 1 1 11.99 2 Z",
  diamond: "M12 1 L23 12 L12 23 L1 12 Z",
  banner: "M3 2 H21 V22 L12 17 L3 22 Z",
};

const SYMBOLS: Record<string, string> = {
  leaf: "M12 6 C17 8 17 14 12 18 C7 14 7 8 12 6 Z M12 8 V17",
  drop: "M12 6 C15 10 16 12 16 14 A4 4 0 0 1 8 14 C8 12 9 10 12 6 Z",
  star: "M12 6 L13.6 10.5 L18 10.6 L14.5 13.3 L15.8 17.6 L12 15 L8.2 17.6 L9.5 13.3 L6 10.6 L10.4 10.5 Z",
  key: "M10 9 A2.5 2.5 0 1 1 9.99 9 Z M12 11.5 H17 V14 M15 11.5 V13.5",
  book: "M6 8 H11 C11.5 8 12 8.5 12 9 V17 C12 16.4 11.5 16 11 16 H6 Z M18 8 H13 C12.5 8 12 8.5 12 9 V17 C12 16.4 12.5 16 13 16 H18 Z",
  sun: "M12 9.5 A2.5 2.5 0 1 1 11.99 9.5 Z M12 6 V7.5 M12 16.5 V18 M6 12 H7.5 M16.5 12 H18 M7.8 7.8 L8.8 8.8 M15.2 15.2 L16.2 16.2 M16.2 7.8 L15.2 8.8 M8.8 15.2 L7.8 16.2",
  wave: "M5 11 Q8 8 11 11 T17 11 T20 11 M5 15 Q8 12 11 15 T17 15 T20 15",
  bird: "M5 12 Q9 8 12 12 Q15 8 19 12",
};

/** A family's crest (shape + symbol + colour), generated from the family name. */
export function Crest({ surname, size = 22 }: { surname: string; size?: number }) {
  const c = crestFor(surname);
  return (
    <svg class="crest" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d={SHAPES[c.shape]} fill={css(c.color)} stroke="#1f4e5a" stroke-width={1.2} />
      <path d={SYMBOLS[c.symbol]} fill="none" stroke="#f2e8d5" stroke-width={1.4} stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  );
}
