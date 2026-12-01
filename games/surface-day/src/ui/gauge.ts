/** Maps a dose to a 0..1 position on the dial (log scale, 1000 at the left, 1 at the right). */
const GAUGE_MAX_DOSE = 1000;
const GAUGE_MIN_DOSE = 1;

export function gaugePosition(dose: number): number {
  const span = Math.log10(GAUGE_MAX_DOSE / GAUGE_MIN_DOSE);
  const p = Math.log10(GAUGE_MAX_DOSE / Math.max(dose, GAUGE_MIN_DOSE)) / span;
  return Math.min(1, Math.max(0, p));
}
