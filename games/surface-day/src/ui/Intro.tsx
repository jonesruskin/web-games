import type { Translate } from "@studio/platform";

export const INTRO_LINES = ["intro.line1", "intro.line2", "intro.line3", "intro.tagline"] as const;

/** The cold open (GDD Section 3, 0:00): one line at a time over the shelter. Tap to continue. */
export function Intro({ step, t, onTap }: { step: number; t: Translate; onTap: () => void }) {
  const key = INTRO_LINES[step];
  if (!key) return null;
  return (
    <div class="intro" data-testid="intro" onClick={onTap} role="button" tabIndex={0}>
      <p key={key} class={step === INTRO_LINES.length - 1 ? "intro-line intro-line--final" : "intro-line"}>
        {t(key)}
      </p>
      <p class="intro-continue">{t("intro.continue")}</p>
    </div>
  );
}
