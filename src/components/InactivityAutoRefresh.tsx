"use client";

import { useEffect } from "react";

const DEFAULT_INACTIVITY_MS = 2 * 60 * 1000; // 2 minutes

export default function InactivityAutoRefresh({
  timeoutMs = DEFAULT_INACTIVITY_MS,
}: {
  timeoutMs?: number;
}) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;

    const resetTimer = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        window.location.reload();
      }, timeoutMs);
    };

    const events: (keyof WindowEventMap)[] = [
      "mousemove",
      "mousedown",
      "keydown",
      "touchstart",
      "scroll",
      "click",
      "input",
    ];

    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (timer) clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [timeoutMs]);

  return null;
}
