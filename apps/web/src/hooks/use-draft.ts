"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";

const PREFIX = "leadradar.draft.";

function read<T>(key: string): T | undefined {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw === null ? undefined : (JSON.parse(raw) as T);
  } catch {
    return undefined;
  }
}

function write(key: string, value: unknown, initial: unknown) {
  try {
    if (JSON.stringify(value) === JSON.stringify(initial)) window.localStorage.removeItem(PREFIX + key);
    else window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable (private window, blocked site data); the form still works without it.
  }
}

/**
 * Form state that survives a page reload or an accidentally closed dialog until the form is submitted.
 *
 * The value is kept in this browser only (localStorage). Call `forget()` after a successful submit:
 * the stored copy is removed and nothing is stored again until the value changes.
 */
export function useDraft<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>, () => void, boolean] {
  const [value, setValue] = useState<T>(initial);
  const [restored, setRestored] = useState(false);
  const initialRef = useRef(initial);
  const loaded = useRef(false);
  const skipWrite = useRef(true); // the first run still holds `initial`, before the stored value is applied

  useEffect(() => {
    const stored = read<T>(key);
    // Restoring after mount keeps the server and client render identical.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (stored !== undefined) { setValue(stored); setRestored(true); }
    loaded.current = true;
  }, [key]);

  useEffect(() => {
    if (!loaded.current) return;
    if (skipWrite.current) { skipWrite.current = false; return; }
    write(key, value, initialRef.current);
  }, [key, value]);

  const forget = useCallback(() => {
    try { window.localStorage.removeItem(PREFIX + key); } catch { /* ignore */ }
    setRestored(false);
  }, [key]);

  return [value, setValue, forget, restored];
}
