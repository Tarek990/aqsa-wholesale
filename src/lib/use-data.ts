"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./api-client";

// Loads a GET endpoint and gives a reload() to call after changes.
export function useData<T>(path: string | null) {
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null }>({ key: "", data: null, error: null });
  const [tick, setTick] = useState(0);
  const key = `${path}|${tick}`;

  useEffect(() => {
    if (!path) return;
    let alive = true;
    api<T>("GET", path)
      .then((data) => alive && setState({ key, data, error: null }))
      .catch((e: Error) => alive && setState((s) => ({ key, data: s.data, error: e.message })));
    return () => {
      alive = false;
    };
  }, [path, key]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data: state.data, error: state.error, loading: state.key !== key, reload };
}
