export type TrancheCons = "0_28j" | "29j_35m" | "3_6a" | "7_11a" | "12_15a" | "hors";
export type TrancheNouv = TrancheCons;

export const TRANCHES_CONS: { key: TrancheCons; label: string }[] = [
  { key: "0_28j", label: "0-28 j" },
  { key: "29j_35m", label: "29 j-35 m" },
  { key: "3_6a", label: "3-6 ans" },
  { key: "7_11a", label: "7-11 ans" },
  { key: "12_15a", label: "12-15 ans" },
];

export const TRANCHES_NOUV: { key: TrancheNouv; label: string }[] = TRANCHES_CONS;

export const EMPTY_TRANCHES: Record<TrancheCons, number> = {
  "0_28j": 0, "29j_35m": 0, "3_6a": 0, "7_11a": 0, "12_15a": 0, hors: 0,
};

function fromTrancheValue(v: string | null | undefined): TrancheCons {
  switch (v) {
    case "0_28j":
    case "29j_35m":
    case "3_6a":
    case "7_11a":
    case "12_15a":
      return v;
    default:
      return "hors";
  }
}

export function trancheAtDate(
  dateNaissance: string | null | undefined,
  ref: string | Date,
  trancheAge?: string | null,
): TrancheCons {
  if (!dateNaissance) return fromTrancheValue(trancheAge);
  const dob = new Date(dateNaissance);
  const r = new Date(ref);
  if (isNaN(dob.getTime()) || isNaN(r.getTime())) return fromTrancheValue(trancheAge);
  const jours = Math.floor((r.getTime() - dob.getTime()) / 86_400_000);
  if (jours < 0) return "hors";
  if (jours <= 28) return "0_28j";
  const mois = (r.getFullYear() - dob.getFullYear()) * 12 + (r.getMonth() - dob.getMonth()) - (r.getDate() < dob.getDate() ? 1 : 0);
  if (mois < 36) return "29j_35m";
  const ans = Math.floor(mois / 12);
  if (ans <= 6) return "3_6a";
  if (ans <= 11) return "7_11a";
  if (ans <= 15) return "12_15a";
  return "hors";
}

export function trancheNouvAtDate(
  dateNaissance: string | null | undefined,
  ref: string | Date,
  trancheAge?: string | null,
): TrancheNouv {
  return trancheAtDate(dateNaissance, ref, trancheAge);
}

/** Retire les accents et uniformise la ponctuation. */
function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Corrections orthographiques et abréviations courantes (après majuscules/sans accents). */
const SPELLING: [RegExp, string][] = [
  [/\bFX\b/g, "FRACTURE"],
  [/\bFRACTURES\b/g, "FRACTURE"],
  [/\bCONTUSIONS\b/g, "CONTUSION"],
  [/\bFEMURE?S?\b/g, "FEMUR"],
  [/\bAVANT\s*-\s*BRAS\b/g, "AVANT BRAS"],
  [/\bAVANT BRAS BRAS\b/g, "AVANT BRAS"],
  [/\b0+(\d)\b/g, "$1"],
  [/\bDEUX\b/g, "2"],
  [/\b2 BRAS DE L' ?AVANT BRAS\b/g, "2 OS DE L'AVANT BRAS"],
  [/\bL' ?AVANT\b/g, "L'AVANT"],
  [/\bLAVANT\b/g, "L'AVANT"],
  [/\bSUPRA\s*-?\s*CONDYLIENNE\b/g, "SUPRACONDYLIENNE"],
];

/** Articles et prépositions ignorés pour le regroupement (« du coude » = « coude »). */
const ARTICLES = /(^|\s)(DE L'|DE LA|D'|L'|DU|DES|DE|LA|LE|LES|AU|AUX)(?=\s|$)/g;

/**
 * Normalise un diagnostic pour les rapports, SANS modifier les données enregistrées :
 * majuscules, sans accents, sans latéralité (droit / gauche / bilatéral),
 * fautes et abréviations courantes corrigées (Fx, fémure, 02 os, avant-bras),
 * articles ignorés — afin que les variantes d'une même affection soient comptées ensemble.
 */
export function normalizeDiag(s: string | null | undefined): string {
  let out = stripAccents((s ?? "").toUpperCase())
    .replace(/[’`]/g, "'")
    .replace(/[()?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!out) return "(non précisé)";
  for (const [re, rep] of SPELLING) out = out.replace(re, rep);

  // Retrait des mentions de latéralité (mots entiers)
  const LAT = /\b(DROITES?|DROITS?|GAUCHES?|BILATERALES?|BILATERAUX|BILATERAL|BILAT|DRTE?|DRT|DTS?|DT)\b/g;
  let cleaned = out.replace(LAT, " ");
  // Abréviations isolées D / G et « G/D »
  cleaned = cleaned.replace(/\b[DG]\s*\/\s*[DG]\b/g, " ").replace(/\b[DG]\b/g, " ");
  cleaned = cleaned.replace(/\s+/g, " ").trim();

  cleaned = cleaned.replace(ARTICLES, " ").replace(/\s+/g, " ").trim();
  cleaned = cleaned.replace(/\s*[-,;/+]+\s*$/g, "").replace(/^\s*[-,;/+]+\s*/g, "").trim();

  if (!cleaned) return out; // ex. diagnostic réduit à « GAUCHE » : on garde l'original
  return cleaned;
}

/** Clé de groupe : « Fracture », « Fractures », « FRACTURE » sont le même groupe. */
function groupKey(nom: string): string {
  return stripAccents(nom.toUpperCase()).replace(/[^A-Z ]/g, " ").replace(/\b(\w+?)S\b/g, "$1").replace(/\s+/g, " ").trim();
}

/** Groupe imposé par la nature du diagnostic (premier mot), quel que soit le groupe saisi. */
function forcedGroupe(key: string): string | null {
  if (/^CONTUSION\b/.test(key)) return "Contusions";
  if (/^FRACTURE\b/.test(key)) return "Fractures";
  return null;
}


export type PathoGroupeIndex = {
  pathoToGroupe: Map<string, string | null>; // normalized nom -> groupe_id
  groupesById: Map<string, string>; // groupe_id -> nom (canonique)
  synonymes: Map<string, string>; // ancien libellé normalisé -> libellé normalisé actuel
};

export function buildPathoGroupeIndex(
  pathologies: { nom: string; groupe_id: string | null }[],
  groupes: { id: string; nom: string }[],
  synonymes: { terme: string; libelle_normalise: string }[] = [],
): PathoGroupeIndex {
  const syn = new Map<string, string>();
  for (const s of synonymes) {
    const a = normalizeDiag(s.terme), b = normalizeDiag(s.libelle_normalise);
    if (a && b && a !== b) syn.set(a, b);
  }
  const pathoToGroupe = new Map<string, string | null>();
  for (const p of pathologies) {
    const k = normalizeDiag(p.nom);
    if (!pathoToGroupe.get(k)) pathoToGroupe.set(k, p.groupe_id);
  }
  // Fusion des groupes synonymes : le premier nom rencontré (ordre alpha) sert de libellé.
  const canon = new Map<string, string>();
  const sorted = [...groupes].sort((a, b) => a.nom.localeCompare(b.nom));
  const groupesById = new Map<string, string>();
  for (const g of sorted) {
    const k = groupKey(g.nom);
    if (!canon.has(k)) canon.set(k, g.nom.charAt(0).toUpperCase() + g.nom.slice(1));
    groupesById.set(g.id, canon.get(k) ?? g.nom);
  }
  return { pathoToGroupe, groupesById, synonymes: syn };
}

export function resolveGroupeName(diag: string | null | undefined, idx: PathoGroupeIndex): string {
  return resolvePathoGroupe(diag, idx).groupe;
}

/**
 * Résout un diagnostic (texte libre) vers la pathologie normalisée et son groupe.
 * - le groupe actuel du référentiel est prioritaire
 * - correspondance exacte (normalisée) en priorité
 * - sinon, correspondance souple par inclusion (la plus longue gagne)
 */
export function resolvePathoGroupe(
  diag: string | null | undefined,
  idx: PathoGroupeIndex,
): { patho: string; groupe: string } {
  let key = normalizeDiag(diag);
  const visited = new Set<string>();
  while (!idx.pathoToGroupe.has(key) && !visited.has(key)) {
    visited.add(key);
    const next = idx.synonymes.get(key);
    if (!next) break;
    key = next;
  }
  const fallback = forcedGroupe(key);
  // Un diagnostic absent du référentiel utilise le même libellé de groupe,
  // jamais un second groupe artificiel « Fractures » à côté de « Fracture ».
  const fallbackName = fallback
    ? [...idx.groupesById.values()].find((name) => groupKey(name) === groupKey(fallback)) ?? fallback
    : "(sans groupe)";
  const nameForGid = (gid: string | null | undefined) =>
    gid ? (idx.groupesById.get(gid) ?? "(sans groupe)") : "(sans groupe)";
  if (idx.pathoToGroupe.has(key)) {
    return { patho: key, groupe: nameForGid(idx.pathoToGroupe.get(key)) };
  }
  let best: { patho: string; len: number; gid: string | null | undefined } | null = null;
  for (const [name, gid] of idx.pathoToGroupe.entries()) {
    if (!name || name.length < 4) continue;
    if (key.includes(name) || name.includes(key)) {
      if (!best || name.length > best.len) best = { patho: name, len: name.length, gid };
    }
  }
  if (best) return { patho: best.patho, groupe: nameForGid(best.gid) };
  return { patho: key, groupe: fallbackName };
}


export function joursEntre(d1: string, d2: string | null): number {
  const a = new Date(d1);
  const b = d2 ? new Date(d2) : new Date();
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24)));
}

export function downloadCSV(filename: string, rows: (string | number)[][]) {
  const csv = rows
    .map((r) => r.map((c) => {
      const s = String(c ?? "");
      return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(";"))
    .join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Sépare un diagnostic composé (« HO + Hernie inguinale », « A et B ») en diagnostics distincts,
 * pour les compter séparément. Les fragments sans au moins 3 lettres (ex. « orteils 4 et 5 »)
 * restent rattachés au précédent. Le texte enregistré n'est jamais modifié.
 */
export function splitDiagnostics(s: string | null | undefined): string[] {
  const raw = (s ?? "").trim();
  if (!raw) return [raw];
  const parts = raw.split(/\s*\+\s*|\s*;\s*|\s+(?:et|ET|Et)\s+/);
  const out: string[] = [];
  for (const p of parts) {
    const t = p.trim();
    if (!t) continue;
    const letters = (t.match(/\p{L}/gu) ?? []).length;
    if (letters < 3 && out.length) out[out.length - 1] += " et " + t;
    else out.push(t);
  }
  return out.length ? out : [raw];
}

/** Résout chaque diagnostic d'un libellé composé, sans doublon de pathologie. */
export function resolveAllPathoGroupes(
  diag: string | null | undefined,
  idx: PathoGroupeIndex,
): { patho: string; groupe: string }[] {
  const seen = new Set<string>();
  const res: { patho: string; groupe: string }[] = [];
  for (const part of splitDiagnostics(diag)) {
    const r = resolvePathoGroupe(part, idx);
    const k = r.groupe + "|" + r.patho;
    if (seen.has(k)) continue;
    seen.add(k);
    res.push(r);
  }
  return res;
}
