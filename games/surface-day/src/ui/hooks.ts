import { useEffect, useState } from "preact/hooks";
import type { Store } from "./store";

export function useStore<T>(store: Store<T>): T {
  const [v, setV] = useState(store.value);
  useEffect(() => store.subscribe(setV), [store]);
  return v;
}

