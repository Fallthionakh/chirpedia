import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type TraitementEnRetard = {
  execution_id: string; scheduled_at: string; retard_minutes: number;
  hospitalisation_id: string; patient_id: string; prenom: string; nom: string; numero_dossier: string;
  type: string; libelle: string;
};

/**
 * Prises et actes non faits en retard chez les patients hospitalisés (actualisé chaque minute).
 * Met aussi à jour la pastille de l'icône de l'application installée, quand le téléphone le permet.
 */
export function useTraitementsEnRetard(actif = true) {
  const [items, setItems] = useState<TraitementEnRetard[]>([]);
  const [charge, setCharge] = useState(false);
  const lire = useCallback(async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.rpc as any)("chirped_traitements_en_retard");
    if (error) return;
    const liste = (data ?? []) as TraitementEnRetard[];
    setItems(liste); setCharge(true);
    try {
      const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
      if (liste.length) await nav.setAppBadge?.(liste.length); else await nav.clearAppBadge?.();
    } catch { /* pastille non prise en charge */ }
  }, []);
  useEffect(() => {
    if (!actif) return;
    void lire();
    const t = window.setInterval(() => void lire(), 60_000);
    const vis = () => { if (document.visibilityState === "visible") void lire(); };
    document.addEventListener("visibilitychange", vis);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, [actif, lire]);
  return { items, count: items.length, charge, recharger: lire };
}
