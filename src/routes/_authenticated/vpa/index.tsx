import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ageDisplay, formatDate } from "@/lib/medical";
import { HeartPulse, Search, Eye } from "lucide-react";
import { StatutBadge, STATUT_LABELS } from "./_components";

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
  anesthesiste_nom: string | null;
  created_at: string;
  date_realisation_vpa: string | null;
  patient: { id: string; prenom: string; nom: string; numero_dossier: string; sexe: string | null; date_naissance: string | null } | null;
};

function VpaList() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<VpaRow[]>([]);
  const [q, setQ] = useState("");
  const [statut, setStatut] = useState<string>("tous");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase.from("vpa_requests") as any).select(
        "id,statut,rdv_date,rdv_heure,intervention_prevue,niveau_urgence,decision,anesthesiste_nom,created_at,date_realisation_vpa,patient:patients(id,prenom,nom,numero_dossier,sexe,date_naissance)"
      ).order("created_at", { ascending: false });
      setRows((data ?? []) as VpaRow[]);
      setLoading(false);
    })();
  }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { tous: rows.length };
    rows.forEach((r) => { c[r.statut] = (c[r.statut] ?? 0) + 1; });
    return c;
  }, [rows]);

  const filtered = rows.filter((r) => {
    if (statut !== "tous" && r.statut !== statut) return false;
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

  const openRdv = (id: string) => navigate({ to: "/vpa/$id", params: { id }, search: { tab: "rdv" } });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary"><HeartPulse className="h-5 w-5" /></div>
        <div>
          <h1 className="text-xl font-semibold">Visites pré-anesthésiques</h1>
          <p className="text-sm text-muted-foreground">Demandes de VPA et leur statut. Cliquez un patient pour ouvrir son rendez-vous.</p>
        </div>
      </div>

      {/* Compteurs par statut */}
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setStatut("tous")} className={`rounded-full border px-3 py-1 text-xs ${statut === "tous" ? "bg-primary text-primary-foreground border-primary" : "bg-card"}`}>
          Tous <span className="ml-1 opacity-75">({counts.tous ?? 0})</span>
        </button>
        {Object.entries(STATUT_LABELS).map(([k, v]) => (
          <button key={k} onClick={() => setStatut(k)} className={`rounded-full border px-3 py-1 text-xs ${statut === k ? "bg-primary text-primary-foreground border-primary" : "bg-card"}`}>
            {v.label} <span className="ml-1 opacity-75">({counts[k] ?? 0})</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-md border bg-card p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher patient, n° dossier, intervention…" className="w-72 rounded-md border bg-background pl-8 pr-3 py-2 text-sm" />
        </div>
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
              <th className="px-3 py-2 text-left">Anesthésiste</th>
              <th className="px-3 py-2 text-left">Décision</th>
              <th className="px-3 py-2 text-left">Statut</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={10} className="px-3 py-6 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={10} className="px-3 py-6 text-center text-muted-foreground">Aucune demande VPA.</td></tr>}
            {filtered.map((r) => (
              <tr key={r.id} onClick={() => openRdv(r.id)} className="cursor-pointer border-t hover:bg-muted/30">
                <td className="px-3 py-2 font-mono text-xs">{r.patient?.numero_dossier}</td>
                <td className="px-3 py-2 font-medium text-primary hover:underline">{r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—"}</td>
                <td className="px-3 py-2">{r.patient ? ageDisplay({ date_naissance: r.patient.date_naissance }) : "—"}</td>
                <td className="px-3 py-2">{r.intervention_prevue ?? "—"}</td>
                <td className="px-3 py-2">{formatDate(r.created_at)}</td>
                <td className="px-3 py-2">{r.rdv_date ? `${formatDate(r.rdv_date)}${r.rdv_heure ? " " + r.rdv_heure.slice(0,5) : ""}` : "—"}</td>
                <td className="px-3 py-2">{r.anesthesiste_nom ?? "—"}</td>
                <td className="px-3 py-2">{r.decision ?? "—"}</td>
                <td className="px-3 py-2"><StatutBadge statut={r.statut} /></td>
                <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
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
