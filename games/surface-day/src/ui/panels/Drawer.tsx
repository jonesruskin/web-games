import type { ComponentChildren } from "preact";
import { Icon } from "../icons";
import type { Actions } from "../model";

/** A side drawer between the bars; the shelter stays visible and keeps running. */
export function Drawer({ a, title, subtitle, children, testid }: { a: Actions; title: string; subtitle?: string; children: ComponentChildren; testid: string }) {
  return (
    <aside class="drawer" data-testid={testid} aria-label={title}>
      <header class="drawer-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p class="drawer-sub">{subtitle}</p>}
        </div>
        <button type="button" class="icon-btn" aria-label={a.t("panel.close")} onClick={() => a.openPanel(null)}>
          <Icon name="close" />
        </button>
      </header>
      <div class="drawer-body">{children}</div>
    </aside>
  );
}
