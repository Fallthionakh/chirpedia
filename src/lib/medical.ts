export type TrancheAgeValue = "0_28j" | "29j_35m" | "3_6a" | "7_11a" | "12_15a" | "0j_15a" | "inconnu";

export const TRANCHES_AGE: { value: TrancheAgeValue; label: string; type: string }[] = [
  { value: "0_28j", label: "0 à 28 jours", type: "NNE (Nouveau-né)" },
  { value: "29j_35m", label: "29 jours à 35 mois", type: "Nourrisson" },
  { value: "3_6a", label: "3 à 6 ans", type: "Petit enfant" },
  { value: "7_11a", label: "7 à 11 ans", type: "Grande enfance" },
  { value: "12_15a", label: "12 à 15 ans", type: "Adolescence" },
  { value: "0j_15a", label: "0 jours à 15 ans", type: "Pédiatrie (tous âges)" },
  { value: "inconnu", label: "Inconnu", type: "Inconnu" },
];

export function trancheLabel(t: string | null | undefined): string | null {
  if (!t) return null;
  return TRANCHES_AGE.find((x) => x.value === t)?.label ?? null;
}

export function typeFromTranche(t: string | null | undefined): string | null {
  if (!t) return null;
  return TRANCHES_AGE.find((x) => x.value === t)?.type ?? null;
}

/** Calcule la tranche d'âge à partir d'une valeur numérique (1..15) ou "inconnu" + unité. */
export function trancheFromAgeUnit(
  value: number | "inconnu" | null | undefined,
  unit: "mois" | "ans" | null | undefined,
): TrancheAgeValue | null {
  if (value === "inconnu") return "inconnu";
  if (value == null || !unit) return null;
  const v = Number(value);
  if (!Number.isFinite(v) || v <= 0) return null;
  if (unit === "mois") {
    if (v < 36) return "29j_35m";
    const ans = Math.floor(v / 12);
    return ansToTranche(ans);
  }
  return ansToTranche(v);
}
function ansToTranche(ans: number): TrancheAgeValue | null {
  if (ans < 1) return "29j_35m";
  if (ans <= 2) return "29j_35m";
  if (ans <= 6) return "3_6a";
  if (ans <= 11) return "7_11a";
  if (ans <= 15) return "12_15a";
  return null;
}

export function sexeLabel(s: string | null | undefined): string {
  if (s === "M") return "Garçon";
  if (s === "F") return "Fille";
  if (s === "I") return "Indéterminé";
  return "—";
}

function typeFromDdn(dn: string | Date | null | undefined): string | null {
  if (!dn) return null;
  const dob = new Date(dn); const now = new Date();
  if (isNaN(dob.getTime())) return null;
  const jours = Math.floor((now.getTime() - dob.getTime()) / 86_400_000);
  if (jours <= 28) return "NNE (Nouveau-né)";
  const mois = (now.getFullYear() - dob.getFullYear()) * 12 + (now.getMonth() - dob.getMonth());
  if (mois < 36) return "Nourrisson";
  const ans = Math.floor(mois / 12);
  if (ans <= 6) return "Petit enfant";
  if (ans <= 11) return "Grande enfance";
  return "Adolescence";
}

export function typeAgeFor(p: { date_naissance?: string | null; tranche_age?: string | null } | null | undefined): string | null {
  if (!p) return null;
  if (p.date_naissance) return typeFromDdn(p.date_naissance);
  return typeFromTranche(p.tranche_age);
}

export function calculerAge(dateNaissance: string | Date | null | undefined): string {
  if (!dateNaissance) return "—";
  const dob = new Date(dateNaissance);
  if (isNaN(dob.getTime())) return "—";
  const now = new Date();
  let mois = (now.getFullYear() - dob.getFullYear()) * 12 + (now.getMonth() - dob.getMonth());
  if (now.getDate() < dob.getDate()) mois -= 1;
  if (mois < 1) {
    const jours = Math.floor((now.getTime() - dob.getTime()) / (1000 * 60 * 60 * 24));
    return `${jours} j`;
  }
  if (mois < 24) return `${mois} mois`;
  const ans = Math.floor(mois / 12);
  return `${ans} ans`;
}

export function ageDisplay(p: { date_naissance?: string | null; tranche_age?: string | null } | null | undefined): string {
  if (!p) return "—";
  if (p.date_naissance) return calculerAge(p.date_naissance);
  const lbl = trancheLabel(p.tranche_age);
  return lbl ?? "—";
}

export function formatDate(d: string | Date | null | undefined): string {
  if (!d) return "—";
  const date = new Date(d);
  if (isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function trancheAge(dateNaissance: string | null | undefined): string {
  if (!dateNaissance) return "Inconnu";
  const dob = new Date(dateNaissance);
  const now = new Date();
  const mois = (now.getFullYear() - dob.getFullYear()) * 12 + (now.getMonth() - dob.getMonth());
  if (mois < 1) return "Nouveau-né (< 1 mois)";
  if (mois < 24) return "Nourrisson (1-23 mois)";
  const ans = Math.floor(mois / 12);
  if (ans < 6) return "Petite enfance (2-5 ans)";
  if (ans < 12) return "Enfant (6-11 ans)";
  return "Adolescent (12+ ans)";
}

export const STRUCTURES_REFERENCE = [
  { value: "poste_sante", label: "Poste de santé" },
  { value: "centre_sante", label: "Centre de santé" },
  { value: "hopital", label: "Hôpital" },
  { value: "sau", label: "SAU" },
  { value: "lui_meme", label: "Venu de lui-même" },
] as const;

export const DEVENIRS = [
  { value: "rdv_suivi", label: "Rendez-vous de suivi" },
  { value: "etat_stable", label: "État stable" },
  { value: "hospitalise", label: "Hospitalisé" },
  { value: "gueri", label: "Guéri" },
  { value: "ameliore", label: "Amélioré" },
  { value: "stable", label: "Stable" },
  { value: "refere", label: "Référé" },
  { value: "transfere", label: "Transféré" },
  { value: "decede", label: "Décédé" },
  { value: "perdu_de_vue", label: "Perdu de vue" },
] as const;

export const GROUPES_SANGUINS = ["A+","A-","B+","B-","AB+","AB-","O+","O-","inconnu"] as const;
export const ASA_VALUES = ["I","II","III","IV","V","VI"] as const;
export const ETAT_GENERAL_TAGS = [
  "bon","moyen","médiocre","carence","amaigrissement","obésité",
  "collapsus","coma","fumeur","éthylique","femme enceinte","toxicomanie",
] as const;
export const PLAN_ANESTH_TYPES: { value: string; label: string }[] = [
  { value: "generale", label: "Générale" },
  { value: "loco_regionale", label: "Loco-régionale" },
  { value: "rachianesthesie", label: "Rachianesthésie" },
  { value: "peridurale", label: "Péridurale" },
  { value: "sedation", label: "Sédation" },
  { value: "mixte", label: "Mixte" },
];
export const LAB_FIELDS: { key: string; label: string }[] = [
  { key: "lab_tp", label: "TP" },
  { key: "lab_tck", label: "TCK" },
  { key: "lab_fibrinogene", label: "Fibrinogène" },
  { key: "lab_plaquettes", label: "Plaquettes" },
  { key: "lab_test_emmel", label: "Test d'Emmel" },
  { key: "lab_k", label: "K⁺" },
  { key: "lab_uree", label: "Urée" },
  { key: "lab_glycemie", label: "Glycémie" },
  { key: "lab_hematocrite", label: "Hématocrite" },
  { key: "lab_protides", label: "Protides" },
  { key: "lab_creatinine", label: "Créatinine" },
  { key: "lab_na", label: "Na⁺" },
  { key: "lab_sucre", label: "Sucre" },
  { key: "lab_gr", label: "GR" },
  { key: "lab_gb", label: "GB" },
  { key: "lab_hb", label: "Hb" },
  { key: "lab_vgm", label: "VGM" },
  { key: "lab_urine", label: "Urine" },
  { key: "lab_albumine", label: "Albumine" },
  { key: "lab_cl", label: "Cl⁻" },
  { key: "lab_scanner", label: "Scanner" },
  { key: "lab_rx_poumons", label: "Rx poumons" },
];

export const ROLES = [
  { value: "administrateur", label: "Administrateur" },
  { value: "chirurgien", label: "Chirurgien" },
  { value: "infirmier", label: "Infirmier" },
  { value: "secretaire", label: "Secrétaire" },
] as const;
