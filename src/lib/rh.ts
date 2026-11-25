export type AbsenceType = "absence" | "permission" | "conge" | "retard";
export const ABSENCE_LABELS: Record<AbsenceType, string> = { absence: "Absence", permission: "Permission", conge: "Congé", retard: "Retard" };
export const CRENEAUX = ["8H/16H", "16H/8H"] as const;
export type Creneau = (typeof CRENEAUX)[number];
export type AbsenceLike = { agent_id: string; type: string; date_debut: string; date_fin: string };

/** Agents indisponibles à une date (YYYY-MM-DD). Un retard ne rend pas indisponible. */
export function unavailableOn(date: string, absences: AbsenceLike[]): Map<string, AbsenceType> {
  const m = new Map<string, AbsenceType>();
  for (const a of absences) {
    if (a.type === "retard") continue;
    if (a.date_debut <= date && date <= a.date_fin) m.set(a.agent_id, a.type as AbsenceType);
  }
  return m;
}

export function monthDays(year: number, month0: number): string[] {
  const n = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${year}-${String(month0 + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`);
}

const JOURS = ["DIMANCHE", "LUNDI", "MARDI", "MERCREDI", "JEUDI", "VENDREDI", "SAMEDI"];
export function dayLabel(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()}`;
}

export function countDays(a: { date_debut: string; date_fin: string }): number {
  return Math.round((Date.parse(a.date_fin) - Date.parse(a.date_debut)) / 86400000) + 1;
}
