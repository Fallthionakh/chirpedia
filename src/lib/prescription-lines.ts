import { ordonnanceLine, type TreatmentRow } from "@/lib/ordonnance-sortie-pdf";

export function prescriptionLines(t: TreatmentRow & { prescription_lines?: unknown }): string[] {
  if (Array.isArray(t.prescription_lines) && t.prescription_lines.every((line) => typeof line === "string")) return t.prescription_lines;
  if (!t.dosage_valeur && t.posologie) {
    const duration = `Durée : ${t.duree_jours ?? "—"} jour${(t.duree_jours ?? 0) > 1 ? "s" : ""} — à partir du ${new Date(t.debut_at).toLocaleDateString("fr-FR")}`;
    return [t.posologie, duration];
  }
  const start = `À partir du ${new Date(t.debut_at).toLocaleDateString("fr-FR")}`;
  return [ordonnanceLine(t), start, ...(t.instructions ? [t.instructions] : [])];
}