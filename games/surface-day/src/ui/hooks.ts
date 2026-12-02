import { useEffect, useState } from "preact/hooks";
import type { SceneLayout } from "../render/layout";
import { computeLayout } from "../render/layout";
import type { Store } from "./store";

export function useStore<T>(store: Store<T>): T {
  const [v, setV] = useState(store.value);
  useEffect(() => store.subscribe(setV), [store]);
  return v;
}

/** The same geometry the PixiJS scene uses, recomputed on resize. */
export function useLayout(): SceneLayout {
  const [layout, setLayout] = useState(() => computeLayout(window.innerWidth, window.innerHeight));
  useEffect(() => {
    const on = () => setLayout(computeLayout(window.innerWidth, window.innerHeight));
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return layout;
}
