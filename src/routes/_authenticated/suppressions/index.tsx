import { SmartSearch, matchesQuery } from "@/components/SmartSearch";
import { ListPagination } from "@/components/ListPagination";
import { useListPagination } from "@/hooks/use-list-pagination";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/medical";
import { Trash2, RotateCcw, AlertTriangle, Loader2, Stethoscope, BedDouble, Scissors, CalendarClock, HeartPulse } from "lucide-react";
import { toast } from "sonner";
import { useAuth, useRoles } from "@/hooks/use-auth";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/suppressions/")({
  head: () => ({ meta: [{ title: "Corbeille — CHIRPEDIA" }, { name: "description", content: "Éléments supprimés et restauration des dossiers CHIRPEDIA." }, { property: "og:title", content: "Corbeille — CHIRPEDIA" }, { property: "og:description", content: "Consultez les suppressions et restaurez les éléments autorisés." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: SuppressionsPage,
});

type TabId = "consultations" | "hospitalisations" | "interventions" | "programmation_interventions" | "vpa_requests";
const TABS: { id: TabId; label: string; icon: typeof Stethoscope; patientLink: (patientId?: string | null) => string | null }[] = [
  { id: "consultations", label: "Consultations", icon: Stethoscope, patientLink: (p) => (p ? `/patients/${p}` : null) },
  { id: "hospitalisations", label: "Hospitalisations", icon: BedDouble, patientLink: (p) => (p ? `/patients/${p}` : null) },
  { id: "interventions", label: "Interventions réalisées", icon: Scissors, patientLink: (p) => (p ? `/patients/${p}` : null) },
  { id: "programmation_interventions", label: "Programme opératoire", icon: CalendarClock, patientLink: (p) => (p ? `/patients/${p}` : null) },
  { id: "vpa_requests", label: "Visites pré-anesthésiques", icon: HeartPulse, patientLink: (p) => (p ? `/patients/${p}` : null) },
];

type Row = {
  id: string;
  deleted_at: string;
  deletion_reason: string | null;
  deleted_by: string | null;
  label: string;
  sublabel?: string | null;
  patient_id?: string | null;
  patient_label?: string | null;
};

function selectFor(tab: TabId) {
  switch (tab) {
    case "consultations":
      return "id,deleted_at,deletion_reason,deleted_by,date_consultation,motif,diagnostic_principal,patient:patients(id,prenom,nom,numero_dossier)";
    case "hospitalisations":
      return "id,deleted_at,deletion_reason,deleted_by,date_entree,service,lit,diagnostic_entree,patient:patients(id,prenom,nom,numero_dossier)";
    case "interventions":
      return "id,deleted_at,deletion_reason,deleted_by,date_operatoire,type_intervention,chirurgien,patient:patients(id,prenom,nom,numero_dossier)";
    case "programmation_interventions":
      return "id,deleted_at,deletion_reason,deleted_by,date_prevue,heure_prevue,type_intervention,chirurgien,patient:patients(id,prenom,nom,numero_dossier)";
    case "vpa_requests":
      return "id,deleted_at,deletion_reason,deleted_by,statut,rdv_date,intervention_prevue,patient:patients(id,prenom,nom,numero_dossier)";
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapRow(tab: TabId, r: any): Row {
  const p = r.patient;
  const patient_label = p ? `${p.prenom ?? ""} ${p.nom ?? ""}`.trim() + (p.numero_dossier ? ` · ${p.numero_dossier}` : "") : null;
  const base = {
    id: r.id as string,
    deleted_at: r.deleted_at as string,
    deletion_reason: (r.deletion_reason as string) ?? null,
    deleted_by: (r.deleted_by as string) ?? null,
    patient_id: p?.id ?? null,
    patient_label,
  };
  switch (tab) {
    case "consultations":
      return { ...base, label: `Consultation du ${formatDate(r.date_consultation)}`, sublabel: r.motif || r.diagnostic_principal || null };
    case "hospitalisations":
      return { ...base, label: `Hospitalisation du ${formatDate(r.date_entree)}`, sublabel: [r.service, r.lit && `lit ${r.lit}`, r.diagnostic_entree].filter(Boolean).join(" · ") };
    case "interventions":
      return { ...base, label: `Intervention du ${formatDate(r.date_operatoire)}`, sublabel: [r.type_intervention, r.chirurgien && `Dr. ${r.chirurgien}`].filter(Boolean).join(" · ") };
    case "programmation_interventions":
      return { ...base, label: `Programmation du ${formatDate(r.date_prevue)}${r.heure_prevue ? " · " + r.heure_prevue : ""}`, sublabel: [r.type_intervention, r.chirurgien && `Dr. ${r.chirurgien}`].filter(Boolean).join(" · ") };
    case "vpa_requests":
      return { ...base, label: `VPA ${r.rdv_date ? "du " + formatDate(r.rdv_date) : "(sans RDV)"}`, sublabel: r.intervention_prevue || r.statut || null };
  }
}

function SuppressionsPage() {
  const { user } = useAuth();
  const { roles } = useRoles(user?.id);
  const isAdmin = roles.includes("administrateur");

  const [tab, setTab] = useState<TabId>("consultations");
  const [allRows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState("");
  const rows = allRows.filter((r) => matchesQuery([r.label, r.sublabel, r.patient_label, r.deletion_reason, new Date(r.deleted_at).toLocaleString("fr-FR")], q));
  const pagination = useListPagination(rows, JSON.stringify([q, tab]));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ open: boolean; kind: "restore" | "hard"; row: Row | null }>({ open: false, kind: "restore", row: null });

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await fetchAllRows((from, to) => supabase
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .from(tab as any)
      .select(selectFor(tab))
      .not("deleted_at", "is", null)
      .order("deleted_at", { ascending: false }).order("id").range(from, to));
    if (error) { toast.error(error.message); setLoading(false); return; }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    setRows((data ?? []).map((r: any) => mapRow(tab, r)));
    setLoading(false);
  }, [tab]);

  useEffect(() => { load(); }, [load]);

  const restore = async (row: Row) => {
    setBusy(row.id);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from(tab as any) as any)
        .update({ deleted_at: null, deletion_reason: null, deleted_by: null })
        .eq("id", row.id);
      if (error) throw error;
      await supabase.rpc("log_audit", { _action: "restore", _module: tab, _row_id: row.id, _details: { restored_at: new Date().toISOString() } });
      toast.success("Élément rétabli");
      setRows((s) => s.filter((r) => r.id !== row.id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(null);
    }
  };

  const hardDelete = async (row: Row) => {
    setBusy(row.id);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.from(tab as any) as any).delete().eq("id", row.id);
      if (error) throw error;
      await supabase.rpc("log_audit", { _action: "hard_delete", _module: tab, _row_id: row.id, _details: { reason: row.deletion_reason } });
      toast.success("Suppression définitive effectuée");
      setRows((s) => s.filter((r) => r.id !== row.id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4 p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Corbeille — Éléments supprimés</h1>
          <p className="text-sm text-muted-foreground">Rétablir un élément le remet dans sa liste d'origine. La suppression définitive est irréversible.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-t-md border-b-2 px-3 py-2 text-sm font-medium transition ${
                active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
      </div>

      <SmartSearch value={q} onSubmit={setQ} placeholder="Rechercher : patient, n° dossier, élément, motif de suppression, date…" resultsCount={q.trim() ? rows.length : undefined} totalCount={allRows.length} />
      <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Élément</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Motif de suppression</th>
              <th className="px-4 py-3">Supprimé le</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-muted-foreground"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">Aucun élément supprimé</td></tr>
            ) : pagination.rows.map((r) => (
              <tr key={r.id} className="opacity-90 hover:bg-accent/30">
                <td className="px-4 py-3">
                  <div className="font-medium">{r.label}</div>
                  {r.sublabel && <div className="text-xs text-muted-foreground">{r.sublabel}</div>}
                </td>
                <td className="px-4 py-3">
                  {r.patient_id ? (
                    <Link to="/patients/$id" params={{ id: r.patient_id }} className="text-primary hover:underline">{r.patient_label ?? "—"}</Link>
                  ) : (r.patient_label ?? "—")}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{r.deletion_reason || "—"}</td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(r.deleted_at).toLocaleString("fr-FR")}</td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      onClick={() => setConfirm({ open: true, kind: "restore", row: r })}
                      disabled={busy === r.id}
                      className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-accent disabled:opacity-50"
                      title="Rétablir"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Rétablir
                    </button>
                    {isAdmin && (
                      <button
                        onClick={() => setConfirm({ open: true, kind: "hard", row: r })}
                        disabled={busy === r.id}
                        className="inline-flex items-center gap-1.5 rounded-md border border-destructive/40 bg-destructive/5 px-2.5 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50"
                        title="Supprimer définitivement"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Suppr. définitive
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && <ListPagination {...pagination} />}
      </div>

      <AlertDialog open={confirm.open} onOpenChange={(o) => !o && setConfirm({ open: false, kind: "restore", row: null })}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              {confirm.kind === "restore" ? <><RotateCcw className="h-5 w-5 text-primary" /> Rétablir l'élément</> : <><AlertTriangle className="h-5 w-5 text-destructive" /> Suppression définitive</>}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm.kind === "restore"
                ? "L'élément retournera dans sa liste d'origine et redeviendra modifiable."
                : "Cette action est irréversible. L'élément sera effacé de la base de données."}
              {confirm.row && <div className="mt-2 rounded bg-secondary/50 px-3 py-2 text-xs"><b>{confirm.row.label}</b>{confirm.row.patient_label ? ` — ${confirm.row.patient_label}` : ""}</div>}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                const row = confirm.row;
                setConfirm({ open: false, kind: confirm.kind, row: null });
                if (!row) return;
                if (confirm.kind === "restore") await restore(row);
                else await hardDelete(row);
              }}
              className={confirm.kind === "hard" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : ""}
            >
              {confirm.kind === "restore" ? "Rétablir" : "Supprimer définitivement"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
