import { sortByPatientName } from "@/lib/patient-sort";
import { DECES_CONSULTATION_LABELS, isDecesConsultation } from "@/lib/deces";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/medical";
import { CheckCircle2, Download, Loader2, Pencil, Plus, Stethoscope, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { downloadCsv } from "@/lib/csv-export";
import { useIsSecretaire } from "@/hooks/use-role";
import { useSoftDelete } from "@/components/DeleteReasonDialog";
import { AttenteResultatsPanel } from "@/components/AttenteResultatsPanel";
import { SmartSearch } from "@/components/SmartSearch";
import { BEST_MATCH_ROW_CLASS, bestScoreIndex, searchAndScore, type FieldSpec } from "@/lib/smart-search";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { ListPagination } from "@/components/ListPagination";
import { useListPagination } from "@/hooks/use-list-pagination";
import { fetchAllRows } from "@/lib/fetch-all-rows";

export const Route = createFileRoute("/_authenticated/consultations/")({
  head: () => ({ meta: [{ title: "Consultations — CHIRPEDIA" }, { name: "description", content: "Consultations et suivi des patients dans CHIRPEDIA." }, { property: "og:title", content: "Consultations — CHIRPEDIA" }, { property: "og:description", content: "Retrouvez les consultations et leur suivi." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ConsultationsGate,
});

function ConsultationsGate() {
  const { user } = useAuth();
  const { can, loading } = useRoles(user?.id);
  if (!loading && !can("consultations.read")) {
    return (
      <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
        Vous n'avez pas accès aux consultations.
      </div>
    );
  }
  return <ConsultationsList />;
}

type Row = {
  id: string;
  date_consultation: string;
  motif: string | null;
  diagnostic_principal: string | null;
  statut: string;
  modifie_le: string | null;
  deleted_at: string | null;
  deletion_reason: string | null;
  patient: { id: string; prenom: string; nom: string; numero_dossier: string; ancien_numero_dossier: string | null; telephone_parent: string | null } | null;
};

type DerivedStatut = "en_cours" | "suivi" | "hospitalise" | "termine";
type Enriched = Row & { derived: DerivedStatut; isDoublon: boolean };

// Cache module-scope : affichage instantané au retour sur la liste
const listCache: { key: string; items: Enriched[] } = { key: "", items: [] };

function ConsultationsList() {
  const navigate = useNavigate();
  const isSecretaire = useIsSecretaire();
  const { ask: askDelete, dialog: deleteDialog } = useSoftDelete();
  const [items, setItems] = useState<Enriched[]>(listCache.items);
  const [loading, setLoading] = useState(listCache.items.length === 0);
  const [q, setQ] = useState("");
  const [filtreStatut, setFiltreStatut] = useState<"tous" | "en_cours" | "termine">("tous");
  const [filtreSup, setFiltreSup] = useState<"actifs" | "supprimes" | "tous">("actifs");
  const [debut, setDebut] = useState("");
  const [fin, setFin] = useState("");
  const [motif, setMotif] = useState("");
  const [diag, setDiag] = useState("");
  const [bestMatchId, setBestMatchId] = useState<string | null>(null);

  useEffect(() => {
    const cacheKey = JSON.stringify({ q, filtreStatut, filtreSup, debut, fin, motif, diag });
    // Affichage instantané si cache correspond, revalidation en arrière-plan
    if (listCache.key === cacheKey && listCache.items.length > 0) {
      setItems(listCache.items);
      setLoading(false);
    } else if (items.length === 0) {
      setLoading(true);
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      let req = supabase.from("consultations")
        .select("id,date_consultation,motif,diagnostic_principal,statut,modifie_le,deleted_at,deletion_reason,patient:patients!inner(id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent)")
        .order("date_consultation", { ascending: false })
        .order("created_at", { ascending: false }).order("id");
      if (filtreStatut !== "tous") req = req.eq("statut", filtreStatut);
      if (filtreSup === "actifs") req = req.is("deleted_at", null);
      if (filtreSup === "supprimes") req = req.not("deleted_at", "is", null);
      if (debut) req = req.gte("date_consultation", debut);
      if (fin) req = req.lte("date_consultation", fin);
      const { data, error } = await fetchAllRows((from, to) => req.range(from, to));
      if (error) { if (!cancelled) { toast.error("Impossible de charger toutes les consultations"); setLoading(false); } return; }
      if (cancelled) return;
      let list = (data ?? []) as unknown as Row[];
      let bestId: string | null = null;
      if (motif.trim()) list = searchAndScore(list, motif, [{ get: (c) => c.motif }]).map(({ row }) => row);
      if (diag.trim()) list = searchAndScore(list, diag, [{ get: (c) => c.diagnostic_principal }]).map(({ row }) => row);
      if (q.trim()) {
        const statutLabel = (s: string) => s === "en_cours" ? "en cours" : s === "hospitalise" ? "hospitalisé hospitalise" : s === "cloturee" ? "clôturée cloturee terminée termine" : isDecesConsultation(s) ? `décès deces décédé decede ${DECES_CONSULTATION_LABELS[s]}` : s;
        const fields: FieldSpec<Row>[] = [
          { get: (c) => c.patient?.nom, mode: "text", weight: 3 },
          { get: (c) => c.patient?.prenom, mode: "text", weight: 3 },
          { get: (c) => c.patient?.numero_dossier, mode: "identifier", weight: 3 },
          { get: (c) => c.patient?.ancien_numero_dossier, mode: "identifier", weight: 2 },
          { get: (c) => c.patient?.telephone_parent, mode: "identifier", weight: 2 },
          { get: (c) => c.motif, mode: "text" },
          { get: (c) => c.diagnostic_principal, mode: "text", weight: 2 },
          { get: (c) => statutLabel(c.statut), mode: "text" },
          { get: (c) => c.date_consultation ? `${c.date_consultation} ${formatDate(c.date_consultation)}` : "", mode: "text" },
        ];
        const scored = searchAndScore(list, q, fields);
        const bIdx = bestScoreIndex(scored);
        bestId = bIdx >= 0 ? scored[bIdx].row.id : null;
        list = scored.map((s) => s.row);
      }



      // Doublons (peu coûteux) + statut brut → affichage immédiat
      const activeByPatient = new Map<string, number>();
      list.forEach((c) => {
        if (c.statut === "en_cours" || c.statut === "hospitalise") {
          if (c.patient) activeByPatient.set(c.patient.id, (activeByPatient.get(c.patient.id) ?? 0) + 1);
        }
      });
      const baseEnriched: Enriched[] = list.map((c) => {
        const derived: DerivedStatut = c.statut === "en_cours" ? "en_cours" : c.statut === "hospitalise" ? "hospitalise" : "termine";
        const isDoublon = !!c.patient && (activeByPatient.get(c.patient.id) ?? 0) > 1 && (c.statut === "en_cours" || c.statut === "hospitalise");
        return { ...c, derived, isDoublon };
      });
      const sorter = (a: Enriched, b: Enriched) => b.date_consultation.localeCompare(a.date_consultation);
      baseEnriched.sort(sorter);
      listCache.key = cacheKey;
      listCache.items = baseEnriched;
      setItems(baseEnriched);
      setBestMatchId(bestId);
      setLoading(false);

      // Enrichissement en arrière-plan (rdv suivi + hospitalisation) — ne bloque pas l'affichage
      const patientIds = Array.from(new Set(list.map((c) => c.patient?.id).filter(Boolean) as string[]));
      if (patientIds.length === 0) return;
      const [rdvRes, hospRes] = await Promise.all([
        supabase.from("rendez_vous").select("patient_id,date_rdv").in("patient_id", patientIds).is("deleted_at", null),
        supabase.from("hospitalisations").select("patient_id,date_entree").in("patient_id", patientIds).is("deleted_at", null),
      ]);
      if (cancelled) return;
      const rdvByPatient = new Map<string, string[]>();
      (rdvRes.data ?? []).forEach((r: { patient_id: string; date_rdv: string }) => {
        const arr = rdvByPatient.get(r.patient_id) ?? [];
        arr.push(r.date_rdv);
        rdvByPatient.set(r.patient_id, arr);
      });
      const hospByPatient = new Map<string, string[]>();
      (hospRes.data ?? []).forEach((h: { patient_id: string; date_entree: string }) => {
        const arr = hospByPatient.get(h.patient_id) ?? [];
        arr.push(h.date_entree);
        hospByPatient.set(h.patient_id, arr);
      });
      const enriched: Enriched[] = list.map((c) => {
        const cd = c.date_consultation.slice(0, 10);
        let derived: DerivedStatut;
        if (c.statut === "en_cours") derived = "en_cours";
        else if (c.patient && (hospByPatient.get(c.patient.id) ?? []).some((d) => d >= cd)) derived = "hospitalise";
        else if (c.patient && (rdvByPatient.get(c.patient.id) ?? []).some((d) => d >= cd)) derived = "suivi";
        else derived = "termine";
        const isDoublon = !!c.patient && (activeByPatient.get(c.patient.id) ?? 0) > 1 && (c.statut === "en_cours" || c.statut === "hospitalise");
        return { ...c, derived, isDoublon };
      });
      enriched.sort(sorter);
      listCache.items = enriched;
      setItems(enriched);
    }, 120);
    return () => { cancelled = true; clearTimeout(t); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, filtreStatut, filtreSup, debut, fin, motif, diag]);


  const reset = () => { setDebut(""); setFin(""); setMotif(""); setDiag(""); setFiltreStatut("tous"); setFiltreSup("actifs"); };
  const hasF = !!debut || !!fin || !!motif || !!diag || filtreStatut !== "tous" || filtreSup !== "actifs";
  const orderedItems = useMemo(() => sortByPatientName(items, (c) => c.patient, (c) => c.date_consultation), [items]);
  const pagination = useListPagination(orderedItems, JSON.stringify([q, filtreStatut, filtreSup, debut, fin, motif, diag]));

  const stats = useMemo(() => {
    let enCours = 0, cloturees = 0;
    for (const c of items) {
      if (c.derived === "en_cours") enCours++;
      else if (c.derived === "termine") cloturees++;
    }
    return { enCours, cloturees };
  }, [items]);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const tableRef = useRef<HTMLDivElement | null>(null);

  // Purge selection when items change (filter, refetch)
  useEffect(() => {
    setSelected((prev) => {
      const next = new Set<string>();
      const ids = new Set(items.map((i) => i.id));
      for (const id of prev) if (ids.has(id)) next.add(id);
      return next;
    });
  }, [items]);

  const selectableIds = pagination.rows.filter((c) => c.derived === "en_cours" && !c.deleted_at).map((c) => c.id);
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));
  const someSelected = selected.size > 0 && !allSelected;

  const toggleOne = (id: string) => {
    setSelected((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };
  const toggleAll = () => {
    setSelected(() => allSelected ? new Set() : new Set(selectableIds));
  };

  const focusStatut = (s: "en_cours" | "termine") => {
    setFiltreStatut(s);
    setTimeout(() => tableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const applyCloture = (ids: string[]) => {
    const set = new Set(ids);
    setItems((prev) => prev.map((c) => set.has(c.id) ? { ...c, statut: "termine", derived: "termine" as DerivedStatut, isDoublon: false } : c));
    listCache.key = "";
  };

  const handleModifier = (id: string) => {
    const motif = window.prompt("Motif de la modification :", "");
    if (motif === null) return;
    if (!motif.trim()) { toast.error("Motif requis"); return; }
    navigate({ to: "/consultations/nouveau", search: { consultation_id: id, motif_modification: motif.trim() } });
  };

  const handleCloturer = async (id: string) => {
    if (!window.confirm("Clôturer cette consultation (statut « Terminée ») ?")) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("consultations") as any).update({ statut: "termine" }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Consultation clôturée");
    applyCloture([id]);
  };

  const handleBulkCloturer = async () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    if (!window.confirm(`Clôturer ${ids.length} consultation(s) sélectionnée(s) ?`)) return;
    setBulkBusy(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("consultations") as any).update({ statut: "termine" }).in("id", ids);
    setBulkBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(`${ids.length} consultation(s) clôturée(s)`);
    applyCloture(ids);
    setSelected(new Set());
  };


  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Consultations</h1>
          <p className="text-sm text-muted-foreground">Dernières consultations enregistrées.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => downloadCsv("consultations", items, [
              { header: "Date", value: (c) => c.date_consultation },
              { header: "Statut", value: (c) => c.derived },
              { header: "Patient", value: (c) => c.patient ? `${c.patient.prenom} ${c.patient.nom}` : "" },
              { header: "N° dossier", value: (c) => c.patient?.numero_dossier },
              { header: "Ancien n°", value: (c) => c.patient?.ancien_numero_dossier },
              { header: "Téléphone", value: (c) => c.patient?.telephone_parent },
              { header: "Motif", value: (c) => c.motif },
              { header: "Diagnostic principal", value: (c) => c.diagnostic_principal },
              { header: "Modifiée le", value: (c) => c.modifie_le },
            ])}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Exporter CSV
          </button>
          {!isSecretaire && <Link to="/consultations/nouveau" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Nouvelle consultation</Link>}
        </div>
      </div>

      <AttenteResultatsPanel canAct={!isSecretaire} query={q} />

      <div className="flex flex-wrap items-center gap-3">
        <SmartSearch
          value={q}
          onSubmit={setQ}
          placeholder="Rechercher : patient, n° dossier, téléphone, motif, diagnostic…"
          loading={loading}
          resultsCount={q.trim() ? items.length : undefined}
          containerClassName="flex-1 min-w-[260px] space-y-1.5"
        />

        <div className="flex items-center gap-1 rounded-md border bg-card p-1 text-xs">
          {([["tous", "Tous"], ["en_cours", "En cours"], ["termine", "Terminées"]] as const).map(([v, l]) => (
            <button key={v} onClick={() => setFiltreStatut(v)} className={`rounded px-3 py-1.5 font-medium transition ${filtreStatut === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent"}`}>{l}</button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
        <label className="block"><span className="mb-1 block text-xs font-medium">Du</span><input type="date" value={debut} onChange={(e) => setDebut(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Au</span><input type="date" value={fin} onChange={(e) => setFin(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Motif contient</span><input value={motif} onChange={(e) => setMotif(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Diagnostic contient</span><input value={diag} onChange={(e) => setDiag(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
        {hasF && <button onClick={reset} className="rounded-md border px-3 py-2 text-sm hover:bg-accent">Réinitialiser</button>}
      </div>


      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <button type="button" onClick={() => focusStatut("en_cours")} className={`rounded-lg border bg-card p-4 text-left transition hover:border-amber-500/50 hover:bg-amber-500/5 ${filtreStatut === "en_cours" ? "border-amber-500/60 ring-1 ring-amber-500/30" : ""}`}>
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">En cours</div>
          <div className="mt-1 text-3xl font-semibold text-amber-600 dark:text-amber-400">{stats.enCours}</div>
          <div className="mt-1 text-xs text-muted-foreground">Cliquer pour voir les patients</div>
        </button>
        <button type="button" onClick={() => focusStatut("termine")} className={`rounded-lg border bg-card p-4 text-left transition hover:border-emerald-500/50 hover:bg-emerald-500/5 ${filtreStatut === "termine" ? "border-emerald-500/60 ring-1 ring-emerald-500/30" : ""}`}>
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Clôturées</div>
          <div className="mt-1 text-3xl font-semibold text-emerald-600 dark:text-emerald-400">{stats.cloturees}</div>
          <div className="mt-1 text-xs text-muted-foreground">Cliquer pour voir les patients</div>
        </button>
      </div>

      {!isSecretaire && selected.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2 text-sm">
          <div className="font-medium">{selected.size} consultation{selected.size > 1 ? "s" : ""} sélectionnée{selected.size > 1 ? "s" : ""}</div>
          <div className="flex items-center gap-2">
            <button disabled={bulkBusy} onClick={handleBulkCloturer} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {bulkBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />} Clôturer la sélection
            </button>
            <button onClick={() => setSelected(new Set())} className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs font-medium hover:bg-accent"><X className="h-3.5 w-3.5" /> Désélectionner</button>
          </div>
        </div>
      )}

      <div ref={tableRef} className="overflow-x-auto rounded-lg border border-border/70 bg-card shadow-soft">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground">
            <tr>
              {!isSecretaire && (
                <th className="w-10 px-3 py-3">
                  <input
                    type="checkbox"
                    aria-label="Tout sélectionner"
                    checked={allSelected}
                    ref={(el) => { if (el) el.indeterminate = someSelected; }}
                    onChange={toggleAll}
                    disabled={selectableIds.length === 0}
                    className="h-4 w-4 rounded border-input"
                  />
                </th>
              )}
              <th className="px-4 py-3">Date</th><th className="px-4 py-3">Statut</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Motif</th><th className="px-4 py-3">Diagnostic principal</th><th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading && <tr><td colSpan={isSecretaire ? 6 : 7} className="p-8 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && items.length === 0 && <tr><td colSpan={isSecretaire ? 6 : 7} className="p-10 text-center text-muted-foreground"><Stethoscope className="mx-auto mb-2 h-6 w-6" />Aucune consultation.</td></tr>}
            {!loading && pagination.rows.map((c) => {
              const isDeleted = !!c.deleted_at;
              return (
              <tr key={c.id} className={`hover:bg-accent/40 ${isDeleted ? "opacity-60" : ""} ${c.id === bestMatchId ? BEST_MATCH_ROW_CLASS : ""}`}>
                {!isSecretaire && (
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label="Sélectionner"
                      checked={selected.has(c.id)}
                      onChange={() => toggleOne(c.id)}
                      disabled={c.derived !== "en_cours" || isDeleted}
                      className="h-4 w-4 rounded border-input disabled:opacity-40"
                    />
                  </td>
                )}
                <td className="px-4 py-3 whitespace-nowrap">
                  {isDeleted ? <span className="font-medium">{formatDate(c.date_consultation)}</span> :
                    <Link to="/consultations/$id" params={{ id: c.id }} className="font-medium text-primary hover:underline">{formatDate(c.date_consultation)}</Link>}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <div className="flex flex-wrap gap-1.5">
                    {isDeleted
                      ? <span className="inline-flex items-center rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-400" title={c.deletion_reason ?? ""}>Supprimé</span>
                      : isDecesConsultation(c.statut)
                        ? <span className="inline-flex items-center rounded-full bg-destructive/15 px-2.5 py-0.5 text-xs font-medium text-destructive">{c.statut === "arrive_decede" ? "Arrivé décédé" : "Décès en consultation"}</span>
                        : <StatutBadge statut={c.derived} />}
                    {c.isDoublon && !isDeleted && <span className="inline-flex items-center rounded-full bg-orange-500/15 px-2.5 py-0.5 text-xs font-medium text-orange-700 dark:text-orange-400">Doublon</span>}
                    {c.modifie_le && !isDeleted && <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">Modifiée</span>}
                  </div>
                </td>
                <td className="px-4 py-3">
                  {c.patient ? (
                    <Link to="/patients/$id" params={{ id: c.patient.id }} className="font-medium hover:underline">{c.patient.prenom} {c.patient.nom}</Link>
                  ) : "—"}
                  {c.patient && (
                    <div className="text-xs font-mono text-muted-foreground">
                      {c.patient.numero_dossier}
                      {c.patient.ancien_numero_dossier && <span className="ml-2 normal-case">· ancien : {c.patient.ancien_numero_dossier}</span>}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{c.motif ?? "—"}</td>
                <td className="px-4 py-3">
                  {isDeleted ? (c.diagnostic_principal ?? "—") : (
                    <Link to="/consultations/$id" params={{ id: c.id }} className="hover:underline">{c.diagnostic_principal ?? "—"}</Link>
                  )}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {!isSecretaire && !isDeleted && c.derived === "en_cours" && (
                    <button onClick={() => handleCloturer(c.id)} title="Clôturer" className="mr-1 inline-flex h-8 w-8 items-center justify-center rounded-md text-emerald-600 hover:bg-emerald-500/10"><CheckCircle2 className="h-4 w-4" /></button>
                  )}
                  {!isSecretaire && !isDeleted && <button onClick={() => handleModifier(c.id)} title="Modifier" className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"><Pencil className="h-4 w-4" /></button>}
                  {!isSecretaire && !isDeleted && (
                    <button
                      onClick={() => askDelete("consultations", c.id, {
                        label: `Consultation du ${formatDate(c.date_consultation)}${c.patient ? " — " + c.patient.prenom + " " + c.patient.nom : ""}`,
                        onDone: () => { listCache.key = ""; setItems((prev) => prev.map((x) => x.id === c.id ? { ...x, deleted_at: new Date().toISOString() } : x)); },
                      })}
                      title="Supprimer"
                      className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-md text-destructive hover:bg-destructive/10"
                    ><Trash2 className="h-4 w-4" /></button>
                  )}
                </td>
              </tr>
            );})}
          </tbody>
        </table>
        {!loading && <ListPagination {...pagination} />}
      </div>
      {deleteDialog}

    </div>
  );
}

function StatutBadge({ statut }: { statut: DerivedStatut }) {
  switch (statut) {
    case "en_cours":
      return <span className="inline-flex items-center rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">En cours</span>;
    case "suivi":
      return <span className="inline-flex items-center rounded-full bg-sky-500/10 px-2.5 py-0.5 text-xs font-medium text-sky-700 dark:text-sky-400">Rendez-vous suivi</span>;
    case "hospitalise":
      return <span className="inline-flex items-center rounded-full bg-violet-500/10 px-2.5 py-0.5 text-xs font-medium text-violet-700 dark:text-violet-400">Hospitalisé</span>;
    case "termine":
    default:
      return <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">Terminée</span>;
  }
}
