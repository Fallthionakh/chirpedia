export const STATUT_LABELS: Record<string, { label: string; cls: string }> = {
  nouvelle: { label: "Nouvelle", cls: "bg-slate-100 text-slate-700" },
  rdv_non_fixe: { label: "RDV non fixé", cls: "bg-amber-100 text-amber-700" },
  rdv_fixe: { label: "RDV fixé", cls: "bg-blue-100 text-blue-700" },
  exams_attente: { label: "Exams en attente", cls: "bg-orange-100 text-orange-700" },
  exams_disponibles: { label: "Exams dispo.", cls: "bg-indigo-100 text-indigo-700" },
  vpa_en_cours: { label: "VPA en cours", cls: "bg-purple-100 text-purple-700" },
  validee: { label: "VPA validée", cls: "bg-emerald-100 text-emerald-700" },
  non_validee: { label: "VPA non validée", cls: "bg-rose-100 text-rose-700" },
  reportee: { label: "VPA reportée", cls: "bg-yellow-100 text-yellow-700" },
  annulee: { label: "Annulée", cls: "bg-zinc-200 text-zinc-700" },
};

export function StatutBadge({ statut }: { statut: string }) {
  const s = STATUT_LABELS[statut] ?? { label: statut, cls: "bg-slate-100 text-slate-700" };
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>;
}
