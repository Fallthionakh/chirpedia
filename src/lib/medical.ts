export type TrancheAgeValue = "0_28j" | "29j_35m" | "3_6a" | "7_11a" | "12_15a" | "0j_15a";

export const TRANCHES_AGE: { value: TrancheAgeValue; label: string; type: string }[] = [
  { value: "0_28j", label: "0 à 28 jours", type: "NNE (Nouveau-né)" },
  { value: "29j_35m", label: "29 jours à 35 mois", type: "Nourrisson" },
  { value: "3_6a", label: "3 à 6 ans", type: "Petit enfant" },
  { value: "7_11a", label: "7 à 11 ans", type: "Grande enfance" },
  { value: "12_15a", label: "12 à 15 ans", type: "Adolescence" },
  { value: "0j_15a", label: "0 jours à 15 ans", type: "Pédiatrie (tous âges)" },
];

export function trancheLabel(t: string | null | undefined): string | null {
  if (!t) return null;
  return TRANCHES_AGE.find((x) => x.value === t)?.label ?? null;
}

export function typeFromTranche(t: string | null | undefined): string | null {
  if (!t) return null;
  return TRANCHES_AGE.find((x) => x.value === t)?.type ?? null;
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
  { value: "lui_meme", label: "Venu de lui-même" },
] as const;

export const DEVENIRS = [
  { value: "gueri", label: "Guéri" },
  { value: "ameliore", label: "Amélioré" },
  { value: "stable", label: "Stable" },
  { value: "refere", label: "Référé" },
  { value: "transfere", label: "Transféré" },
  { value: "decede", label: "Décédé" },
  { value: "perdu_de_vue", label: "Perdu de vue" },
] as const;

export const ROLES = [
  { value: "administrateur", label: "Administrateur" },
  { value: "chirurgien", label: "Chirurgien" },
  { value: "infirmier", label: "Infirmier" },
  { value: "secretaire", label: "Secrétaire" },
] as const;
