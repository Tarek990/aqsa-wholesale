"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./api-client";

// Loads a GET endpoint and gives a reload() to call after changes.
// `switching`: the shown data still belongs to the previous path (e.g. another filter).
export function useData<T>(path: string | null) {
  const [state, setState] = useState<{ key: string; path: string | null; data: T | null; error: string | null }>({ key: "", path: null, data: null, error: null });
  const [tick, setTick] = useState(0);
  const key = `${path}|${tick}`;

  useEffect(() => {
    if (!path) return;
    let alive = true;
    api<T>("GET", path)
      .then((data) => alive && setState({ key, path, data, error: null }))
      // Keep what is on screen when a refresh of the same list fails; never show another filter's data.
      .catch((e: Error) => alive && setState((s) => ({ key, path, data: s.path === path ? s.data : null, error: e.message })));
    return () => {
      alive = false;
    };
  }, [path, key]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data: state.data, error: state.error, loading: state.key !== key, switching: state.path !== path, reload };
}
