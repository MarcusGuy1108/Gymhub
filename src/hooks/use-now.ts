import { useEffect, useState } from 'react';

/** Current time, re-rendering every `intervalMs` while `enabled`. */
export function useNow(enabled = true, intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const tick = () => setNow(Date.now());
    // Refresh straight away (async, so it isn't a render-time side effect), then every interval.
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [enabled, intervalMs]);
  return now;
}
