/** Display formatting for numbers the player sees. */

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
/** Doses at or above this show as whole numbers; below it, one decimal (GDD table: 7.3, 5.1). */
const WHOLE_NUMBER_DOSE = 10;

const formatters = new Map<string, Intl.NumberFormat>();
function nf(locale: string, digits: number): Intl.NumberFormat {
  const key = `${locale}:${digits}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    formatters.set(key, f);
  }
  return f;
}

export function formatDose(dose: number, locale: string): string {
  return nf(locale, dose >= WHOLE_NUMBER_DOSE ? 0 : 1).format(dose);
}

export function formatYear(year: number, locale: string): string {
  return nf(locale, 2).format(year);
}

/** Countdown as m:ss (or h:mm:ss past an hour). Rounds down, so 40.5 s shows 0:40. */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / SECONDS_PER_HOUR);
  const minutes = Math.floor((s % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const seconds = s % SECONDS_PER_MINUTE;
  const ss = String(seconds).padStart(2, "0");
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${ss}`;
  return `${minutes}:${ss}`;
}
