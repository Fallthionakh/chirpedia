export const POSTES = [
  "chef_de_service",
  "surveillant_de_service",
  "major_de_service",
  "chef_de_division",
  "chef_d_unite",
  "chef_d_equipe",
  "agent_de_service",
] as const;
export type Poste = (typeof POSTES)[number];

export const POSTE_LABELS: Record<Poste, string> = {
  chef_de_service: "Chef de service",
  surveillant_de_service: "Surveillant de service",
  major_de_service: "Major de service",
  chef_de_division: "Chef de division",
  chef_d_unite: "Chef d'unité",
  chef_d_equipe: "Chef d'équipe",
  agent_de_service: "Agent de service",
};

export function validPoste(v: string | null | undefined): Poste | null {
  if (!v) return null;
  if ((POSTES as readonly string[]).includes(v)) return v as Poste;
  throw new Error("Poste invalide");
}

export function posteLabel(v: string | null | undefined): string {
  return v && (POSTES as readonly string[]).includes(v) ? POSTE_LABELS[v as Poste] : "—";
}

/** Peut traiter les demandes de mot de passe oublié : administrateur, ou chirurgien chef de service. */
export function canManagePasswordResets(roles: readonly string[], poste: string | null | undefined): boolean {
  return roles.includes("administrateur") || (roles.includes("chirurgien") && poste === "chef_de_service");
}

/** Poste configurable (table `postes`) : rôles, permissions et responsabilités RH conférés. */
export type PosteRow = {
  id: string; code: string; libelle: string; description: string | null;
  roles: string[]; permissions: unknown;
  gere_fiches_rh: boolean; gere_calendrier: boolean; gere_mots_de_passe: boolean;
  actif: boolean; ordre: number;
};
type PosteGrant = Pick<PosteRow, "roles" | "actif">;
type PosteFlagsSrc = Pick<PosteRow, "actif" | "gere_fiches_rh" | "gere_calendrier" | "gere_mots_de_passe">;

/** Rôles effectifs = rôles attribués directement ∪ rôles de tous les postes actifs (cumul). */
export function effectiveRoles(direct: readonly string[], postes: readonly PosteGrant[]): string[] {
  const out = new Set(direct);
  for (const p of postes) if (p.actif) for (const r of p.roles) out.add(r);
  return [...out];
}

/** Responsabilités RH cumulées des postes actifs. */
export function posteFlags(postes: readonly PosteFlagsSrc[]) {
  const a = postes.filter((p) => p.actif);
  return {
    fiches: a.some((p) => p.gere_fiches_rh),
    calendrier: a.some((p) => p.gere_calendrier),
    motsDePasse: a.some((p) => p.gere_mots_de_passe),
  };
}

/** Code stable dérivé d'un libellé de poste. */
export function posteCode(libelle: string): string {
  return libelle.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 80);
}
