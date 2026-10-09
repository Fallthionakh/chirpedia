// Mapping d'affichage : statuts visibles.
// - "Demande" : demande créée (via Prescrire examens) sans RDV fixé.
// - "En attente" : RDV fixé mais décision non prise.
// - "hospitalise" : hospitalisation réalisée suite à une décision "hospitaliser".
const DISPLAY: Record<string, { label: string; cls: string }> = {
  demande: { label: "Demande", cls: "bg-sky-100 text-sky-700" },
  en_attente: { label: "En attente", cls: "bg-amber-100 text-amber-700" },
  realisee: { label: "Réalisée", cls: "bg-blue-100 text-blue-700" },
  validee: { label: "Apte", cls: "bg-emerald-100 text-emerald-700" },
  non_validee: { label: "Inapte", cls: "bg-rose-100 text-rose-700" },
  reportee: { label: "Reporté", cls: "bg-yellow-100 text-yellow-700" },
  hospitaliser: { label: "À hospitaliser", cls: "bg-indigo-100 text-indigo-700" },
  hospitalise: { label: "Hospitalisé", cls: "bg-emerald-600 text-white" },
  annulee: { label: "Annulé", cls: "bg-zinc-200 text-zinc-700" },
};

function toDisplay(statut: string, hasRdv = true): keyof typeof DISPLAY {
  if (statut === "validee" || statut === "non_validee" || statut === "reportee" || statut === "annulee" || statut === "hospitaliser" || statut === "hospitalise") return statut;
  if (statut === "vpa_en_cours") return "realisee";
  if (statut === "rdv_non_fixe" || !hasRdv) return "demande";
  return "en_attente";
}

// Compat : conservé pour d'éventuels imports externes.
export const STATUT_LABELS = DISPLAY;

export function StatutBadge({ statut, hasRdv }: { statut: string; hasRdv?: boolean }) {
  const s = DISPLAY[toDisplay(statut, hasRdv)];
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>;
}
