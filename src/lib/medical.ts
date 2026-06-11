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
