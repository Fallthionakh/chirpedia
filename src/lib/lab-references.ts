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

const TRANCHE_JOURS: Record<string, number> = { "0_28j": 14, "29j_35m": 540, "3_6a": 1825, "7_11a": 3285, "12_15a": 5110 };

/** Âge en jours : date de naissance, sinon estimation à partir de la tranche d'âge. */
export function ageJours(ddn: string | null | undefined, tranche?: string | null): number | null {
  if (ddn) {
    const d = new Date(ddn);
    if (!isNaN(d.getTime())) return Math.floor((Date.now() - d.getTime()) / 86_400_000);
  }
  return tranche ? TRANCHE_JOURS[tranche] ?? null : null;
}

const matchesExam = (r: LabReference, k: string) => norm(r.examen) === k || r.synonymes.some((s) => norm(s) === k);

/** Unités configurées pour un examen (référentiel). */
export function unitsFor(refs: LabReference[], examen: string): string[] {
  const k = norm(examen);
  return [...new Set(refs.filter((r) => matchesExam(r, k) && r.unite).map((r) => r.unite!.trim()))];
}

/** Prestations (examens) disponibles dans le référentiel. */
export function referenceExams(refs: LabReference[]): string[] {
  return [...new Set(refs.map((r) => r.examen))].sort((a, b) => a.localeCompare(b, "fr"));
}

type Ctx = { sexe?: string | null; ageJours?: number | null; unite?: string | null };

export function findReference(refs: LabReference[], examen: string, ctx: Ctx) {
  const k = norm(examen);
  let cands = refs.filter((r) => matchesExam(r, k) && (r.sexe === "tous" || r.sexe === ctx.sexe));
  if (ctx.unite) {
    const u = ctx.unite.trim().toLowerCase();
    const byUnit = cands.filter((r) => (r.unite ?? "").trim().toLowerCase() === u);
    if (byUnit.length) cands = byUnit;
  }
  if (!cands.length) return null;
  // Âge inconnu : n'utiliser qu'une référence valable pour tous les âges pédiatriques.
  const ok = ctx.ageJours == null
    ? cands.filter((r) => r.age_min_jours <= 0 && r.age_max_jours >= 5840)
    : cands.filter((r) => ctx.ageJours! >= r.age_min_jours && ctx.ageJours! <= r.age_max_jours);
  return ok.find((r) => r.sexe !== "tous") ?? ok[0] ?? null;
}

export type LabInterpretation = { level: "normal" | "bas" | "haut" | "critique" | "inconnu"; message: string };

export function interpretLab(refs: LabReference[], examen: string, raw: string | null | undefined, ctx: Ctx): LabInterpretation | null {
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
