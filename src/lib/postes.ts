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
