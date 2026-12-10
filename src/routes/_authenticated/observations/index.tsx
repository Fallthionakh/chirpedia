import { sortByPatientName } from "@/lib/patient-sort";
import { isDecesHospitalisation } from "@/lib/deces";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/medical";
import { Eye, BedDouble, Download, Plus } from "lucide-react";
import { downloadCsv } from "@/lib/csv-export";
import { useIsSecretaire } from "@/hooks/use-role";
import { SmartSearch } from "@/components/SmartSearch";
import { BEST_MATCH_ROW_CLASS, bestScoreIndex, searchAndScore, type FieldSpec } from "@/lib/smart-search";
import { ListPagination } from "@/components/ListPagination";
import { useListPagination } from "@/hooks/use-list-pagination";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { StayDurationBadge } from "@/components/StayDurationBadge";
import { stayExitDate, formatStayDuration } from "@/lib/stay-duration";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/observations/")({
  head: () => ({ meta: [{ title: "Mises en observation — CHIRPEDIA" }, { name: "description", content: "Liste et suivi des patients en observation dans CHIRPEDIA." }, { property: "og:title", content: "Mises en observation — CHIRPEDIA" }, { property: "og:description", content: "Retrouvez les mises en observation et admissions." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: List,
});

type Row = {
  id: string;
  numero_dossier_hospitalisation: string | null;
  date_entree: string;
  date_sortie: string | null;
  discharge_date: string | null;
  discharge_time: string | null;
  service: string | null;
  lit: string | null;
  motif: string | null;
  diagnostic_entree: string | null;
  hospitalization_status: string | null;
  discharge_reason: string | null;
  pending_admission: boolean;
  patient: {
    id: string;
    prenom: string;
    nom: string;
    numero_dossier: string;
    telephone_parent: string | null;
  } | null;
};

function statusBadge(r: Row) {
  if (r.pending_admission) return { label: "À admettre", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300" };
  if (r.hospitalization_status === "cloturee") {
    if (isDecesHospitalisation(r.discharge_reason)) return { label: "Décédé", cls: "bg-destructive/15 text-destructive" };
    return { label: "Sorti", cls: "bg-muted text-muted-foreground" };
  }
  return { label: "En observation", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300" };
}

function List() {
  const isSecretaire = useIsSecretaire();
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [statut, setStatut] = useState<"tous" | "attente" | "en_cours" | "cloturee">("tous");

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(async () => {
      const { data, error } = await fetchAllRows((from, to) => supabase
        .from("hospitalisations")
        .select("id,numero_dossier_hospitalisation,date_entree,date_sortie,discharge_date,discharge_time,service,lit,motif,diagnostic_entree,hospitalization_status,discharge_reason,pending_admission,patient:patients!inner(id,prenom,nom,numero_dossier,telephone_parent)")
        .eq("type_sejour", "observation")
        .is("deleted_at", null)
        .order("date_entree", { ascending: false })
        .order("created_at", { ascending: false }).order("id").range(from, to));
      if (error) { toast.error("Impossible de charger toutes les observations"); setLoading(false); return; }
      setItems(((data ?? []) as unknown) as Row[]);
      setLoading(false);
    }, 150);
    return () => clearTimeout(t);
  }, []);

  const obsFields: FieldSpec<Row>[] = useMemo(() => [
    { get: (r) => r.patient?.nom, mode: "text", weight: 3 },
    { get: (r) => r.patient?.prenom, mode: "text", weight: 3 },
    { get: (r) => r.patient?.numero_dossier, mode: "identifier", weight: 3 },
    { get: (r) => r.numero_dossier_hospitalisation, mode: "identifier", weight: 2 },
    { get: (r) => r.patient?.telephone_parent, mode: "identifier", weight: 2 },
    { get: (r) => r.service, mode: "text" },
    { get: (r) => r.lit, mode: "identifier" },
    { get: (r) => r.diagnostic_entree, mode: "text", weight: 2 },
    { get: (r) => r.motif, mode: "text" },
    { get: (r) => r.pending_admission ? "à admettre attente" : r.hospitalization_status === "cloturee" ? (isDecesHospitalisation(r.discharge_reason) ? "décédé décès sorti" : "sorti clôturée") : "en observation actif", mode: "text" },
    { get: (r) => r.discharge_reason, mode: "text" },
    { get: (r) => r.date_entree ? `${r.date_entree} ${formatDate(r.date_entree)}` : "", mode: "text" },
    { get: (r) => r.date_sortie ? `${r.date_sortie} ${formatDate(r.date_sortie)}` : "", mode: "text" },
  ], []);


  const filtered = useMemo(() => {
    const base = items.filter((r) => {
      if (statut === "attente" && !r.pending_admission) return false;
      if (statut === "en_cours" && (r.pending_admission || r.hospitalization_status === "cloturee")) return false;
      if (statut === "cloturee" && r.hospitalization_status !== "cloturee") return false;
      return true;
    });
    if (!q.trim()) return base;
    return searchAndScore(base, q, obsFields).map((s) => s.row);
  }, [items, q, statut, obsFields]);

  // Ligne la plus pertinente de la recherche (score strictement le plus élevé).
  const bestMatchId = useMemo(() => {
    if (!q.trim()) return null;
    const base = items.filter((r) => {
      if (statut === "attente" && !r.pending_admission) return false;
      if (statut === "en_cours" && (r.pending_admission || r.hospitalization_status === "cloturee")) return false;
      if (statut === "cloturee" && r.hospitalization_status !== "cloturee") return false;
      return true;
    });
    const scored = searchAndScore(base, q, obsFields);
    const idx = bestScoreIndex(scored);
    return idx >= 0 ? scored[idx].row.id : null;
  }, [items, q, statut, obsFields]);

  const pending = useMemo(() => sortByPatientName(filtered.filter((r) => r.pending_admission), (r) => r.patient), [filtered]);
  const nonPending = useMemo(() => filtered.filter((r) => !r.pending_admission), [filtered]);
  const orderedRows = useMemo(() => sortByPatientName(nonPending, (r) => r.patient, (r) => r.date_entree), [nonPending]);
  const pagination = useListPagination(orderedRows, JSON.stringify([q, statut]));
  const pendingPagination = useListPagination(pending, JSON.stringify([q, statut]));

  const counts = useMemo(() => ({
    attente: items.filter((r) => r.pending_admission).length,
    enCours: items.filter((r) => !r.pending_admission && r.hospitalization_status !== "cloturee").length,
    cloturee: items.filter((r) => r.hospitalization_status === "cloturee").length,
  }), [items]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Mises en observation</h1>
          <p className="text-sm text-muted-foreground">Patients placés en observation depuis les consultations.</p>
        </div>
        <div className="flex items-center gap-2">
          {!isSecretaire && (
            <Link
              to="/hospitalisations/nouveau"
              search={{ sejour: "observation" }}
              className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" /> Nouvelle mise en observation
            </Link>
          )}
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => downloadCsv("mises-en-observation", filtered, [
              { header: "Date d'entrée", value: (r) => r.date_entree },
              { header: "Date de sortie", value: (r) => stayExitDate(r) },
              { header: "Durée du séjour", value: (r) => formatStayDuration(r) },
              { header: "Patient", value: (r) => r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "" },
              { header: "N° dossier", value: (r) => r.patient?.numero_dossier },
              { header: "Téléphone", value: (r) => r.patient?.telephone_parent },
              { header: "Service", value: (r) => r.service },
              { header: "Lit", value: (r) => r.lit },
              { header: "Motif", value: (r) => r.motif },
              { header: "Diagnostic d'entrée", value: (r) => r.diagnostic_entree },
              { header: "Statut", value: (r) => statusBadge(r).label },
            ])}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> CSV
          </button>
        </div>

      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button onClick={() => setStatut("attente")} className={`flex items-center justify-between rounded-xl border bg-card p-4 text-left shadow-sm transition hover:shadow-md ${statut === "attente" ? "border-amber-400" : "hover:border-amber-400/40"}`}>
          <div>
            <div className="text-xs uppercase tracking-wide text-muted-foreground">À admettre</div>
            <div className="mt-1 text-3xl font-bold text-amber-600 dark:text-amber-400">{counts.attente}</div>
          </div>
          <BedDouble className="h-8 w-8 text-amber-500/70" strokeWidth={2.5} />
        </button>
        <button onClick={() => setStatut("en_cours")} className={`flex items-center justify-between rounded-xl border bg-card p-4 text-left shadow-sm transition hover:shadow-md ${statut === "en_cours" ? "border-sky-400" : "hover:border-sky-400/40"}`}>
          <div>
            <div className="text-xs uppercase tracking-wide text-muted-foreground">En observation</div>
            <div className="mt-1 text-3xl font-bold text-sky-600 dark:text-sky-400">{counts.enCours}</div>
          </div>
          <Eye className="h-8 w-8 text-sky-500/70" strokeWidth={2.5} />
        </button>
        <button onClick={() => setStatut("cloturee")} className={`flex items-center justify-between rounded-xl border bg-card p-4 text-left shadow-sm transition hover:shadow-md ${statut === "cloturee" ? "border-emerald-400" : "hover:border-emerald-400/40"}`}>
          <div>
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Clôturées</div>
            <div className="mt-1 text-3xl font-bold text-emerald-600 dark:text-emerald-400">{counts.cloturee}</div>
          </div>
          <Eye className="h-8 w-8 text-emerald-500/70" strokeWidth={2.5} />
        </button>
      </div>

      {pending.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-amber-300 bg-amber-50/40 shadow-sm dark:border-amber-900/50 dark:bg-amber-950/20">
          <div className="flex items-center justify-between border-b border-amber-300/70 bg-amber-100/60 px-4 py-2 dark:border-amber-900/50 dark:bg-amber-950/40">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
              <BedDouble className="h-4 w-4" />À admettre — attribuer un lit
            </div>
            <span className="rounded-full bg-amber-600 px-2 py-0.5 text-xs font-medium text-white">{pending.length}</span>
          </div>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-amber-700/80 dark:text-amber-300/80">
              <tr><th className="px-4 py-2">Date</th><th className="px-4 py-2">Patient</th><th className="px-4 py-2">Diagnostic</th><th className="px-4 py-2">Motif</th><th className="px-4 py-2 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-amber-200/60 dark:divide-amber-900/40">
              {pendingPagination.rows.map((p) => (
                <tr key={p.id} className={`hover:bg-amber-100/40 dark:hover:bg-amber-950/40 ${p.id === bestMatchId ? BEST_MATCH_ROW_CLASS : ""}`}>
                  <td className="px-4 py-2 whitespace-nowrap text-xs text-muted-foreground">{formatDate(p.date_entree)}</td>
                  <td className="px-4 py-2">
                    {p.patient ? <Link to="/patients/$id" params={{ id: p.patient.id }} className="font-medium text-primary hover:underline">{p.patient.prenom} {p.patient.nom}</Link> : "—"}
                    {p.patient && <div className="text-xs font-mono text-muted-foreground">{p.patient.numero_dossier}{p.patient.telephone_parent ? ` · ${p.patient.telephone_parent}` : ""}</div>}
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">{p.diagnostic_entree ?? "—"}</td>
                  <td className="px-4 py-2 text-muted-foreground">{p.motif ?? "—"}</td>
                  <td className="px-4 py-2 text-right">
                    {!isSecretaire && (
                      <Link to="/hospitalisations/nouveau" search={{ hospitalisation_id: p.id }} className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-amber-700">
                        <BedDouble className="h-3.5 w-3.5" />Admettre
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ListPagination {...pendingPagination} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <SmartSearch
          value={q}
          onSubmit={setQ}
          placeholder="Rechercher patient, n° dossier, motif, diagnostic…"
          loading={loading}
          resultsCount={q.trim() ? filtered.length : undefined}
          containerClassName="flex-1 min-w-[260px] space-y-1.5"
        />
        {statut !== "tous" && (
          <button onClick={() => setStatut("tous")} className="rounded-md border bg-card px-3 py-2 text-xs hover:bg-accent">Tous les statuts</button>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border border-border/70 bg-card shadow-soft">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-2">Date d'entrée</th>
              <th className="px-4 py-2">Date de sortie</th>
              <th className="px-4 py-2">Durée du séjour</th>
              <th className="px-4 py-2">Patient</th>
              <th className="px-4 py-2">Service / Lit</th>
              <th className="px-4 py-2">Motif</th>
              <th className="px-4 py-2">Diagnostic</th>
              <th className="px-4 py-2">Statut</th>
              <th className="px-4 py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading && (<tr><td colSpan={9} className="px-4 py-6 text-center text-muted-foreground">Chargement…</td></tr>)}
            {!loading && nonPending.length === 0 && (<tr><td colSpan={9} className="px-4 py-6 text-center text-muted-foreground">Aucune mise en observation.</td></tr>)}
            {!loading && pagination.rows.map((r) => {
              const b = statusBadge(r);
              return (
                <tr key={r.id} className={`hover:bg-muted/30 ${r.id === bestMatchId ? BEST_MATCH_ROW_CLASS : ""}`}>
                  <td className="px-4 py-2 whitespace-nowrap text-xs text-muted-foreground">{formatDate(r.date_entree)}</td>
                  <td className="px-4 py-2 whitespace-nowrap text-xs text-muted-foreground">{stayExitDate(r) ? <>{formatDate(stayExitDate(r) ?? "")} {r.discharge_time?.slice(0, 5)}</> : r.hospitalization_status === "cloturee" ? "Non renseignée" : "En cours"}</td>
                  <td className="px-4 py-2 whitespace-nowrap"><StayDurationBadge stay={r} /></td>
                  <td className="px-4 py-2">
                    {r.patient ? (
                      <Link to="/patients/$id" params={{ id: r.patient.id }} className="font-medium text-primary hover:underline">
                        {r.patient.prenom} {r.patient.nom}
                      </Link>
                    ) : "—"}
                    {r.patient && <div className="text-xs font-mono text-muted-foreground">{r.patient.numero_dossier}{r.patient.telephone_parent ? ` · ${r.patient.telephone_parent}` : ""}</div>}
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">{r.service || "—"}{r.lit ? ` · Lit ${r.lit}` : ""}</td>
                  <td className="px-4 py-2 text-muted-foreground">{r.motif ?? "—"}</td>
                  <td className="px-4 py-2 text-muted-foreground">{r.diagnostic_entree ?? "—"}</td>
                  <td className="px-4 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${b.cls}`}>{b.label}</span></td>
                  <td className="px-4 py-2 text-right">
                    {r.pending_admission && !isSecretaire && (
                      <Link to="/hospitalisations/nouveau" search={{ hospitalisation_id: r.id }} className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-amber-700">
                        <BedDouble className="h-3.5 w-3.5" />Admettre
                      </Link>
                    )}
                    {!r.pending_admission && (
                      <Link to="/hospitalisations/$id" params={{ id: r.id }} className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1.5 text-xs hover:bg-accent">
                        Ouvrir
                      </Link>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!loading && <ListPagination {...pagination} />}
      </div>
    </div>
  );
}
