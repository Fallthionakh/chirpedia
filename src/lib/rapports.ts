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

/**
 * Normalise un diagnostic pour les rapports :
 * majuscules, sans accents, sans mention de côté (droit / gauche / bilatéral),
 * afin que les variantes latérales d'une même affection soient comptées ensemble.
 */
export function normalizeDiag(s: string | null | undefined): string {
  let out = stripAccents((s ?? "").toUpperCase())
    .replace(/[’`]/g, "'")
    .replace(/[()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!out) return "(non précisé)";

  // Retrait des mentions de latéralité (mots entiers)
  const LAT = /\b(DROITES?|DROITS?|DROITE|DROIT|GAUCHES?|GAUCHE|BILATERALES?|BILATERAUX|BILATERALE|BILATERAL|BILAT|DRTE?|DRT|DTS?|DT)\b/g;
  let cleaned = out.replace(LAT, " ");
  // Abréviations isolées D / G (jamais si c'est le seul mot restant)
  cleaned = cleaned.replace(/\b[DG]\b/g, " ");
  cleaned = cleaned.replace(/\s+/g, " ").trim();

  // Nettoyage des articles/prépositions orphelins en fin de libellé
  cleaned = cleaned
    .replace(/\s*[-,;/]+\s*$/g, "")
    .replace(/\b(DE\s+L'|DE\s+LA|DE\s+|DU\s+|DES\s+|D'|LE\s+|LA\s+|L'|LES\s+|AU\s+|AUX\s+)$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return out; // ex. diagnostic réduit à « GAUCHE » : on garde l'original
  return cleaned;
}


export type PathoGroupeIndex = {
  pathoToGroupe: Map<string, string | null>; // normalized nom -> groupe_id
  groupesById: Map<string, string>; // groupe_id -> nom
};

export function buildPathoGroupeIndex(
  pathologies: { nom: string; groupe_id: string | null }[],
  groupes: { id: string; nom: string }[],
): PathoGroupeIndex {
  const pathoToGroupe = new Map<string, string | null>();
  for (const p of pathologies) pathoToGroupe.set(normalizeDiag(p.nom), p.groupe_id);
  const groupesById = new Map<string, string>();
  for (const g of groupes) groupesById.set(g.id, g.nom);
  return { pathoToGroupe, groupesById };
}

export function resolveGroupeName(diag: string | null | undefined, idx: PathoGroupeIndex): string {
  return resolvePathoGroupe(diag, idx).groupe;
}

/**
 * Résout un diagnostic (texte libre) vers la pathologie de référence et son groupe.
 * - correspondance exacte (normalisée) en priorité
 * - sinon, correspondance souple par inclusion sur le nom de la pathologie
 *   (la plus longue gagne), afin de rattacher les diagnostics libres au
 *   groupe défini dans la gestion des pathologies.
 */
export function resolvePathoGroupe(
  diag: string | null | undefined,
  idx: PathoGroupeIndex,
): { patho: string; groupe: string } {
  const key = normalizeDiag(diag);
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
  return { patho: key, groupe: "(sans groupe)" };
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
