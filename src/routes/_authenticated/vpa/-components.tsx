// Mapping d'affichage simplifié : 5 statuts visibles.
// Les états internes "rdv_non_fixe", "rdv_fixe", "vpa_en_cours" sont repliés en "En attente".
const DISPLAY: Record<string, { label: string; cls: string }> = {
  en_attente: { label: "En attente", cls: "bg-amber-100 text-amber-700" },
  validee: { label: "Apte", cls: "bg-emerald-100 text-emerald-700" },
  non_validee: { label: "Inapte", cls: "bg-rose-100 text-rose-700" },
  reportee: { label: "Reporté", cls: "bg-yellow-100 text-yellow-700" },
  annulee: { label: "Annulé", cls: "bg-zinc-200 text-zinc-700" },
};

function toDisplay(statut: string): keyof typeof DISPLAY {
  if (statut === "validee" || statut === "non_validee" || statut === "reportee" || statut === "annulee") return statut;
  return "en_attente";
}

// Compat : conservé pour d'éventuels imports externes.
export const STATUT_LABELS = DISPLAY;

export function StatutBadge({ statut }: { statut: string }) {
  const s = DISPLAY[toDisplay(statut)];
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>;
}
