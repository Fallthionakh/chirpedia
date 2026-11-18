import { savedGuidedRhythmLabel } from "@/lib/guided-rhythm";
import type { InfusionAdditive, OralRelay } from "@/lib/treatment-schedule";

export type Treatment = {
  id: string; type: string; medicament: string | null; posologie: string | null; instructions: string | null;
  retard_valeur: number; retard_unite: "minute" | "heure" | "jour"; suspended_at: string | null; suspension_reason: string | null;
  perfusion_debit_gouttes_min: number | null; perfusion_ajouts: InfusionAdditive[] | null; relais_oral: OralRelay | null; relais_statut: string;
  patient_id: string; consultation_id: string | null; hospitalisation_id: string | null; forme: { libelle: string } | null;
  voie: { libelle: string } | null; acte: { libelle: string } | null;
  cree_par?: string | null; created_at?: string | null; debut_at?: string | null; prescripteur_nom?: string | null;
  frequence_valeur?: number | null; frequence_unite?: string | null; nombre_prises?: number | null; duree_jours?: number | null;
  rythme_prescription?: unknown;
  dosage_valeur?: number | null; dosage_unite?: string | null; dose_par_kg?: number | null; poids_prescription?: number | null;
};

export type ExecStatut = "planifiee" | "faite" | "faite_en_retard" | "rattrapee" | "non_administree";

export type Exec = {
  id: string; scheduled_at: string; done_at: string | null; observation: string | null;
  statut: ExecStatut; motif_retard: string | null; rattrapage_de: string | null;
  done_by?: string | null; regularise_par?: string | null; regularise_le?: string | null; executant_nom?: string | null;
  traitement: Treatment | null;
};

export type Status = "fait" | "a_faire" | "en_retard" | "suspendu" | "non_administree";

export const TREATMENT_SELECT =
  "id,type,medicament,posologie,instructions,retard_valeur,retard_unite,suspended_at,suspension_reason,perfusion_debit_gouttes_min,perfusion_ajouts,relais_oral,relais_statut,patient_id,consultation_id,hospitalisation_id,cree_par,prescripteur_nom,created_at,debut_at,frequence_valeur,frequence_unite,nombre_prises,duree_jours,dosage_valeur,dosage_unite,dose_par_kg,poids_prescription,rythme_prescription,forme:formes_pharmaceutiques(libelle),voie:voies_administration(libelle),acte:actes_infirmiers(libelle)";

export const EXECUTION_SELECT = `id,scheduled_at,done_at,observation,statut,motif_retard,rattrapage_de,done_by,regularise_par,regularise_le,executant_nom,traitement:traitements!inner(${TREATMENT_SELECT})`;

/** Nom du prescripteur saisi, sinon nom du compte auteur. */
export function prescriberName(treatment: Treatment | null, staff: Record<string, string>) {
  return treatment?.prescripteur_nom || (treatment?.cree_par ? staff[treatment.cree_par] : "") || "—";
}

/** Nom de l'exécutant saisi, sinon nom du compte auteur. */
export function performerName(item: Exec, staff: Record<string, string>) {
  return item.executant_nom || (item.done_by ? staff[item.done_by] : "") || "—";
}

export function formatDelta(milliseconds: number) {
  const minutes = Math.floor(Math.abs(milliseconds) / 60_000);
  if (minutes < 60) return `${Math.max(1, minutes)} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
  return `${Math.floor(hours / 24)} j${hours % 24 ? ` ${hours % 24} h` : ""}`;
}

export function thresholdMs(treatment: Treatment | null) {
  const multiplier = treatment?.retard_unite === "jour" ? 86_400_000 : treatment?.retard_unite === "heure" ? 3_600_000 : 60_000;
  return (treatment?.retard_valeur ?? 30) * multiplier;
}

export function fmtDateTime(value?: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function statusOf(item: Exec, now: number): { status: Status; detail: string } {
  if (item.statut === "non_administree") return { status: "non_administree", detail: item.motif_retard ? `Non administrée — ${item.motif_retard}` : "Non administrée" };
  if (item.traitement?.suspended_at) return { status: "suspendu", detail: item.traitement.suspension_reason || "Traitement suspendu" };
  const scheduled = new Date(item.rattrapage_de ?? item.scheduled_at).getTime();
  if (item.done_at) {
    const delta = new Date(item.done_at).getTime() - scheduled;
    const base = item.statut === "rattrapee"
      ? `Rattrapée le ${fmtDateTime(item.done_at)}`
      : Math.abs(delta) < 60_000 ? "À l’heure" : delta > 0 ? `Retard ${formatDelta(delta)}` : `Avance ${formatDelta(delta)}`;
    return { status: "fait", detail: item.motif_retard ? `${base} — ${item.motif_retard}` : base };
  }
  if (now > scheduled + thresholdMs(item.traitement)) return { status: "en_retard", detail: `Depuis ${formatDelta(now - scheduled)}` };
  return { status: "a_faire", detail: scheduled <= now ? "Maintenant" : `Dans ${formatDelta(scheduled - now)}` };
}

export function treatmentLabel(treatment: Treatment | null) {
  if (!treatment) return "—";
  if (treatment.type === "acte") return [treatment.acte?.libelle, treatment.instructions].filter(Boolean).join(" · ") || "Acte infirmier";
  const additions = treatment.type === "perfusion" && treatment.perfusion_ajouts?.length ? ` + ${treatment.perfusion_ajouts.map((item) => `${item.product} ${item.amount} ${item.unit}`).join(", ")}` : "";
  const flow = treatment.perfusion_debit_gouttes_min ? ` · ${treatment.perfusion_debit_gouttes_min} gouttes/min` : "";
  return [treatment.medicament, treatment.forme?.libelle, treatment.voie?.libelle, treatment.posologie].filter(Boolean).join(" · ") + additions + flow;
}

export function treatmentRhythmLabel(treatment: Treatment | null) {
  if (!treatment) return "—";
  const guided = savedGuidedRhythmLabel(treatment.rythme_prescription);
  if (guided) return guided;
  const unit = treatment.frequence_unite ?? "jour";
  const frequency = treatment.frequence_valeur ?? 1;
  const doses = treatment.nombre_prises ?? 1;
  const rhythm = unit === "jour"
    ? `${doses} ${doses > 1 ? "prises" : "prise"} par jour`
    : `toutes les ${frequency} ${unit}${frequency > 1 ? "s" : ""}`;
  const duration = treatment.duree_jours ? ` · ${treatment.duree_jours} ${treatment.duree_jours > 1 ? "jours" : "jour"}` : "";
  return `${rhythm}${duration}`;
}

export function treatmentDosageLabel(treatment: Treatment | null) {
  if (!treatment) return "—";
  if (treatment.dosage_valeur) {
    const perKg = treatment.dose_par_kg ? ` (${treatment.dose_par_kg} mg/kg${treatment.poids_prescription ? ` · ${treatment.poids_prescription} kg` : ""})` : "";
    return `${treatment.dosage_valeur} ${treatment.dosage_unite ?? ""}${perKg}`.trim();
  }
  return treatment.posologie || "—";
}
