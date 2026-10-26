// Numération Formule Sanguine (hémogramme) — saisie individualisée, criticité marquée manuellement.
export type NfsValue = { valeur?: string; unite?: string; critique?: boolean; alerte?: "approuvee" | "rejetee" };
export type NfsData = Record<string, NfsValue>;

export type NfsField = { key: string; label: string; abbr: string; unites: string[]; ref?: string };
export type NfsGroup = { title: string; fields: NfsField[] };

const CELL = ["10³/µL", "10⁹/L", "/mm³", "G/L"];
const PCT = ["%"];

export const NFS_GROUPS: NfsGroup[] = [
  { title: "Globules rouges", fields: [
    { key: "rbc", label: "Globules rouges", abbr: "RBC", unites: ["10⁶/µL", "10¹²/L", "T/L", "/mm³"], ref: "3,50 – 5,50" },
    { key: "hgb", label: "Hémoglobine", abbr: "HGB", unites: ["g/dL", "g/L", "mmol/L"], ref: "11,0 – 16,0" },
    { key: "hct", label: "Hématocrite", abbr: "HCT", unites: PCT, ref: "37,0 – 54,0" },
    { key: "mcv", label: "VGM", abbr: "MCV", unites: ["fL", "µm³"], ref: "80,0 – 100,0" },
    { key: "mch", label: "TCMH", abbr: "MCH", unites: ["pg"], ref: "27,0 – 34,0" },
    { key: "mchc", label: "CCMH", abbr: "MCHC", unites: ["g/dL", "g/L", "%"], ref: "32,0 – 36,0" },
    { key: "rdw_sd", label: "IDR-SD", abbr: "RDW-SD", unites: ["fL"], ref: "35,0 – 56,0" },
    { key: "rdw_cv", label: "IDR-CV", abbr: "RDW-CV", unites: PCT, ref: "11,0 – 16,0" },
  ] },
  { title: "Globules blancs", fields: [
    { key: "wbc", label: "Globules blancs", abbr: "WBC", unites: CELL, ref: "4,00 – 10,00" },
    { key: "neut", label: "Neutrophiles", abbr: "NEUT#", unites: CELL, ref: "2,00 – 7,00" },
    { key: "neut_pct", label: "Neutrophiles %", abbr: "NEUT%", unites: PCT },
    { key: "lymph", label: "Lymphocytes", abbr: "LYMPH#", unites: CELL, ref: "0,80 – 4,00" },
    { key: "lymph_pct", label: "Lymphocytes %", abbr: "LYMPH%", unites: PCT },
    { key: "mono", label: "Monocytes", abbr: "MONO#", unites: CELL, ref: "0,12 – 1,20" },
    { key: "mono_pct", label: "Monocytes %", abbr: "MONO%", unites: PCT },
    { key: "eo", label: "Éosinophiles", abbr: "EO#", unites: CELL, ref: "0,02 – 0,50" },
    { key: "eo_pct", label: "Éosinophiles %", abbr: "EO%", unites: PCT },
    { key: "baso", label: "Basophiles", abbr: "BASO#", unites: CELL, ref: "0,00 – 0,10" },
    { key: "baso_pct", label: "Basophiles %", abbr: "BASO%", unites: PCT },
    { key: "ig", label: "GB immatures", abbr: "IG#", unites: CELL, ref: "0,00 – 7,00" },
    { key: "ig_pct", label: "GB immatures %", abbr: "IG%", unites: PCT },
  ] },
  { title: "Plaquettes", fields: [
    { key: "plt", label: "Plaquettes", abbr: "PLT", unites: CELL, ref: "150 – 450" },
    { key: "pdw", label: "PDW", abbr: "PDW", unites: ["fL", "%"], ref: "9,0 – 17,0" },
    { key: "mpv", label: "VPM", abbr: "MPV", unites: ["fL"], ref: "6,5 – 12,0" },
    { key: "plcr", label: "P-LCR", abbr: "P-LCR", unites: PCT, ref: "9,0 – 45,0" },
    { key: "pct", label: "Thrombocrite", abbr: "PCT", unites: PCT, ref: "0,11 – 0,28" },
  ] },
];

export const NFS_FIELDS = NFS_GROUPS.flatMap((g) => g.fields);
// Anciens champs génériques remplacés par le bloc NFS (affichés seulement s'ils contiennent une valeur).
export const LEGACY_NFS_KEYS = ["lab_gr", "lab_gb", "lab_hb", "lab_vgm", "lab_plaquettes", "lab_hematocrite"];

export function parseNfs(raw: unknown): NfsData {
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as NfsData) : {};
}
export function nfsUnit(f: NfsField, v?: NfsValue) { return v?.unite || f.unites[0]; }

// Alerte automatique : hors plage de référence (seulement dans l'unité par défaut).
export function nfsAuto(f: NfsField, v?: NfsValue): "bas" | "haut" | null {
  if (!v?.valeur || !f.ref || nfsUnit(f, v) !== f.unites[0]) return null;
  const n = parseFloat(v.valeur.replace(",", ".")); if (isNaN(n)) return null;
  const [lo, hi] = f.ref.split("–").map((s) => parseFloat(s.trim().replace(",", ".")));
  return n < lo ? "bas" : n > hi ? "haut" : null;
}
/** Résultat à surligner : marqué critique, ou alerte automatique non rejetée. */
export function nfsHighlighted(f: NfsField, v?: NfsValue) {
  return !!v?.valeur && (!!v.critique || (!!nfsAuto(f, v) && v.alerte !== "rejetee"));
}
