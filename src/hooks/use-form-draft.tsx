import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

const PREFIX = "chirpedia-draft:";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours

type Stored<T> = { savedAt: number; data: T };

function read<T>(key: string): Stored<T> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Stored<T>;
    if (!parsed || typeof parsed.savedAt !== "number") return null;
    if (Date.now() - parsed.savedAt > MAX_AGE_MS) {
      window.localStorage.removeItem(PREFIX + key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearFormDraft(key: string) {
  if (typeof window === "undefined") return;
  try { window.localStorage.removeItem(PREFIX + key); } catch { /* ignore */ }
}

/**
 * Sauvegarde automatique d'une saisie en cours (localStorage) et restauration
 * si la page a été fermée ou rechargée avant validation.
 */
export function useFormDraft<T>(
  key: string,
  value: T,
  apply: (draft: T) => void,
  options?: { enabled?: boolean; isEmpty?: (v: T) => boolean; label?: string },
) {
  const enabled = options?.enabled !== false;
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const isEmptyRef = useRef(options?.isEmpty);
  isEmptyRef.current = options?.isEmpty;

  const [restored, setRestored] = useState(false);
  const readyRef = useRef(false);

  // Restauration au montage
  useEffect(() => {
    if (!enabled) { readyRef.current = true; return; }
    const stored = read<T>(key);
    if (stored) {
      applyRef.current(stored.data);
      setRestored(true);
      toast.info(options?.label ?? "Brouillon restauré", {
        description: `Saisie non terminée du ${new Date(stored.savedAt).toLocaleString("fr-FR")}.`,
        action: { label: "Repartir à zéro", onClick: () => { clearFormDraft(key); window.location.reload(); } },
      });
    }
    // laisse passer un cycle pour ne pas écraser aussitôt le brouillon
    const t = setTimeout(() => { readyRef.current = true; }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  // Sauvegarde continue
  useEffect(() => {
    if (!enabled || !readyRef.current) return;
    const empty = isEmptyRef.current?.(value) ?? false;
    if (empty) { clearFormDraft(key); return; }
    const t = setTimeout(() => {
      try {
        window.localStorage.setItem(PREFIX + key, JSON.stringify({ savedAt: Date.now(), data: value } satisfies Stored<T>));
      } catch { /* quota atteint : on ignore */ }
    }, 400);
    return () => clearTimeout(t);
  }, [key, value, enabled]);

  return {
    restored,
    clear: () => { clearFormDraft(key); setRestored(false); },
  };
}
