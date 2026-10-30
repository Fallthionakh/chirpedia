export type StayDates = { date_entree: string; date_sortie: string | null; discharge_date?: string | null; discharge_time?: string | null; hospitalization_status?: string | null; pending_admission?: boolean };
export const stayExitDate = (stay: StayDates) => stay.discharge_date || stay.date_sortie || null;

/** No admission time is inferred from record creation. Month = 30 elapsed days. */
export function formatStayDuration(stay: StayDates, now = new Date()): string {
  if (stay.pending_admission) return "—";
  const exit = stayExitDate(stay);
  if (!exit && stay.hospitalization_status === "cloturee") return "—";
  const timed = /T\d{2}:\d{2}/.test(stay.date_entree);
  const start = new Date(timed ? stay.date_entree : `${stay.date_entree}T00:00:00Z`);
  const end = exit ? new Date(/T\d{2}:\d{2}/.test(exit) ? exit : `${exit}T${timed && stay.discharge_time ? stay.discharge_time : "00:00:00"}Z`) : timed ? now : new Date(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
  const minutes = (end.getTime() - start.getTime()) / 60000;
  if (!Number.isFinite(minutes) || minutes < 0) return "Dates à vérifier";
  const precise = timed && (!exit || /T\d{2}:\d{2}/.test(exit) || !!stay.discharge_time);
  if (!precise && minutes < 1440) return "< 1 jour";
  const unit = [{ limit: 60, divisor: 1, name: "minute" }, { limit: 1440, divisor: 60, name: "heure" }, { limit: 10080, divisor: 1440, name: "jour" }, { limit: 43200, divisor: 10080, name: "semaine" }, { limit: Infinity, divisor: 43200, name: "mois" }].find((u) => minutes < u.limit);
  if (!unit) return "—";
  const value = Math.floor(minutes / unit.divisor * 10) / 10;
  return `${value.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ${unit.name}${value > 1 && unit.name !== "mois" ? "s" : ""}`;
}