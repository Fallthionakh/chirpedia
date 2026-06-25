import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ageDisplay, formatDate } from "@/lib/medical";
import { HeartPulse, Search, Eye } from "lucide-react";

export const Route = createFileRoute("/_authenticated/vpa/")({
  head: () => ({ meta: [{ title: "VPA — CHIRPED" }] }),
  component: VpaList,
});

type VpaRow = {
  id: string;
  statut: string;
  rdv_date: string | null;
  rdv_heure: string | null;
  intervention_prevue: string | null;
  niveau_urgence: string | null;
  decision: string | null;
  created_at: string;
  date_realisation_vpa: string | null;
  patient: { id: string; prenom: string; nom: string; numero_dossier: string; sexe: string | null; date_naissance: string | null } | null;
};

const STATUT_LABELS: Record<string, { label: string; cls: string }> = {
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

function VpaList() {
  const [rows, setRows] = useState<VpaRow[]>([]);
  const [q, setQ] = useState("");
  const [statut, setStatut] = useState<string>("tous");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let req: any = (supabase.from("vpa_requests") as any).select(
        "id,statut,rdv_date,rdv_heure,intervention_prevue,niveau_urgence,decision,created_at,date_realisation_vpa,patient:patients(id,prenom,nom,numero_dossier,sexe,date_naissance)"
      ).order("created_at", { ascending: false });
      if (statut !== "tous") req = req.eq("statut", statut);
      const { data } = await req;
      setRows((data ?? []) as VpaRow[]);
      setLoading(false);
    })();
  }, [statut]);

  const filtered = rows.filter((r) => {
    if (!q.trim()) return true;
    const s = q.toLowerCase();
    const p = r.patient;
    return (
      p?.prenom.toLowerCase().includes(s) ||
      p?.nom.toLowerCase().includes(s) ||
      p?.numero_dossier.toLowerCase().includes(s) ||
      (r.intervention_prevue ?? "").toLowerCase().includes(s)
    );
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary"><HeartPulse className="h-5 w-5" /></div>
        <div>
          <h1 className="text-xl font-semibold">Visites pré-anesthésiques</h1>
          <p className="text-sm text-muted-foreground">Liste de toutes les demandes VPA — fixez les rendez-vous, vérifiez les examens, statuez.</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-md border bg-card p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher patient, n° dossier, intervention…" className="w-72 rounded-md border bg-background pl-8 pr-3 py-2 text-sm" />
        </div>
        <select value={statut} onChange={(e) => setStatut(e.target.value)} className="rounded-md border bg-background px-2 py-2 text-sm">
          <option value="tous">Tous statuts</option>
          {Object.entries(STATUT_LABELS).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-md border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left">N° dossier</th>
              <th className="px-3 py-2 text-left">Patient</th>
              <th className="px-3 py-2 text-left">Âge</th>
              <th className="px-3 py-2 text-left">Intervention prévue</th>
              <th className="px-3 py-2 text-left">Date demande</th>
              <th className="px-3 py-2 text-left">Date RDV</th>
              <th className="px-3 py-2 text-left">Statut</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">Aucune demande VPA.</td></tr>}
            {filtered.map((r) => (
              <tr key={r.id} className="border-t hover:bg-muted/30">
                <td className="px-3 py-2 font-mono text-xs">{r.patient?.numero_dossier}</td>
                <td className="px-3 py-2">{r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—"}</td>
                <td className="px-3 py-2">{r.patient ? ageDisplay({ date_naissance: r.patient.date_naissance }) : "—"}</td>
                <td className="px-3 py-2">{r.intervention_prevue ?? "—"}</td>
                <td className="px-3 py-2">{formatDate(r.created_at)}</td>
                <td className="px-3 py-2">{r.rdv_date ? `${formatDate(r.rdv_date)}${r.rdv_heure ? " " + r.rdv_heure.slice(0,5) : ""}` : "—"}</td>
                <td className="px-3 py-2"><StatutBadge statut={r.statut} /></td>
                <td className="px-3 py-2 text-right">
                  <Link to="/vpa/$id" params={{ id: r.id }} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent">
                    <Eye className="h-3.5 w-3.5" /> Ouvrir
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
