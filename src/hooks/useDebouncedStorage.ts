import { useEffect, useRef } from "react";

/** Persists to localStorage after idle period to avoid blocking the main thread on every keystroke. */
export function useDebouncedStorage(key: string, value: string, delayMs = 400) {
  const isFirst = useRef(true);

  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    const id = window.setTimeout(() => {
      try {
        localStorage.setItem(key, value);
      } catch {
        /* quota exceeded — ignore */
      }
    }, delayMs);
    return () => window.clearTimeout(id);
  }, [key, value, delayMs]);
}
