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

/** À l'ouverture, un mois courant vide cède la place au dernier mois qui contient un planning. */
export function preferredGardeMonth(
  current: { y: number; m: number },
  currentGardeCount: number,
  latestGardeDate?: string,
): { y: number; m: number } {
  if (currentGardeCount > 0 || !latestGardeDate) return current;
  const [y, m] = latestGardeDate.split("-").map(Number);
  if (!y || !m || m < 1 || m > 12) return current;
  return { y, m: m - 1 };
}

const JOURS = ["DIMANCHE", "LUNDI", "MARDI", "MERCREDI", "JEUDI", "VENDREDI", "SAMEDI"];
export function dayLabel(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()}`;
}

export function countDays(a: { date_debut: string; date_fin: string }): number {
  return Math.round((Date.parse(a.date_fin) - Date.parse(a.date_debut)) / 86400000) + 1;
}

/** Nom tel qu'écrit dans la liste de garde : PRÉNOM [NOM], en majuscules. */
export function agentDisplayName(a: { prenom: string; nom: string }): string {
  const n = a.nom && a.nom.trim() !== "—" ? a.nom.trim() : "";
  return `${a.prenom.trim()} ${n}`.trim().toUpperCase();
}

export const AGENT_COLOR_COUNT = 12;
/** Index de couleur stable selon l'ordre alphabétique des agents. */
export function agentColorIndex(ids: string[], id: string): number {
  const i = [...ids].sort().indexOf(id);
  return (i < 0 ? 0 : i) % AGENT_COLOR_COUNT;
}

export const CRENEAU_HEURES: Record<string, number> = { "8H/16H": 8, "16H/8H": 16 };
export const STATUT_GARDE_LABELS: Record<string, string> = { programmee: "Programmée", effectuee: "Effectuée", absent: "Absent" };

const iso = (d: Date) => d.toISOString().slice(0, 10);
function easter(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, month - 1, day));
}
const plus = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
/** Jours fériés du Sénégal calculables (fêtes musulmanes à ajouter manuellement : dates lunaires). */
export function senegalHolidays(y: number): { date: string; libelle: string }[] {
  const e = easter(y);
  return [
    { date: `${y}-01-01`, libelle: "Jour de l'an" },
    { date: iso(plus(e, 1)), libelle: "Lundi de Pâques" },
    { date: `${y}-04-04`, libelle: "Fête de l'Indépendance" },
    { date: `${y}-05-01`, libelle: "Fête du Travail" },
    { date: iso(plus(e, 39)), libelle: "Ascension" },
    { date: iso(plus(e, 50)), libelle: "Lundi de Pentecôte" },
    { date: `${y}-08-15`, libelle: "Assomption" },
    { date: `${y}-11-01`, libelle: "Toussaint" },
    { date: `${y}-12-25`, libelle: "Noël" },
  ].sort((a, b) => a.date.localeCompare(b.date));
}

export type Periode = "semaine" | "mois" | "annee";
/** Bornes [début, fin] incluses de la période contenant la date (semaine du lundi au dimanche). */
export function periodRange(kind: Periode, date: string): [string, string] {
  const d = new Date(`${date}T00:00:00Z`);
  if (kind === "annee") return [`${d.getUTCFullYear()}-01-01`, `${d.getUTCFullYear()}-12-31`];
  if (kind === "mois") return [iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1))), iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)))];
  const start = plus(d, -((d.getUTCDay() + 6) % 7));
  return [iso(start), iso(plus(start, 6))];
}

export type GardeLike = { agent_id: string; date_garde: string; creneau: string; statut?: string | null };
export type GardeStat = { agent_id: string; gardes: number; heures: number; nonEffectuees: number; permanences: number; heuresPermanence: number; permanencesNonEffectuees: number };
/** Statistiques par agent : une garde absente compte comme programmée non effectuée et ne compte pas d'heures. */
export function gardeStats(gardes: GardeLike[], from: string, to: string): Map<string, GardeStat> {
  const m = new Map<string, GardeStat>();
  for (const g of gardes) {
    if (g.date_garde < from || g.date_garde > to) continue;
    const s = m.get(g.agent_id) ?? { agent_id: g.agent_id, gardes: 0, heures: 0, nonEffectuees: 0, permanences: 0, heuresPermanence: 0, permanencesNonEffectuees: 0 };
    const absent = g.statut === "absent";
    const h = absent ? 0 : CRENEAU_HEURES[g.creneau] ?? 0;
    s.gardes++; s.heures += h; if (absent) s.nonEffectuees++;
    if (g.creneau === "16H/8H") { s.permanences++; s.heuresPermanence += h; if (absent) s.permanencesNonEffectuees++; }
    m.set(g.agent_id, s);
  }
  return m;
}
