/** Règles partagées de reconnaissance des décès (consultations et hospitalisations). */
export const DECES_CONSULTATION_STATUTS = ["arrive_decede", "deces_consultation"] as const;
export type DecesConsultationStatut = (typeof DECES_CONSULTATION_STATUTS)[number];

export const DECES_CONSULTATION_LABELS: Record<DecesConsultationStatut, string> = {
  arrive_decede: "Arrivé décédé",
  deces_consultation: "Décès en cours de consultation",
};

export function isDecesConsultation(statut: string | null | undefined): statut is DecesConsultationStatut {
  return statut === "arrive_decede" || statut === "deces_consultation";
}

/** Le motif de sortie est enregistré « Décès » ou « Décès — circonstances ». */
export function isDecesHospitalisation(dischargeReason: string | null | undefined): boolean {
  const base = (dischargeReason ?? "").split("—")[0] ?? "";
  return base.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase() === "deces";
}
