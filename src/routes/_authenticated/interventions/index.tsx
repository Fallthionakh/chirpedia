import { PathologieCombobox } from "@/components/PathologieCombobox";
import { SharedLabelSelect } from "@/components/SharedLabelSelect";
const CHIRURGIENS = ["Dr DANIEL", "Dr GAKVANI", "Dr VANESSA", "Dr FATOU TRAORE"];
const RESPONSABLES_VPA = ["Dr Thérése", "Dr cecille", "Dr diakhaté"];
import { AttenteProgrammationSection } from "@/components/AttenteProgrammationSection";
import { markWaitingProgrammed } from "@/lib/attente-programmation";
import { SearchableSelect } from "@/components/SearchableSelect";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useIsSecretaire } from "@/hooks/use-role";
import { supabase } from "@/integrations/supabase/client";
import { formatDate, ageDisplay } from "@/lib/medical";
import { Plus, Scissors, CalendarPlus, Download, Eye, Pencil, X, Check, Printer, Trash2, Droplet, Zap, FileText } from "lucide-react";
import { OperativeReportDialog } from "@/components/OperativeReportDialog";
import { GroupedCroDialog } from "@/components/GroupedCroDialog";
import { SmartSearch, matchesQuery } from "@/components/SmartSearch";
import { BEST_MATCH_ROW_CLASS, bestScoreIndex, searchAndScore, type FieldSpec } from "@/lib/smart-search";
import { PatientPicker, PATIENT_PICKER_COLUMNS, type PickedPatient } from "@/components/PatientPicker";
import { PatientForm } from "@/components/PatientForm";
import { DiagnosticsPicker, type Pathologie } from "@/components/DiagnosticsPicker";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useSoftDelete } from "@/components/DeleteReasonDialog";
import { AnestheticMonitoringSection } from "@/components/AnestheticMonitoringSection";
import { Button } from "@/components/ui/button";
import { ListPagination } from "@/components/ListPagination";
import { useListPagination } from "@/hooks/use-list-pagination";
import { newestFirst } from "@/lib/list-pagination";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { loadVpaNumbers } from "@/lib/load-vpa-numbers";
import { resolveVpaNumber } from "@/lib/vpa-number";
import { programmeVpaFields } from "@/lib/programme-vpa";

const interventionsSearch = z.object({
  tab: fallback(z.enum(["programme", "attente", "anesthesie", "realisees"]), "programme").default("programme"),
  q: fallback(z.string(), "").default(""),
  debut: fallback(z.string(), "").default(""),
  fin: fallback(z.string(), "").default(""),
  statut: fallback(z.string(), "tous").default("tous"),
  type: fallback(z.string(), "").default(""),
  chir: fallback(z.string(), "").default(""),
  evo: fallback(z.string(), "tous").default("tous"),
  openProgrammer: fallback(z.coerce.number(), 0).default(0),
  patientId: fallback(z.string(), "").default(""),
  vpaId: fallback(z.string(), "").default(""),
  diagnostic: fallback(z.string(), "").default(""),
  indication: fallback(z.string(), "").default(""),
  editProgId: fallback(z.string(), "").default(""),
});

export const Route = createFileRoute("/_authenticated/interventions/")({
  head: () => ({ meta: [
    { title: "Interventions et surveillance anesthésique — CHIRPEDIA" },
    { name: "description", content: "Programme opératoire, surveillance anesthésique peropératoire et interventions réalisées dans CHIRPEDIA." },
    { property: "og:title", content: "Interventions et surveillance anesthésique — CHIRPEDIA" },
    { property: "og:description", content: "Suivi du bloc opératoire : programmation, fiche de surveillance anesthésique et historique des interventions." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  validateSearch: zodValidator(interventionsSearch),
  component: List,
});

function buildBackUrl(search: Record<string, unknown>) {
  const params = new URLSearchParams();
  Object.entries(search).forEach(([k, v]) => { if (v && v !== "tous") params.set(k, String(v)); });
  const qs = params.toString();
  return `/interventions${qs ? `?${qs}` : ""}`;
}

type Row = { id: string; date_operatoire: string; type_intervention: string | null; chirurgien: string | null; evolution: string | null; deleted_at: string | null; deletion_reason: string | null; patient: { id: string; prenom: string; nom: string; numero_dossier: string; ancien_numero_dossier: string | null; telephone_parent: string | null } | null; express?: boolean; express_statut?: string | null; temps_numero?: number | null; temps_groupe_id?: string | null; numero_vpa?: number | null; numero_vpa_texte?: string | null; date_vpa?: string | null };

type Prog = {
  id: string; patient_id: string; date_prevue: string; heure_prevue: string | null;
  type_intervention: string; chirurgien: string | null; salle: string | null; statut: string; commentaire: string | null;
  numero_vpa: number | null; date_vpa: string | null; responsable_vpa: string | null; note: string | null;
  diagnostic: string | null; indication: string | null;
  express: boolean; numero_vpa_texte: string | null;
  deleted_at: string | null; deletion_reason: string | null;
  patient: { id: string; prenom: string; nom: string; numero_dossier: string; ancien_numero_dossier: string | null; date_naissance: string | null; tranche_age: string | null } | null;
};

function List() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/interventions/" });
  const isSecretaire = useIsSecretaire();
  const tab = isSecretaire ? (search.tab === "attente" ? "attente" : "programme") : search.tab;
  const q = search.q;
  const debut = search.debut;
  const fin = search.fin;
  const typeF = search.type;
  const chirF = search.chir;
  const evoF = search.evo;
  const setTab = (t: "programme" | "attente" | "anesthesie" | "realisees") => navigate({ search: (s: typeof search) => ({ ...s, tab: t }) });
  const setQ = (v: string) => navigate({ search: (s: typeof search) => ({ ...s, q: v }) });
  const setDebut = (v: string) => navigate({ search: (s: typeof search) => ({ ...s, debut: v }) });
  const setFin = (v: string) => navigate({ search: (s: typeof search) => ({ ...s, fin: v }) });
  const setTypeF = (v: string) => navigate({ search: (s: typeof search) => ({ ...s, type: v }) });
  const setChirF = (v: string) => navigate({ search: (s: typeof search) => ({ ...s, chir: v }) });
  const setEvoF = (v: string) => navigate({ search: (s: typeof search) => ({ ...s, evo: v }) });
  const [items, setItems] = useState<Row[]>([]);
  const [bestMatchId, setBestMatchId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [progDialog, setProgDialog] = useState(false);
  const [progEdit, setProgEdit] = useState<Prog | null>(null);
  const [progPrefill, setProgPrefill] = useState<{ patientId?: string; diagnostic?: string; indication?: string } | null>(null);
  const [expressDialog, setExpressDialog] = useState(false);
  const [croFor, setCroFor] = useState<{ id: string; patientId: string } | null>(null);
  const [focusDate, setFocusDate] = useState<string | null>(null);
  const [expressEdit, setExpressEdit] = useState<Prog | null>(null);
  const [reload, setReload] = useState(0);
  const [filtreSup, setFiltreSup] = useState<"actifs" | "supprimes" | "tous">("actifs");
  const { ask: askDelete, dialog: deleteDialog } = useSoftDelete();
  const backUrl = buildBackUrl(search);

  // Auto-ouverture depuis VPA décision
  useEffect(() => {
    if (search.openProgrammer && search.patientId) {
      setProgEdit(null);
      setProgPrefill({ patientId: search.patientId, diagnostic: search.diagnostic, indication: search.indication });
      setProgDialog(true);
      navigate({ search: (s: typeof search) => ({ ...s, openProgrammer: 0, patientId: "", vpaId: "", diagnostic: "", indication: "" }), replace: true });
    }
    if (search.editProgId) {
      const id = search.editProgId;
      navigate({ search: (s: typeof search) => ({ ...s, editProgId: "" }), replace: true });
      void (async () => {
        const { data, error } = await supabase.from("programmation_interventions").select("id,patient_id,date_prevue,heure_prevue,type_intervention,chirurgien,salle,statut,commentaire,numero_vpa,numero_vpa_texte,date_vpa,responsable_vpa,note,diagnostic,indication,express,deleted_at,deletion_reason,patient:patients(id,prenom,nom,numero_dossier,ancien_numero_dossier,date_naissance,tranche_age)").eq("id", id).maybeSingle();
        if (error || !data) { toast.error("Programmation introuvable"); return; }
        const p = data as unknown as Prog;
        if (p.express) { setExpressEdit(p); setExpressDialog(true); } else { setProgEdit(p); setProgDialog(true); }
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(async () => {
      let req = supabase.from("interventions")
        .select("id,date_operatoire,type_intervention,chirurgien,evolution,temps_numero,temps_groupe_id,deleted_at,deletion_reason,patient:patients!inner(id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent)")
        .order("date_operatoire", { ascending: false })
        .order("temps_numero", { ascending: true })
        .order("created_at", { ascending: false }).order("id");
      if (debut) req = req.gte("date_operatoire", debut);
      if (fin) req = req.lte("date_operatoire", fin);
      if (evoF !== "tous") req = req.eq("evolution", evoF);
      if (filtreSup === "actifs") req = req.is("deleted_at", null);
      if (filtreSup === "supprimes") req = req.not("deleted_at", "is", null);

      // Programmations Express marquées "opéré"/"refusé" (Express n'écrit pas dans interventions).
      let reqExp = supabase.from("programmation_interventions")
        .select("id,date_prevue,diagnostic,indication,statut,commentaire,numero_vpa,numero_vpa_texte,date_vpa,deleted_at,deletion_reason,patient:patients!inner(id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent)")
        .eq("express", true)
        .in("statut", ["realise", "refuse"])
        .order("date_prevue", { ascending: false })
        .order("created_at", { ascending: false }).order("id");
      if (debut) reqExp = reqExp.gte("date_prevue", debut);
      if (fin) reqExp = reqExp.lte("date_prevue", fin);
      if (filtreSup === "actifs") reqExp = reqExp.is("deleted_at", null);
      if (filtreSup === "supprimes") reqExp = reqExp.not("deleted_at", "is", null);

      const [{ data, error }, { data: dataExp, error: errorExp }] = await Promise.all([fetchAllRows((from, to) => req.range(from, to)), fetchAllRows((from, to) => reqExp.range(from, to))]);
      if (error || errorExp) { toast.error("Impossible de charger toutes les interventions"); setLoading(false); return; }
      const baseList = (data ?? []) as unknown as Row[];
      const expList: Row[] = ((dataExp ?? []) as unknown as Array<{ id: string; date_prevue: string; diagnostic: string | null; indication: string | null; statut: string; commentaire: string | null; numero_vpa: number | null; numero_vpa_texte: string | null; date_vpa: string | null; deleted_at: string | null; deletion_reason: string | null; patient: Row["patient"] }>).map((e) => ({
        id: e.id,
        date_operatoire: e.date_prevue,
        type_intervention: e.diagnostic || e.indication || "Express",
        chirurgien: null,
        evolution: null,
        deleted_at: e.deleted_at,
        deletion_reason: e.deletion_reason,
        patient: e.patient,
        express: true,
        express_statut: e.statut,
        numero_vpa: e.numero_vpa,
        numero_vpa_texte: e.numero_vpa_texte,
        date_vpa: e.date_vpa,
      }));
      const ivKeys = new Set(baseList.filter((b) => !b.deleted_at && b.patient).map((b) => `${b.patient?.id}|${b.date_operatoire}`));
      const expFiltered = expList.filter((e) => !(e.express_statut === "realise" && e.patient && ivKeys.has(`${e.patient.id}|${e.date_operatoire}`)));
      let list = [...baseList, ...expFiltered].sort((a, b) => (a.date_operatoire < b.date_operatoire ? 1 : a.date_operatoire > b.date_operatoire ? -1 : 0));
      try {
        const numbers = await loadVpaNumbers(list.flatMap((row) => row.patient ? [row.patient.id] : []));
        list = list.map((row) => row.patient ? { ...row, ...resolveVpaNumber(row, row.patient.id, row.date_operatoire, row.express ? null : row.id, numbers.programmes, numbers.vpas) } : row);
      } catch {
        toast.error("Impossible de récupérer les numéros de VPA ; veuillez actualiser la liste");
      }
      let bestId: string | null = null;
      if (typeF.trim()) list = searchAndScore(list, typeF, [{ get: (i) => i.type_intervention }]).map(({ row }) => row);
      if (chirF.trim()) list = searchAndScore(list, chirF, [{ get: (i) => i.chirurgien }]).map(({ row }) => row);
      if (evoF !== "tous") list = list.filter((r) => !r.express); // évolution non applicable aux express
      if (q.trim()) {
        const evoLabel = (i: Row) => {
          if (i.express) return i.express_statut === "realise" ? "opéré express" : i.express_statut === "refuse" ? "refusé express" : "express";
          if (i.evolution === "favorable") return "favorable";
          if (i.evolution === "defavorable") return "défavorable defavorable";
          return "";
        };
        const fields: FieldSpec<Row>[] = [
          { get: (i) => i.patient?.nom, mode: "text", weight: 3 },
          { get: (i) => i.patient?.prenom, mode: "text", weight: 3 },
          { get: (i) => i.patient?.numero_dossier, mode: "identifier", weight: 3 },
          { get: (i) => i.patient?.ancien_numero_dossier, mode: "identifier", weight: 2 },
          { get: (i) => i.patient?.telephone_parent, mode: "identifier", weight: 2 },
          { get: (i) => i.type_intervention, mode: "text", weight: 2 },
          { get: (i) => i.chirurgien, mode: "text" },
          { get: (i) => i.numero_vpa_texte || i.numero_vpa, mode: "identifier", weight: 2 },
          { get: (i) => evoLabel(i), mode: "text" },
          { get: (i) => i.date_operatoire ? `${i.date_operatoire} ${new Date(i.date_operatoire).toLocaleDateString("fr-FR")}` : "", mode: "text" },
        ];
        const scored = searchAndScore(list, q, fields);
        const bIdx = bestScoreIndex(scored);
        bestId = bIdx >= 0 ? scored[bIdx].row.id : null;
        list = scored.map((s) => s.row);
      }

      setItems(list);
      setBestMatchId(bestId);
      setLoading(false);
    }, 200);
    return () => clearTimeout(t);
  }, [q, debut, fin, typeF, chirF, evoF, filtreSup, reload]);

  const resetF = () => navigate({ search: (s: typeof search) => ({ ...s, debut: "", fin: "", type: "", chir: "", evo: "tous" }) });
  const hasF = !!debut || !!fin || !!typeF || !!chirF || evoF !== "tous";
  const orderedItems = useMemo(() => newestFirst(items, (i) => i.date_operatoire), [items]);
  // Regroupe les temps d'une même intervention (même patient) sur une seule entrée.
  const groupedItems = useMemo(() => {
    const map = new Map<string, Row[]>(); const out: Row[][] = [];
    for (const r of orderedItems) {
      const gid = !r.express && r.temps_groupe_id ? `g-${r.temps_groupe_id}-${r.deleted_at ? "d" : "a"}` : null;
      if (gid && map.has(gid)) { map.get(gid)!.push(r); continue; }
      const arr = [r]; out.push(arr); if (gid) map.set(gid, arr);
    }
    out.forEach((g) => g.sort((a, b) => (a.temps_numero ?? 0) - (b.temps_numero ?? 0)));
    return out;
  }, [orderedItems]);
  const pagination = useListPagination(groupedItems, JSON.stringify([q, debut, fin, typeF, chirF, evoF, filtreSup, tab]));
  const [groupCro, setGroupCro] = useState<{ ids: string[]; patientId: string } | null>(null);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Interventions chirurgicales</h1>
          <p className="text-sm text-muted-foreground">Programme opératoire et historique.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => { setExpressEdit(null); setExpressDialog(true); }} className="inline-flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm font-medium text-amber-700 hover:bg-amber-500/20"><Zap className="h-4 w-4" />Express</button>
          <button onClick={() => { setProgEdit(null); setProgDialog(true); }} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm font-medium hover:bg-accent"><CalendarPlus className="h-4 w-4" />Programmer</button>
          {!isSecretaire && (
            <Link to="/interventions/nouveau" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Nouvelle intervention</Link>
          )}
        </div>
      </div>

      {(
        <div className="flex flex-wrap gap-1 border-b" role="tablist" aria-label="Interventions">
          {((isSecretaire ? ["programme", "attente"] : ["programme", "attente", "anesthesie", "realisees"]) as ("programme" | "attente" | "anesthesie" | "realisees")[]).map(t => <Button key={t} role="tab" aria-selected={tab === t} variant="ghost" onClick={() => setTab(t)} className={`h-auto whitespace-normal rounded-none border-b-2 px-4 py-2 text-sm font-medium ${tab === t ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>{t === "programme" ? "Programme opératoire" : t === "attente" ? "Attente de programmation" : t === "anesthesie" ? "Surveillance anesthésique" : "Interventions réalisées"}</Button>)}
        </div>
      )}

      {tab === "programme" ? (
        <ProgrammeSection reload={reload} focusDate={focusDate} onReload={() => setReload((x) => x + 1)} onEdit={(p) => { if (p.express) { setExpressEdit(p); setExpressDialog(true); } else { setProgEdit(p); setProgDialog(true); } }} />
      ) : tab === "attente" ? <AttenteProgrammationSection canWrite onProgrammer={(r) => { setProgEdit(null); setProgPrefill({ patientId: r.patient_id, diagnostic: r.diagnostic ?? undefined, indication: r.indication ?? undefined }); setProgDialog(true); }} /> : tab === "anesthesie" ? <AnestheticMonitoringSection /> : (
        <>
          <SmartSearch
            value={q}
            onSubmit={setQ}
            placeholder="Rechercher patient (nom, prénom, n° dossier, téléphone), type, chirurgien…"
            loading={loading}
            resultsCount={q.trim() ? items.length : undefined}
          />

          <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
            <label className="block"><span className="mb-1 block text-xs font-medium">Du</span><input type="date" value={debut} onChange={(e) => setDebut(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium">Au</span><input type="date" value={fin} onChange={(e) => setFin(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium">Type</span><input value={typeF} onChange={(e) => setTypeF(e.target.value)} placeholder="contient…" className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium">Chirurgien</span><input value={chirF} onChange={(e) => setChirF(e.target.value)} placeholder="contient…" className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium">Évolution</span>
              <SearchableSelect value={evoF} onChange={(e) => setEvoF(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm">
                <option value="tous">Toutes</option><option value="favorable">Favorable</option><option value="defavorable">Défavorable</option>
              </SearchableSelect>
            </label>
            {hasF && <button onClick={resetF} className="rounded-md border px-3 py-2 text-sm hover:bg-accent">Réinitialiser</button>}
          </div>
          <div className="overflow-x-auto rounded-lg border border-border/70 bg-card shadow-soft">
            <table className="w-full text-sm">
              <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Temps</th><th className="px-4 py-3">N° VPA</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Chirurgien</th><th className="px-4 py-3">Évolution</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
              <tbody className="divide-y">
                {loading && <tr><td colSpan={8} className="p-8 text-center text-muted-foreground">Chargement…</td></tr>}
                {!loading && items.length === 0 && <tr><td colSpan={8} className="p-10 text-center text-muted-foreground"><Scissors className="mx-auto mb-2 h-6 w-6" />Aucune intervention.</td></tr>}
                {!loading && pagination.rows.flatMap((grp) => grp.map((i, gi) => {
                  const isDeleted = !!i.deleted_at;
                  const isExp = !!i.express;
                  return (
                    <tr key={(isExp ? "e-" : "i-") + i.id} className={`hover:bg-accent/40 ${isDeleted ? "opacity-60" : ""} ${i.id === bestMatchId ? BEST_MATCH_ROW_CLASS : ""}`}>
                      {gi === 0 && <td rowSpan={grp.length} className="px-4 py-3 whitespace-nowrap align-top">
                        {isDeleted || isExp ? <span className="font-medium">{formatDate(i.date_operatoire)}</span> :
                          <button onClick={() => i.patient && navigate({ to: "/patients/$id", params: { id: i.patient.id }, search: { tab: "interventions", intervention_id: i.id, back: backUrl } })} className="font-medium text-primary hover:underline">{formatDate(i.date_operatoire)}</button>}
                      </td>}
                      {gi === 0 && <td rowSpan={grp.length} className="px-4 py-3 align-top">{i.patient ? (<><div className="flex items-center gap-1.5"><span className="font-medium">{i.patient.prenom} {i.patient.nom}</span>{isExp && <span title="Programmation Express" className="inline-flex items-center rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700"><Zap className="h-3 w-3" /></span>}</div><div className="text-xs font-mono text-muted-foreground">{i.patient.numero_dossier}{i.patient.ancien_numero_dossier && <span className="ml-2">· ancien : {i.patient.ancien_numero_dossier}</span>}</div>{grp.length > 1 && !isDeleted && !isSecretaire && <button onClick={() => setGroupCro({ ids: grp.map((g) => g.id), patientId: i.patient!.id })} className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/20"><FileText className="h-3 w-3" />CRO des {grp.length} temps</button>}</>) : "—"}</td>}
                      <td className="px-4 py-3 whitespace-nowrap">{(() => { const tn = (i as { temps_numero?: number | null }).temps_numero; return isExp || !tn ? "—" : <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">{tn === 1 ? "1er" : `${tn}ème`} temps</span>; })()}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs">{i.numero_vpa_texte ? <span className="font-mono">{i.numero_vpa_texte}</span> : i.numero_vpa != null ? <span>N°{i.numero_vpa}{i.date_vpa && <span className="text-muted-foreground"> · {formatDate(i.date_vpa)}</span>}</span> : "—"}</td>
                      <td className="px-4 py-3">{i.type_intervention ?? "—"}</td>
                      <td className="px-4 py-3 text-muted-foreground">{i.chirurgien ?? "—"}</td>
                      <td className="px-4 py-3">
                        {isDeleted && <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-xs font-medium text-rose-700" title={i.deletion_reason ?? ""}>Supprimé</span>}
                        {!isDeleted && isExp && i.express_statut === "realise" && <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs text-success">Opéré (Express)</span>}
                        {!isDeleted && isExp && i.express_statut === "refuse" && <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-xs text-destructive">Refusé (Express)</span>}
                        {!isDeleted && !isExp && i.evolution === "favorable" && <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs text-success">Favorable</span>}
                        {!isDeleted && !isExp && i.evolution === "defavorable" && <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-xs text-destructive">Défavorable</span>}
                        {!isDeleted && !isExp && !i.evolution && "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {!isSecretaire && !isDeleted && (
                          <div className="inline-flex items-center gap-1">
                            {!isExp && i.patient && (
                              <button onClick={() => setCroFor({ id: i.id, patientId: i.patient!.id })} title="Compte rendu opératoire" className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary hover:bg-primary/10"><FileText className="h-4 w-4" />CRO</button>
                            )}
                            <button
                              onClick={async () => {
                                if (isExp && i.express_statut === "realise" && i.patient) {
                                  const { data: ex } = await supabase.from("interventions").select("id").eq("patient_id", i.patient.id).eq("date_operatoire", i.date_operatoire).is("deleted_at", null).order("created_at", { ascending: true }).limit(1).maybeSingle();
                                  if (ex?.id) navigate({ to: "/interventions/nouveau", search: { id: ex.id } });
                                  else navigate({ to: "/interventions/nouveau", search: { patient_id: i.patient.id, prog_id: i.id } });
                                } else if (isExp) {
                                  const { data } = await supabase
                                    .from("programmation_interventions")
                                    .select("id,patient_id,date_prevue,heure_prevue,type_intervention,chirurgien,salle,statut,commentaire,numero_vpa,numero_vpa_texte,date_vpa,responsable_vpa,note,diagnostic,indication,express,deleted_at,deletion_reason,patient:patients(id,prenom,nom,numero_dossier,ancien_numero_dossier,date_naissance,tranche_age)")
                                    .eq("id", i.id)
                                    .maybeSingle();
                                  if (data) { setExpressEdit(data as unknown as Prog); setExpressDialog(true); }
                                  else toast.error("Programmation Express introuvable");
                                } else {
                                  navigate({ to: "/interventions/nouveau", search: { id: i.id } });
                                }
                              }}
                              title={isExp && i.express_statut === "realise" ? "Remplir l'intervention et le CRO" : "Modifier"}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-primary hover:bg-primary/10"
                            ><Pencil className="h-4 w-4" /></button>
                            <button
                              onClick={() => askDelete(isExp ? "programmation_interventions" : "interventions", i.id, {
                                label: `${isExp ? "Programmation Express" : "Intervention"} du ${formatDate(i.date_operatoire)}${i.patient ? " — " + i.patient.prenom + " " + i.patient.nom : ""}`,
                                onDone: () => setReload((x) => x + 1),
                              })}
                              title="Supprimer"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-destructive hover:bg-destructive/10"
                            ><Trash2 className="h-4 w-4" /></button>
                          </div>
                        )}
                      </td>

                    </tr>
                  );
                }))}
              </tbody>
            </table>
            {!loading && <ListPagination {...pagination} />}
          </div>
        </>
      )}
      {groupCro && (
        <GroupedCroDialog interventionIds={groupCro.ids} patientId={groupCro.patientId} onClose={() => setGroupCro(null)} onOpenTemps={(id) => { const pid = groupCro.patientId; setGroupCro(null); setCroFor({ id, patientId: pid }); }} />
      )}
      {croFor && (
        <OperativeReportDialog open interventionId={croFor.id} patientId={croFor.patientId} onClose={() => setCroFor(null)} />
      )}

      {deleteDialog}

      {progDialog && <ProgrammerDialog initial={progEdit} prefill={progPrefill} onClose={() => { setProgDialog(false); setProgPrefill(null); }} onSaved={(d) => { setProgDialog(false); setProgPrefill(null); if (d) setFocusDate(`${d}|${Date.now()}`); setReload((x) => x + 1); }} />}
      {expressDialog && <ProgrammerExpressDialog initial={expressEdit} onClose={() => setExpressDialog(false)} onSaved={() => { setExpressDialog(false); setReload((x) => x + 1); }} />}
    </div>
  );
}

type PeriodMode = "jour" | "semaine" | "mois" | "custom";

function rangeForMode(mode: PeriodMode, anchor: string): { debut: string; fin: string } {
  const d = new Date(anchor + "T00:00:00");
  if (mode === "jour") return { debut: anchor, fin: anchor };
  if (mode === "semaine") {
    const day = (d.getDay() + 6) % 7; // lundi=0
    const start = new Date(d); start.setDate(d.getDate() - day);
    const end = new Date(start); end.setDate(start.getDate() + 6);
    return { debut: start.toISOString().slice(0, 10), fin: end.toISOString().slice(0, 10) };
  }
  if (mode === "mois") {
    const start = new Date(d.getFullYear(), d.getMonth(), 1);
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return { debut: start.toISOString().slice(0, 10), fin: end.toISOString().slice(0, 10) };
  }
  return { debut: anchor, fin: anchor };
}

function ProgrammeSection({ reload, focusDate, onReload, onEdit }: { reload: number; focusDate?: string | null; onReload: () => void; onEdit: (p: Prog) => void }) {
  const isSecretaire = useIsSecretaire();
  const today = new Date().toISOString().slice(0, 10);
  const [mode, setMode] = useState<PeriodMode>("semaine");
  const [anchor, setAnchor] = useState(today);
  const initial = rangeForMode("semaine", today);
  const [debut, setDebut] = useState(initial.debut);
  const [fin, setFin] = useState(initial.fin);
  const [statutF, setStatutF] = useState<string>("tous");
  const [filtreSup, setFiltreSup] = useState<"actifs" | "supprimes" | "tous">("actifs");
  const [allRows, setRows] = useState<Prog[]>([]);
  const [progQ, setProgQ] = useState("");
  const rows = useMemo(() => allRows.filter((r) => matchesQuery([r.patient?.prenom, r.patient?.nom, r.patient?.numero_dossier, r.patient?.ancien_numero_dossier, r.type_intervention, r.diagnostic, r.indication, r.chirurgien, r.salle, r.numero_vpa, r.numero_vpa_texte, r.responsable_vpa, r.commentaire, r.statut, r.date_prevue, formatDate(r.date_prevue)], progQ)), [allRows, progQ]);
  const [bloodSet, setBloodSet] = useState<Set<string>>(new Set());
  const [voir, setVoir] = useState<Prog | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const { ask: askDelete, dialog: deleteDialog } = useSoftDelete();

  useEffect(() => {
    if (!focusDate) return;
    setStatutF("tous"); setFiltreSup("actifs");
    setMode((m) => (m === "custom" ? "semaine" : m));
    setAnchor(focusDate.split("|")[0]);
  }, [focusDate]);

  useEffect(() => {
    if (mode === "custom") return;
    const r = rangeForMode(mode, anchor);
    setDebut(r.debut); setFin(r.fin);
  }, [mode, anchor]);

  useEffect(() => {
    (async () => {
      let req = supabase.from("programmation_interventions").select("id,patient_id,date_prevue,heure_prevue,type_intervention,chirurgien,salle,statut,commentaire,numero_vpa,numero_vpa_texte,date_vpa,responsable_vpa,note,diagnostic,indication,express,deleted_at,deletion_reason,patient:patients(id,prenom,nom,numero_dossier,ancien_numero_dossier,date_naissance,tranche_age)").order("date_prevue", { ascending: false }).order("heure_prevue", { ascending: false }).order("id");
      if (!progQ.trim()) req = req.gte("date_prevue", debut).lte("date_prevue", fin);
      if (statutF !== "tous") req = req.eq("statut", statutF as "programme" | "annule" | "reporte" | "realise" | "refuse");
      if (filtreSup === "actifs") req = req.is("deleted_at", null);
      if (filtreSup === "supprimes") req = req.not("deleted_at", "is", null);
      const { data, error } = await fetchAllRows((from, to) => req.range(from, to));
      if (error) { toast.error("Impossible de charger tout le programme opératoire"); return; }
      const list = (data ?? []) as unknown as Prog[];
      try {
        const numbers = await loadVpaNumbers(list.map((row) => row.patient_id));
        setRows(list.map((row) => ({ ...row, ...resolveVpaNumber(row, row.patient_id, row.date_prevue, null, numbers.programmes, numbers.vpas) })));
      } catch {
        setRows(list);
        toast.error("Impossible de récupérer les numéros de VPA ; veuillez actualiser la liste");
      }
      setSelected(new Set());
      // Alerte produits sanguins (depuis VPA validée)
      const pids = Array.from(new Set(list.map((r) => r.patient_id))).filter(Boolean);
      if (pids.length) {
        const { data: vpas } = await supabase
          .from("vpa_requests")
          .select("patient_id,besoin_produits_sanguins,decision")
          .in("patient_id", pids)
          .eq("besoin_produits_sanguins", true);
        setBloodSet(new Set((vpas ?? []).map((v: { patient_id: string }) => v.patient_id)));
        // Repli d'affichage : numéro et indication de la dernière VPA validée si la ligne n'en a pas.
        const { data: lastVpas } = await supabase
          .from("vpa_requests")
          .select("patient_id,numero_vpa,date_validation_vpa,observations_chirurgien,created_at")
          .in("patient_id", pids)
          .eq("decision", "validee")
          .is("deleted_at", null)
          .order("date_validation_vpa", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: false });
        const m = new Map<string, { numero_vpa: number | null; date: string | null; indication: string | null }>();
        for (const v of (lastVpas ?? []) as { patient_id: string; numero_vpa: number | null; date_validation_vpa: string | null; observations_chirurgien: string | null }[]) {
          if (!m.has(v.patient_id)) m.set(v.patient_id, { numero_vpa: v.numero_vpa, date: v.date_validation_vpa, indication: v.observations_chirurgien?.trim() || null });
        }
        setVpaFallback(m);
      } else {
        setBloodSet(new Set());
        setVpaFallback(new Map());
      }
    })();
  }, [debut, fin, statutF, filtreSup, reload, progQ]);
  const pagination = useListPagination(rows, JSON.stringify([debut, fin, statutF, filtreSup, progQ]));
  const [vpaFallback, setVpaFallback] = useState<Map<string, { numero_vpa: number | null; date: string | null; indication: string | null }>>(new Map());

  const annuler = async (p: Prog) => {
    const motif = window.prompt("Motif d'annulation :", p.commentaire ?? "");
    if (motif === null) return;
    if (!motif.trim()) return toast.error("Motif requis");
    const note = `[Annulation] ${motif.trim()}${p.note ? `\n${p.note}` : ""}`;
    const { error } = await supabase.from("programmation_interventions").update({ statut: "annule", note }).eq("id", p.id);
    if (error) return toast.error(error.message);
    toast.success("Annulé"); onReload();
  };
  const reprogrammer = async (p: Prog) => {
    const newDate = window.prompt("Nouvelle date (AAAA-MM-JJ) :", p.date_prevue);
    if (!newDate) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return toast.error("Format invalide");
    const newHeure = window.prompt("Nouvelle heure (HH:MM) — vide pour aucune :", p.heure_prevue?.slice(0, 5) ?? "");
    if (newHeure === null) return;
    const motif = window.prompt("Motif du report :", "");
    if (motif === null) return;
    const note = `[Report → ${newDate}${newHeure ? ` ${newHeure}` : ""}] ${motif.trim()}${p.note ? `\n${p.note}` : ""}`;
    const { error } = await supabase.from("programmation_interventions").update({ date_prevue: newDate, heure_prevue: newHeure || null, statut: "reporte", note }).eq("id", p.id);
    if (error) return toast.error(error.message);
    toast.success("Reporté"); onReload();
  };
  const marquerRealise = async (p: Prog) => {
    const motif = window.prompt("Motif / observation (marquer effectué) :", "");
    if (motif === null) return;
    if (!motif.trim()) return toast.error("Motif requis");
    const note = `[Effectué] ${motif.trim()}${p.note ? `\n${p.note}` : ""}`;
    const { error } = await supabase.from("programmation_interventions").update({ statut: "realise", note }).eq("id", p.id);
    if (error) return toast.error(error.message);
    toast.success("Marqué effectué"); onReload();
  };

  const computeStatut = (p: Prog) => {
    if (p.statut === "realise" || p.statut === "annule") return p.statut;
    if (p.date_prevue < today) return "en_retard";
    return p.statut;
  };

  const pdfMass = (which: Prog[], titreExtra = "") => {
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(14); doc.text("Programme opératoire — CHIRPED", 14, 15);
    doc.setFontSize(10); doc.text(`Période : ${formatDate(debut)} → ${formatDate(fin)}${titreExtra ? ` — ${titreExtra}` : ""}`, 14, 22);
    const bloodCount = which.filter((r) => bloodSet.has(r.patient_id)).length;
    if (bloodCount > 0) {
      doc.setFontSize(10); doc.setTextColor(200, 0, 0);
      doc.text(`ALERTE SANG : ${bloodCount} patient(s) nécessitant des produits sanguins`, 14, 27);
      doc.setTextColor(0, 0, 0);
    }
    autoTable(doc, {
      startY: bloodCount > 0 ? 32 : 28,
      head: [["Date", "Heure", "Statut", "Sang", "Âge", "Patient", "N° VPA", "Diagnostic", "Indication", "Observation"]],
      body: which.map((r) => [
        formatDate(r.date_prevue),
        r.heure_prevue?.slice(0, 5) ?? "",
        statutLabel(computeStatut(r)),
        bloodSet.has(r.patient_id) ? "SANG" : "",
        ageDisplay(r.patient),
        r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "",
        r.numero_vpa_texte ? r.numero_vpa_texte : (r.numero_vpa != null ? `N°${r.numero_vpa}${r.date_vpa ? ` ${formatDate(r.date_vpa)}` : ""}` : ""),
        r.diagnostic ?? "",
        r.indication ?? "",
        r.commentaire ?? "",
      ]),
      styles: { fontSize: 9 }, headStyles: { fillColor: [30, 64, 175] },
      didParseCell: (data) => {
        if (data.section === "body" && data.column.index === 3 && data.cell.raw === "SANG") {
          data.cell.styles.fillColor = [220, 38, 38];
          data.cell.styles.textColor = [255, 255, 255];
          data.cell.styles.fontStyle = "bold";
          data.cell.styles.halign = "center";
        }
      },
    });
    doc.save(`programme_operatoire_${debut}_${fin}.pdf`);
  };

  const pdfIndividuel = (p: Prog) => {
    const doc = new jsPDF();
    doc.setFontSize(14); doc.text("Programme opératoire — Fiche individuelle", 14, 15);
    const lines: [string, string][] = [
      ["Patient", p.patient ? `${p.patient.prenom} ${p.patient.nom}` : "—"],
      ["Âge", ageDisplay(p.patient)],
      ["N° dossier", p.patient?.numero_dossier ?? "—"],
      ["Ancien n°", p.patient?.ancien_numero_dossier ?? "—"],
      ["Date", `${formatDate(p.date_prevue)}${p.heure_prevue ? ` à ${p.heure_prevue.slice(0,5)}` : ""}`],
      ["Type", p.type_intervention],
      ["Diagnostic", p.diagnostic ?? "—"],
      ["Indication", p.indication ?? "—"],
      ["Chirurgien", p.chirurgien ?? "—"],
      ["Salle", p.salle ?? "—"],
      ["VPA", p.numero_vpa_texte ? p.numero_vpa_texte : (p.numero_vpa != null ? `N° ${p.numero_vpa} · ${p.date_vpa ? formatDate(p.date_vpa) : ""} · ${p.responsable_vpa ?? ""}` : "—")],
      ["Commentaire", p.commentaire ?? "—"],
      ["Statut", statutLabel(computeStatut(p))],
    ];
    autoTable(doc, { startY: 22, head: [["Champ", "Valeur"]], body: lines, styles: { fontSize: 10 }, headStyles: { fillColor: [30, 64, 175] } });
    doc.save(`programme_${p.patient?.numero_dossier ?? p.id}.pdf`);
  };

  const toggleAll = (checked: boolean) => setSelected(checked ? new Set(pagination.rows.filter((r) => !r.deleted_at).map((r) => r.id)) : new Set());
  const toggleOne = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const selectedRows = rows.filter((r) => selected.has(r.id));

  return (
    <div className="space-y-3">
      <SmartSearch value={progQ} onSubmit={setProgQ} placeholder="Rechercher : patient, n° dossier, intervention, diagnostic, chirurgien, salle, VPA…" resultsCount={progQ.trim() ? rows.length : undefined} totalCount={allRows.length} />
      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4">
        <div className="flex rounded-md border bg-background overflow-hidden">
          {(["jour", "semaine", "mois", "custom"] as PeriodMode[]).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={`px-3 py-2 text-sm ${mode === m ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`}>
              {m === "jour" ? "Jour" : m === "semaine" ? "Semaine" : m === "mois" ? "Mois" : "Personnalisé"}
            </button>
          ))}
        </div>
        {mode !== "custom" ? (
          <label className="block"><span className="mb-1 block text-xs font-medium">Référence</span><input type="date" value={anchor} onChange={(e) => setAnchor(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
        ) : (
          <>
            <label className="block"><span className="mb-1 block text-xs font-medium">Du</span><input type="date" value={debut} onChange={(e) => setDebut(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium">Au</span><input type="date" value={fin} onChange={(e) => setFin(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
          </>
        )}
        <label className="block"><span className="mb-1 block text-xs font-medium">Statut</span>
          <SearchableSelect value={statutF} onChange={(e) => setStatutF(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="tous">Tous</option><option value="programme">Programmé</option><option value="reporte">Reporté</option><option value="annule">Annulé</option><option value="realise">Opéré / Réalisé</option><option value="refuse">Refusé</option>
          </SearchableSelect>
        </label>
        <div className="text-xs text-muted-foreground">Période : <b>{formatDate(debut)}</b> → <b>{formatDate(fin)}</b></div>
        <div className="ml-auto flex gap-2">
          {selected.size > 0 && <button onClick={() => pdfMass(selectedRows, `${selected.size} sélectionné(s)`)} className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent"><Printer className="h-4 w-4" />PDF sélection ({selected.size})</button>}
          <button onClick={() => pdfMass(rows)} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Download className="h-4 w-4" />PDF en masse</button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-lg border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-2 py-3"><input type="checkbox" aria-label="Sélectionner cette page" checked={pagination.rows.some((r) => !r.deleted_at) && pagination.rows.filter((r) => !r.deleted_at).every((r) => selected.has(r.id))} onChange={(e) => toggleAll(e.target.checked)} /></th>
              <th className="px-3 py-3">Date</th>
              <th className="px-3 py-3">Heure</th>
              <th className="px-3 py-3">Patient</th>
              <th className="px-3 py-3">Âge</th>
              <th className="px-3 py-3">N° dossier</th>
              <th className="px-3 py-3">Diagnostic</th>
              <th className="px-3 py-3">Indication</th>
              <th className="px-3 py-3">Type</th>
              <th className="px-3 py-3">Salle</th>
              <th className="px-3 py-3">VPA</th>
              <th className="px-3 py-3">Chirurgien</th>
              <th className="px-3 py-3">Commentaire</th>
              <th className="px-3 py-3">Statut</th>
              <th className="px-3 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.length === 0 && <tr><td colSpan={15} className="p-8 text-center text-muted-foreground">Aucune intervention programmée sur cette période.</td></tr>}
            {pagination.rows.map((r) => {
              const st = computeStatut(r);
              const isDeleted = !!r.deleted_at;
              return (
                <tr key={r.id} className={`hover:bg-accent/40 ${r.statut === "annule" || isDeleted ? "opacity-60" : ""}`}>
                  <td className="px-2 py-3"><input type="checkbox" checked={selected.has(r.id)} onChange={() => toggleOne(r.id)} disabled={isDeleted} /></td>
                  <td className="px-3 py-3 whitespace-nowrap">{formatDate(r.date_prevue)}</td>
                  <td className="px-3 py-3 font-mono text-xs">{r.heure_prevue?.slice(0, 5) ?? "—"}</td>
                  <td className="px-3 py-3">{r.patient ? (<><div className="flex items-center gap-1.5">{isSecretaire || isDeleted ? (<span className="font-medium">{r.patient.prenom} {r.patient.nom}</span>) : (<Link to="/patients/$id" params={{ id: r.patient.id }} className="font-medium text-primary hover:underline">{r.patient.prenom} {r.patient.nom}</Link>)}{r.express && (<span title="Programmation Express" className="inline-flex items-center rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700"><Zap className="h-3 w-3" /></span>)}{bloodSet.has(r.patient_id) && (<span title="Besoin de produits sanguins — ne pas oublier le sang" className="inline-flex animate-pulse items-center rounded-full bg-red-600/10 px-1.5 py-0.5 text-red-600"><Droplet className="h-3.5 w-3.5 fill-red-600" /></span>)}</div>{r.patient.ancien_numero_dossier && <div className="text-xs text-muted-foreground">ancien : {r.patient.ancien_numero_dossier}</div>}</>) : "—"}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{ageDisplay(r.patient)}</td>
                  <td className="px-3 py-3 font-mono text-xs">{r.patient?.numero_dossier ?? "—"}</td>
                  <td className="px-3 py-3 max-w-[180px] truncate" title={r.diagnostic ?? ""}>{r.diagnostic ?? "—"}</td>
                  {(() => { const ind = r.indication?.trim() || vpaFallback.get(r.patient_id)?.indication || ""; return <td className="px-3 py-3 max-w-[180px] whitespace-normal" title={ind}><span className="line-clamp-2">{ind || "—"}</span></td>; })()}
                  <td className="px-3 py-3">{r.type_intervention === "À définir" ? <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700">À définir</span> : r.type_intervention}</td>
                  <td className="px-3 py-3 text-muted-foreground">{r.salle ?? "—"}</td>
                  <td className="px-3 py-3 whitespace-nowrap text-xs">{r.numero_vpa_texte ? <span className="font-mono">{r.numero_vpa_texte}</span> : r.numero_vpa != null ? <span>N°{r.numero_vpa}{r.date_vpa && <span className="text-muted-foreground"> · {formatDate(r.date_vpa)}</span>}</span> : !isDeleted && r.statut !== "realise" && r.statut !== "annule" ? <button type="button" onClick={() => onEdit(r)} title="Aucun numéro VPA enregistré pour ce patient : cliquer pour le saisir" className="rounded-full bg-amber-500/10 px-2 py-0.5 font-medium text-amber-700 hover:bg-amber-500/20">+ Saisir N° VPA</button> : <span className="text-muted-foreground">Non renseigné</span>}</td>
                  <td className="px-3 py-3 text-muted-foreground">{r.chirurgien ?? "—"}</td>
                  <td className="px-3 py-3 max-w-[180px] whitespace-normal" title={r.commentaire ?? ""}><span className="line-clamp-2">{r.commentaire?.trim() || "—"}</span></td>
                  <td className="px-3 py-3">{isDeleted ? <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-xs font-medium text-rose-700" title={r.deletion_reason ?? ""}>Supprimé</span> : <StatutBadge s={st} />}</td>
                  <td className="px-3 py-3">
                    <div className="flex justify-end gap-1">
                      {!isDeleted && <button onClick={() => setVoir(r)} title="Voir" className="rounded p-1 hover:bg-accent"><Eye className="h-4 w-4" /></button>}
                      {!isDeleted && <button onClick={() => pdfIndividuel(r)} title="PDF individuel" className="rounded p-1 hover:bg-accent"><Printer className="h-4 w-4" /></button>}
                      {!isDeleted && r.statut !== "realise" && r.statut !== "annule" && <button onClick={() => onEdit(r)} title="Modifier" className="rounded p-1 hover:bg-accent"><Pencil className="h-4 w-4" /></button>}
                      {!isDeleted && r.statut !== "realise" && r.statut !== "annule" && <button onClick={() => reprogrammer(r)} title="Reprogrammer" className="rounded p-1 hover:bg-accent text-amber-600"><CalendarPlus className="h-4 w-4" /></button>}
                      {!isDeleted && r.statut !== "realise" && r.statut !== "annule" && !isSecretaire && <button onClick={() => marquerRealise(r)} title="Marquer effectué" className="rounded p-1 hover:bg-accent text-success"><Check className="h-4 w-4" /></button>}
                      {!isDeleted && r.statut !== "annule" && r.statut !== "realise" && !isSecretaire && <button onClick={() => annuler(r)} title="Annuler" className="rounded p-1 hover:bg-accent text-destructive"><X className="h-4 w-4" /></button>}
                      {!isDeleted && !isSecretaire && (
                        <button
                          onClick={() => askDelete("programmation_interventions", r.id, {
                            label: `Programmation du ${formatDate(r.date_prevue)}${r.patient ? " — " + r.patient.prenom + " " + r.patient.nom : ""}`,
                            onDone: () => onReload(),
                          })}
                          title="Supprimer"
                          className="rounded p-1 hover:bg-accent text-destructive"
                        ><Trash2 className="h-4 w-4" /></button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <ListPagination {...pagination} />
      </div>
      {voir && (
        <Dialog open onOpenChange={(o) => !o && setVoir(null)}>
          <DialogContent>
            <DialogHeader><DialogTitle>Détail de la programmation</DialogTitle></DialogHeader>
            <div className="space-y-2 text-sm">
              <div><b>Patient :</b> {voir.patient?.prenom} {voir.patient?.nom} ({voir.patient?.numero_dossier}){voir.patient?.ancien_numero_dossier && <span className="text-muted-foreground"> · ancien {voir.patient.ancien_numero_dossier}</span>}</div>
              <div><b>Âge :</b> {ageDisplay(voir.patient)}</div>
              <div><b>Date :</b> {formatDate(voir.date_prevue)} {voir.heure_prevue ? `à ${voir.heure_prevue.slice(0, 5)}` : ""}</div>
              <div><b>Type :</b> {voir.type_intervention}</div>
              <div><b>Diagnostic :</b> {voir.diagnostic ?? "—"}</div>
              <div><b>Indication :</b> {voir.indication ?? "—"}</div>
              <div><b>Chirurgien :</b> {voir.chirurgien ?? "—"}</div>
              <div><b>Salle :</b> {voir.salle ?? "—"}</div>
              <div><b>Statut :</b> <StatutBadge s={computeStatut(voir)} /></div>
              {(voir.numero_vpa != null || voir.numero_vpa_texte || voir.date_vpa || voir.responsable_vpa) && (
                <div className="rounded-md bg-secondary/40 p-2">
                  <b>VPA :</b> N° {voir.numero_vpa_texte || voir.numero_vpa || "—"} · {voir.date_vpa ? formatDate(voir.date_vpa) : "—"} · {voir.responsable_vpa ?? "—"}
                </div>
              )}
              {voir.commentaire && <div><b>Commentaire :</b> {voir.commentaire}</div>}
              {voir.note && <div><b>Note :</b> {voir.note}</div>}
            </div>
            <DialogFooter>
              <button onClick={() => pdfIndividuel(voir)} className="inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm hover:bg-accent"><Printer className="h-4 w-4" />Imprimer</button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {deleteDialog}
    </div>
  );
}

const STATUT_LABELS: Record<string, string> = { programme: "Programmé", reporte: "Reporté", annule: "Annulé", realise: "Opéré", refuse: "Refusé", en_retard: "En retard" };
function statutLabel(s: string) { return STATUT_LABELS[s] ?? s; }

function StatutBadge({ s }: { s: string }) {
  const map: Record<string, string> = {
    programme: "bg-primary/15 text-primary", reporte: "bg-amber-500/15 text-amber-700", annule: "bg-muted text-muted-foreground", realise: "bg-success/15 text-success", refuse: "bg-rose-500/15 text-rose-700", en_retard: "bg-destructive/15 text-destructive",
  };
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${map[s] ?? ""}`}>{statutLabel(s)}</span>;
}

function ProgrammerDialog({ initial, prefill, onClose, onSaved }: { initial: Prog | null; prefill?: { patientId?: string; diagnostic?: string; indication?: string } | null; onClose: () => void; onSaved: (date?: string) => void }) {
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [addPatientMode, setAddPatientMode] = useState(false);
  const [date, setDate] = useState(initial?.date_prevue ?? new Date().toISOString().slice(0, 10));
  const [heure, setHeure] = useState(initial?.heure_prevue?.slice(0, 5) ?? "");
  const [type, setType] = useState(initial?.type_intervention ?? "");
  const [diagnostic, setDiagnostic] = useState(initial?.diagnostic ?? prefill?.diagnostic ?? "");
  const [indication, setIndication] = useState(initial?.indication ?? prefill?.indication ?? "");
  const [chirurgien, setChirurgien] = useState(initial?.chirurgien ?? "");
  const [salle, setSalle] = useState(initial?.salle ?? "");
  const [commentaire, setCommentaire] = useState(initial?.commentaire ?? "");
  const [numeroVpa, setNumeroVpa] = useState<string>(initial?.numero_vpa_texte?.trim() || (initial?.numero_vpa != null ? String(initial.numero_vpa) : ""));
  const [dateVpa, setDateVpa] = useState(initial?.date_vpa ?? "");
  const [responsableVpa, setResponsableVpa] = useState(initial?.responsable_vpa ?? "");
  const [types, setTypes] = useState<string[]>([]);
  const [typeOpen, setTypeOpen] = useState(false);
  const [typeQ, setTypeQ] = useState("");
  const [saving, setSaving] = useState(false);
  const [prefilled, setPrefilled] = useState({ numero: false, date: false, responsable: false, diagnostic: false, indication: false });
  const typeRef = useRef<HTMLDivElement>(null);

  const splitTypes = (s: string) => s.split(/\s*[,;]\s*/).map((x) => x.trim()).filter(Boolean);
  const selectedTypes = useMemo(() => Array.from(new Set(splitTypes(type))), [type]);
  const setSelectedTypes = (arr: string[]) => setType(Array.from(new Set(arr)).join(", "));

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("types_interventions").select("nom").order("nom");
      setTypes((data ?? []).map((d) => d.nom));
    })();
    // Tous les patients sont proposés, même ceux ayant une VPA en attente de décision
    (async () => {
      const loadPatientId = initial?.patient_id ?? prefill?.patientId;
      if (loadPatientId) {
        const { data: p } = await supabase.from("patients").select(PATIENT_PICKER_COLUMNS).eq("id", loadPatientId).maybeSingle();
        if (p) setPatient(p as PickedPatient);
      }
    })();
  }, [initial, prefill]);

  // Auto-remplissage depuis la VPA validée la plus récente lorsqu'un patient est choisi.
  useEffect(() => {
    if (initial) return;
    let cancelled = false;
    setDiagnostic(prefill?.diagnostic ?? "");
    setIndication(prefill?.indication ?? "");
    setType("");
    setNumeroVpa("");
    setDateVpa("");
    setResponsableVpa("");
    setPrefilled({ numero: false, date: false, responsable: false, diagnostic: false, indication: false });
    if (!patient) return () => { cancelled = true; };
    (async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase.from("vpa_requests") as any)
        .select("id,numero_vpa,numero_vpa_libre,date_validation_vpa,diagnostic,intervention_prevue,observations_chirurgien,anesthesiste_nom,date_realisation_vpa,rdv_date,created_at")
        .eq("patient_id", patient.id)
        .is("deleted_at", null)
        .order("numero_vpa", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (cancelled) return;
      if (!data?.diagnostic && !prefill?.diagnostic) {
        const { data: cs } = await supabase.from("consultations").select("diagnostic_principal").eq("patient_id", patient.id).is("deleted_at", null).not("diagnostic_principal", "is", null).order("date_consultation", { ascending: false }).limit(1).maybeSingle();
        const d = cs?.diagnostic_principal?.trim();
        if (!cancelled && d) { setDiagnostic((current) => current.trim() ? current : d); setPrefilled((p) => ({ ...p, diagnostic: true })); }
      }
      const marks = { numero: false, date: false, responsable: false, diagnostic: false, indication: false };
      let diagSet = prefill?.diagnostic ?? "";
      if (diagSet) marks.diagnostic = true;
      if (data) {
        const diag = data.diagnostic ?? "";
        if (diag) { setDiagnostic((current) => current.trim() ? current : diag); diagSet = diag; marks.diagnostic = true; }
        const indicationVpa = String(data.observations_chirurgien ?? "").trim() || prefill?.indication || "";
        if (indicationVpa) { setIndication((current) => current.trim() ? current : indicationVpa); marks.indication = true; }
        const interv = splitTypes(String(data.intervention_prevue ?? ""));
        if (interv.length) setType((current) => current.trim() ? current : interv.join(", "));
        const resp = data.anesthesiste_nom ?? "";
        if (resp) { setResponsableVpa((current) => current.trim() ? current : resp); marks.responsable = true; }
        const dvpa = data.date_validation_vpa || data.date_realisation_vpa || data.rdv_date || "";
        if (dvpa) { setDateVpa((current) => current.trim() ? current : dvpa); marks.date = true; }
      } else if (prefill?.indication) {
        marks.indication = true;
      }

      // Fallback : dernière consultation si diagnostic toujours vide.
      if (!diagSet) {
        const { data: lastC } = await supabase
          .from("consultations")
          .select("diagnostic_principal")
          .eq("patient_id", patient.id)
          .is("deleted_at", null)
          .not("diagnostic_principal", "is", null)
          .order("date_consultation", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (cancelled) return;
        if (lastC?.diagnostic_principal) {
          setDiagnostic((current) => current.trim() ? current : (lastC.diagnostic_principal || ""));
          marks.diagnostic = true;
        }
      }
      try {
        const numbers = await loadVpaNumbers([patient.id]);
        const resolved = resolveVpaNumber({}, patient.id, date, null, numbers.programmes, numbers.vpas);
        const num = resolved.numero_vpa_texte || (resolved.numero_vpa != null ? String(resolved.numero_vpa) : "");
        if (!cancelled && num) { setNumeroVpa(current => current.trim() ? current : num); marks.numero = true; }
      } catch {
        if (!cancelled) toast.error("Impossible de récupérer le numéro VPA du patient");
      }
      if (!cancelled) setPrefilled(marks);
    })();
    return () => { cancelled = true; };
  }, [patient, initial, prefill]);


  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (typeRef.current && !typeRef.current.contains(e.target as Node)) setTypeOpen(false); };
    document.addEventListener("mousedown", onDoc); return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const filteredTypes = useMemo(() => {
    const q = typeQ.trim().toLowerCase();
    const base = q ? types.filter((t) => t.toLowerCase().includes(q)) : types;
    return base.filter((t) => !selectedTypes.includes(t));
  }, [types, typeQ, selectedTypes]);
  const canAddType = !!typeQ.trim() && !types.some((t) => t.toLowerCase() === typeQ.trim().toLowerCase());

  const toggleType = (nom: string) => {
    if (selectedTypes.includes(nom)) setSelectedTypes(selectedTypes.filter((t) => t !== nom));
    else setSelectedTypes([...selectedTypes, nom]);
  };
  const removeType = (nom: string) => setSelectedTypes(selectedTypes.filter((t) => t !== nom));
  const ajouterType = async () => {
    const nom = typeQ.trim(); if (!nom) return;
    if (!types.some((t) => t.toLowerCase() === nom.toLowerCase())) {
      const { error } = await supabase.from("types_interventions").insert({ nom });
      if (error && !error.message.includes("duplicate")) return toast.error(error.message);
      setTypes((t) => [...t, nom].sort((a, b) => a.localeCompare(b)));
    }
    if (!selectedTypes.includes(nom)) setSelectedTypes([...selectedTypes, nom]);
    setTypeQ(""); setTypeOpen(false);
  };

  const save = async () => {
    if (!patient) return toast.error("Sélectionnez un patient");
    if (selectedTypes.length === 0) return toast.error("Indiquez au moins un type d'intervention");
    setSaving(true);
    const payload = {
      patient_id: patient.id, date_prevue: date, heure_prevue: heure || null,
      type_intervention: selectedTypes.join(", "), chirurgien: chirurgien || null, salle: salle || null,
      commentaire: commentaire || null,
      diagnostic: diagnostic.trim() || null,
      indication: indication.trim() || null,
      ...programmeVpaFields(numeroVpa),
      date_vpa: dateVpa || null,
      responsable_vpa: responsableVpa.trim() || null,
    };
    let error;
    if (initial) ({ error } = await supabase.from("programmation_interventions").update(payload).eq("id", initial.id));
    else {
      const { data: u } = await supabase.auth.getUser();
      ({ error } = await supabase.from("programmation_interventions").insert({ ...payload, created_by: u.user?.id }));
      if (!error && payload.patient_id) await markWaitingProgrammed(payload.patient_id);
    }
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(initial ? "Modifié" : "Programmé — ajouté au programme opératoire"); onSaved(date);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{initial ? "Modifier la programmation" : "Programmer une intervention"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          {!addPatientMode ? (
            <>
              <PatientPicker value={patient} onChange={setPatient} programmingOnly={!initial} />
            </>
          ) : (
            <NouveauPatientInline
              onCancel={() => setAddPatientMode(false)}
              onCreated={(p) => { setPatient(p); setAddPatientMode(false); }}
            />
          )}
          <div>
            <PathologieCombobox label="Diagnostic" value={diagnostic} onChange={(v) => { setDiagnostic(v); setPrefilled((p) => ({ ...p, diagnostic: false })); }} placeholder="Choisir dans la liste ou ajouter un diagnostic…" />
            {prefilled.diagnostic && <span className="mt-1 block text-xs text-muted-foreground">Pré-rempli depuis le dossier du patient</span>}
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium">Indication opératoire</span>
            <textarea value={indication} onChange={(e) => { setIndication(e.target.value); setPrefilled((p) => ({ ...p, indication: false })); }} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            {prefilled.indication && <span className="mt-1 block text-xs text-muted-foreground">Pré-remplie depuis les informations déjà enregistrées</span>}
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="mb-1 block text-xs font-medium">Date *</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium">Heure</span><input type="time" value={heure} onChange={(e) => setHeure(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          </div>
          <div ref={typeRef}>
            <span className="mb-1 block text-xs font-medium">Type d'intervention *</span>
            {selectedTypes.length > 0 && (
              <div className="mb-1.5 flex flex-wrap gap-1">
                {selectedTypes.map((t) => (
                  <span key={t} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                    {t}
                    <button type="button" onClick={() => removeType(t)} className="hover:text-destructive"><X className="h-3 w-3" /></button>
                  </span>
                ))}
              </div>
            )}
            <div className="rounded-md border bg-background">
              <input
                value={typeQ}
                onChange={(e) => { setTypeQ(e.target.value); setTypeOpen(true); }}
                onFocus={() => setTypeOpen(true)}
                onKeyDown={(e) => { if (e.key === "Enter" && canAddType) { e.preventDefault(); void ajouterType(); } }}
                placeholder="Rechercher ou ajouter un type…"
                className="w-full bg-transparent px-3 py-2 text-sm outline-none"
              />
              {typeOpen && (
                <div className="max-h-48 overflow-y-auto border-t">
                  {filteredTypes.map((t) => (<button type="button" key={t} onClick={() => { toggleType(t); setTypeQ(""); }} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-accent">{t}</button>))}
                  {filteredTypes.length === 0 && !canAddType && <div className="px-3 py-2 text-xs text-muted-foreground">Aucun résultat.</div>}
                  {canAddType && <button type="button" onClick={() => void ajouterType()} className="block w-full px-3 py-2 text-left text-sm text-primary hover:bg-accent">+ Ajouter « {typeQ.trim()} »</button>}
                </div>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><span className="mb-1 block text-xs font-medium">Chirurgien</span><SharedLabelSelect scope="chirurgien" value={chirurgien} onChange={setChirurgien} options={CHIRURGIENS.map((c) => ({ id: c, libelle: c }))} /></div>
            <label className="block"><span className="mb-1 block text-xs font-medium">Salle</span><input value={salle} onChange={(e) => setSalle(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          </div>
          <div className="rounded-md border bg-secondary/30 p-3">
            <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Visite pré-anesthésique (VPA)</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium">N° VPA</span>
                <input aria-label="N° VPA" value={numeroVpa} onChange={(e) => { setNumeroVpa(e.target.value); setPrefilled((p) => ({ ...p, numero: false })); }} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
                {prefilled.numero && <span className="mt-1 block text-[10px] text-muted-foreground">Pré-rempli</span>}
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium">Date VPA</span>
                <input type="date" value={dateVpa} onChange={(e) => { setDateVpa(e.target.value); setPrefilled((p) => ({ ...p, date: false })); }} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
                {prefilled.date && <span className="mt-1 block text-[10px] text-muted-foreground">Pré-rempli</span>}
              </label>
              <div className="block">
                <SharedLabelSelect scope="responsable_vpa" label="Responsable VPA" value={responsableVpa} onChange={(v) => { setResponsableVpa(v); setPrefilled((p) => ({ ...p, responsable: false })); }} options={RESPONSABLES_VPA.map(c => ({ id: c, libelle: c }))} />
                {prefilled.responsable && <span className="mt-1 block text-[10px] text-muted-foreground">Pré-rempli</span>}
              </div>
            </div>
          </div>

          <label className="block"><span className="mb-1 block text-xs font-medium">Commentaire</span><textarea value={commentaire} onChange={(e) => setCommentaire(e.target.value)} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
        </div>
        <DialogFooter>
          <button onClick={onClose} className="rounded-md border px-4 py-2 text-sm">Annuler</button>
          <button onClick={save} disabled={saving} className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-60">{saving ? "…" : initial ? "Enregistrer" : "Programmer"}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NouveauPatientInline({ onCancel, onCreated }: { onCancel: () => void; onCreated: (p: PickedPatient) => void }) {
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [sexe, setSexe] = useState<"M" | "F" | "I" | "">("");
  const [dateNaissance, setDateNaissance] = useState("");
  const [trancheAge, setTrancheAge] = useState("");
  const [telephoneParent, setTelephoneParent] = useState("");
  const [ancien, setAncien] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!prenom.trim() || !nom.trim()) return toast.error("Prénom et nom requis");
    if (!sexe) return toast.error("Sexe requis");
    if (!dateNaissance && !trancheAge) return toast.error("Indiquez la date de naissance ou la tranche d'âge");
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const { data, error } = await supabase.from("patients").insert({
      prenom: prenom.trim(), nom: nom.trim(), sexe,
      date_naissance: dateNaissance || null,
      tranche_age: dateNaissance ? null : (trancheAge || null),
      telephone_parent: telephoneParent.trim() || null,
      ancien_numero_dossier: ancien.trim() || null,
      created_by: u.user?.id,
    }).select("id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent,sexe,date_naissance,tranche_age").maybeSingle();
    setSaving(false);
    if (error || !data) return toast.error(error?.message ?? "Erreur");
    toast.success("Patient créé");
    onCreated(data as PickedPatient);
  };

  return (
    <div className="rounded-md border bg-secondary/30 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div className="text-xs font-semibold uppercase text-muted-foreground">Nouveau patient</div>
        <button type="button" onClick={onCancel} className="text-xs text-muted-foreground hover:text-foreground">Annuler</button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block"><span className="mb-1 block text-xs">Prénom *</span><input value={prenom} onChange={(e) => setPrenom(e.target.value)} className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs">Nom *</span><input value={nom} onChange={(e) => setNom(e.target.value)} className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs">Sexe *</span>
          <SearchableSelect value={sexe} onChange={(e) => setSexe(e.target.value as "M" | "F" | "I" | "")} className="w-full rounded-md border bg-background px-2 py-1.5 text-sm">
            <option value="">—</option><option value="M">Masculin</option><option value="F">Féminin</option><option value="I">Indéterminé</option>
          </SearchableSelect>
        </label>
        <label className="block"><span className="mb-1 block text-xs">Date de naissance</span><input type="date" value={dateNaissance} onChange={(e) => setDateNaissance(e.target.value)} className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" /></label>
        {!dateNaissance && (
          <label className="block col-span-2"><span className="mb-1 block text-xs">Tranche d'âge (si date inconnue)</span>
            <SearchableSelect value={trancheAge} onChange={(e) => setTrancheAge(e.target.value)} className="w-full rounded-md border bg-background px-2 py-1.5 text-sm">
              <option value="">—</option>
              <option value="0_28j">0 – 28 jours</option>
              <option value="29j_35m">29 j – 35 mois</option>
              <option value="3_6a">3 – 6 ans</option>
              <option value="7_11a">7 – 11 ans</option>
              <option value="12_15a">12 – 15 ans</option>
              <option value="inconnu">Inconnu</option>
            </SearchableSelect>
          </label>
        )}
        <label className="block"><span className="mb-1 block text-xs">Téléphone parent</span><input value={telephoneParent} onChange={(e) => setTelephoneParent(e.target.value)} className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs">Ancien n° dossier</span><input value={ancien} onChange={(e) => setAncien(e.target.value)} className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" /></label>
      </div>
      <div className="flex justify-end">
        <button type="button" onClick={save} disabled={saving} className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground disabled:opacity-60">{saving ? "…" : "Créer le patient"}</button>
      </div>
    </div>
  );
}

function ProgrammerExpressDialog({ initial, onClose, onSaved }: { initial: Prog | null; onClose: () => void; onSaved: () => void }) {
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [addPatientMode, setAddPatientMode] = useState(false);
  const [date, setDate] = useState(initial?.date_prevue ?? new Date().toISOString().slice(0, 10));
  const [heure, setHeure] = useState(initial?.heure_prevue?.slice(0, 5) ?? "");
  const [diagnostics, setDiagnostics] = useState<Pathologie[]>([]);
  const [diagnosticText, setDiagnosticText] = useState(initial?.diagnostic ?? "");
  const [numeroVpa, setNumeroVpa] = useState(initial?.numero_vpa_texte ?? "");
  const [statut, setStatut] = useState<"realise" | "refuse">(initial?.statut === "refuse" ? "refuse" : "realise");
  const [indication, setIndication] = useState(initial?.indication ?? "");
  const [observation, setObservation] = useState(initial?.commentaire ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!initial) return;
    (async () => {
      if (initial.patient_id) {
        const { data } = await supabase.from("patients").select(PATIENT_PICKER_COLUMNS).eq("id", initial.patient_id).maybeSingle();
        if (data) setPatient(data as unknown as PickedPatient);
      }
    })();
  }, [initial]);

  // Sync diagnostic text from picker selection
  useEffect(() => {
    if (diagnostics.length > 0) setDiagnosticText(diagnostics.map((d) => d.nom).join(", "));
  }, [diagnostics]);

  const submit = async () => {
    if (!patient) return toast.error("Sélectionnez un patient");
    if (!diagnosticText.trim()) return toast.error("Diagnostic requis");
    if (!date) return toast.error("Date requise");
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const payload = {
      patient_id: patient.id,
      date_prevue: date,
      heure_prevue: heure || null,
      type_intervention: "Express",
      diagnostic: diagnosticText.trim(),
      indication: indication.trim() || null,
      commentaire: observation.trim() || null,
      numero_vpa_texte: numeroVpa.trim() || null,
      statut,
      express: true,
    };
    let error;
    if (initial) {
      ({ error } = await supabase.from("programmation_interventions").update(payload).eq("id", initial.id));
    } else {
      ({ error } = await supabase.from("programmation_interventions").insert({ ...payload, created_by: u.user?.id }));
      if (!error && payload.patient_id) await markWaitingProgrammed(payload.patient_id);
    }
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(initial ? "Programmation Express modifiée" : "Programmation Express enregistrée");
    onSaved();
  };

  const ageTxt = ageDisplay(patient ? { date_naissance: patient.date_naissance ?? null, tranche_age: patient.tranche_age ?? null } : null);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Zap className="h-5 w-5 text-amber-600" />{initial ? "Modifier la programmation Express" : "Programmer Express"}</DialogTitle>
        </DialogHeader>
        {addPatientMode ? (
          <div>
            <button onClick={() => setAddPatientMode(false)} className="mb-3 text-xs text-muted-foreground hover:underline">← Retour à la recherche</button>
            <PatientForm mode="dialog" onCreated={(p) => { setPatient(p); setAddPatientMode(false); }} onCancel={() => setAddPatientMode(false)} />
          </div>
        ) : (
          <div className="grid gap-3">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-sm font-medium">Patient *</span>
                {!initial && <button onClick={() => setAddPatientMode(true)} className="text-xs text-primary hover:underline">+ Nouveau patient</button>}
              </div>
              <PatientPicker value={patient} onChange={setPatient} />
              {patient && (
                <div className="mt-2 rounded-md border bg-muted/30 p-2 text-xs">
                  <div><b>Prénom :</b> {patient.prenom} · <b>Nom :</b> {patient.nom}</div>
                  <div><b>Âge :</b> {ageTxt || "—"} · <b>N° :</b> {patient.numero_dossier}</div>
                </div>
              )}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="block"><span className="mb-1 block text-xs font-medium">Date *</span>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="block"><span className="mb-1 block text-xs font-medium">Heure</span>
                <input type="time" value={heure} onChange={(e) => setHeure(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
            </div>
            <div>
              <span className="mb-1 block text-xs font-medium">Diagnostic *</span>
              <DiagnosticsPicker value={diagnostics} onChange={setDiagnostics} label="" />
              {diagnostics.length === 0 && (
                <input value={diagnosticText} onChange={(e) => setDiagnosticText(e.target.value)} placeholder="ou saisir le diagnostic" className="mt-2 w-full rounded-md border bg-background px-3 py-2 text-sm" />
              )}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="block"><span className="mb-1 block text-xs font-medium">N° VPA (saisie libre)</span>
                <input value={numeroVpa} onChange={(e) => setNumeroVpa(e.target.value)} placeholder="ex. VPA-2026-123" className="w-full rounded-md border bg-background px-3 py-2 text-sm font-mono" />
              </label>
              <label className="block"><span className="mb-1 block text-xs font-medium">Statut *</span>
                <SearchableSelect value={statut} onChange={(e) => setStatut(e.target.value as "realise" | "refuse")} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                  <option value="realise">Opéré</option>
                  <option value="refuse">Refusé</option>
                </SearchableSelect>
              </label>
            </div>
            <label className="block"><span className="mb-1 block text-xs font-medium">Indication</span>
              <textarea value={indication} onChange={(e) => setIndication(e.target.value)} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            </label>
            <label className="block"><span className="mb-1 block text-xs font-medium">Observation</span>
              <textarea value={observation} onChange={(e) => setObservation(e.target.value)} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            </label>
          </div>
        )}
        <DialogFooter>
          <button onClick={onClose} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</button>
          <button onClick={submit} disabled={saving || addPatientMode} className="rounded-md bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700 disabled:opacity-60">{saving ? "Enregistrement…" : (initial ? "Modifier" : "Enregistrer")}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
