import { useEffect, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { recordLogin, heartbeat, recordLogout } from "@/lib/sessions.functions";

const STORAGE_KEY = "chirpedia-session-id";

export function useSessionHeartbeat(userId: string | undefined) {
  const login = useServerFn(recordLogin);
  const beat = useServerFn(heartbeat);
  const logout = useServerFn(recordLogout);
  const sessionIdRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    const existing = typeof window !== "undefined" ? sessionStorage.getItem(STORAGE_KEY) : null;

    const start = async () => {
      try {
        if (existing) {
          sessionIdRef.current = existing;
        } else {
          const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
          const { sessionId } = await login({ data: { userAgent: ua } });
          if (cancelled) return;
          sessionIdRef.current = sessionId;
          sessionStorage.setItem(STORAGE_KEY, sessionId);
        }
        const tick = () => {
          const id = sessionIdRef.current;
          if (!id || document.visibilityState !== "visible") return;
          beat({ data: { sessionId: id } }).catch(() => {});
        };
        tick();
        timerRef.current = setInterval(tick, 60_000);
      } catch { /* ignore */ }
    };
    void start();

    return () => {
      cancelled = true;
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [userId, login, beat]);

  return {
    endSession: async () => {
      const id = sessionIdRef.current;
      if (!id) return;
      try {
        await logout({ data: { sessionId: id } });
      } catch { /* ignore */ }
      sessionStorage.removeItem(STORAGE_KEY);
      sessionIdRef.current = null;
    },
  };
}
