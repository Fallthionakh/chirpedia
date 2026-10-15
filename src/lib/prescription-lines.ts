import { treatmentName, treatmentDosage, treatmentRoute, treatmentRhythm, type TreatmentRow } from "@/lib/ordonnance-sortie-pdf";

export function prescriptionLines(t: TreatmentRow & { prescription_lines?: unknown }): string[] {
  if (Array.isArray(t.prescription_lines) && t.prescription_lines.every((line) => typeof line === "string")) return t.prescription_lines;
  const duration = `Durée : ${t.duree_jours ?? "—"} jour${(t.duree_jours ?? 0) > 1 ? "s" : ""} — à partir du ${new Date(t.debut_at).toLocaleDateString("fr-FR")}`;
  if (!t.dosage_valeur && t.posologie) return [t.posologie, duration];
  return [[treatmentName(t), treatmentRoute(t) === "—" ? "" : treatmentRoute(t)].filter(Boolean).join(" — "), treatmentDosage(t), treatmentRhythm(t), duration, ...(t.instructions ? [t.instructions] : [])];
}