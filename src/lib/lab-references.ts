import { supabase } from "@/integrations/supabase/client";

export type LabReference = {
  id: string; examen: string; synonymes: string[]; unite: string | null; sexe: string;
  age_min_jours: number; age_max_jours: number; borne_basse: number | null; borne_haute: number | null;
  critique_basse: number | null; critique_haute: number | null;
  explication_basse: string | null; explication_haute: string | null; actif: boolean;
};

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[⁺⁻+\-]/g, "").toLowerCase().trim();

let cache: Promise<LabReference[]> | null = null;
export function loadLabReferences(force = false): Promise<LabReference[]> {
  if (!cache || force) {
    cache = Promise.resolve(supabase.from("lab_references").select("*").eq("actif", true)).then(({ data }) => (data ?? []) as LabReference[]);
  }
  return cache;
}
export function invalidateLabReferences() { cache = null; }

export function ageJours(ddn: string | null | undefined): number | null {
  if (!ddn) return null;
  const d = new Date(ddn); if (isNaN(d.getTime())) return null;
  return Math.floor((Date.now() - d.getTime()) / 86_400_000);
}

export function findReference(refs: LabReference[], examen: string, ctx: { sexe?: string | null; ageJours?: number | null }) {
  const k = norm(examen);
  const cands = refs.filter((r) => norm(r.examen) === k || r.synonymes.some((s) => norm(s) === k));
  if (!cands.length || ctx.ageJours == null) return null;
  const ok = cands.filter((r) => ctx.ageJours! >= r.age_min_jours && ctx.ageJours! <= r.age_max_jours && (r.sexe === "tous" || r.sexe === ctx.sexe));
  return ok.find((r) => r.sexe !== "tous") ?? ok[0] ?? null;
}

export type LabInterpretation = { level: "normal" | "bas" | "haut" | "critique" | "inconnu"; message: string };

export function interpretLab(refs: LabReference[], examen: string, raw: string | null | undefined, ctx: { sexe?: string | null; ageJours?: number | null }): LabInterpretation | null {
  if (raw == null || String(raw).trim() === "") return null;
  const v = Number(String(raw).replace(",", ".").match(/-?\d+(\.\d+)?/)?.[0]);
  if (!Number.isFinite(v)) return null;
  const r = findReference(refs, examen, ctx);
  if (!r) return { level: "inconnu", message: "Référence non configurée pour ce profil (âge/sexe)." };
  const u = r.unite ? ` ${r.unite}` : "";
  const range = `Normale : ${r.borne_basse ?? "—"} – ${r.borne_haute ?? "—"}${u}`;
  const crit = (r.critique_basse != null && v <= r.critique_basse) || (r.critique_haute != null && v >= r.critique_haute);
  if (r.borne_basse != null && v < r.borne_basse) return { level: crit ? "critique" : "bas", message: `${crit ? "Valeur CRITIQUE basse. " : "Valeur basse. "}${r.explication_basse ?? ""} (${range}). Aide à la décision, à confronter au contexte clinique.` };
  if (r.borne_haute != null && v > r.borne_haute) return { level: crit ? "critique" : "haut", message: `${crit ? "Valeur CRITIQUE haute. " : "Valeur haute. "}${r.explication_haute ?? ""} (${range}). Aide à la décision, à confronter au contexte clinique.` };
  return { level: "normal", message: `Dans les normes. ${range}.` };
}
