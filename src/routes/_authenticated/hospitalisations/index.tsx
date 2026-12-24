import { WhatsAppBouton } from "@/components/WhatsAppEnvoi";
import { sortByPatientName } from "@/lib/patient-sort";
import { isDecesHospitalisation } from "@/lib/deces";
import { syncPatientDeces } from "@/lib/deces-patient";
import { SearchableSelect } from "@/components/SearchableSelect";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate, ageDisplay, sexeLabel } from "@/lib/medical";
import { BedDouble, Download, FileSpreadsheet, FileText, Plus, Trash2, LogOut, Stethoscope } from "lucide-react";
import { toast } from "sonner";
import { downloadCsv } from "@/lib/csv-export";
import { exportHospitalisationsPdf, exportHospitalisationsXlsx } from "@/lib/hospitalisations-export";
import { useIsSecretaire } from "@/hooks/use-role";
import { useSoftDelete } from "@/components/DeleteReasonDialog";
import { ModifierHospitalisationDialog, useCanManageHospitalisations } from "@/components/HospitalisationActions";
import { Pencil } from "lucide-react";
import { SmartSearch } from "@/components/SmartSearch";
import { BEST_MATCH_ROW_CLASS, bestScoreIndex, searchAndScore, type FieldSpec } from "@/lib/smart-search";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ListPagination } from "@/components/ListPagination";
import { useListPagination } from "@/hooks/use-list-pagination";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { StayDurationBadge } from "@/components/StayDurationBadge";
import { stayExitDate } from "@/lib/stay-duration";

export const Route = createFileRoute("/_authenticated/hospitalisations/")({
  head: () => ({ meta: [{ title: "Hospitalisations — CHIRPEDIA" }, { name: "description", content: "Hospitalisations et séjours des patients CHIRPEDIA." }, { property: "og:title", content: "Hospitalisations — CHIRPEDIA" }, { property: "og:description", content: "Consultez les admissions, séjours et sorties des patients." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: List,
});

type Row = { discharge_date: string | null; discharge_time: string | null; id: string; numero_dossier_hospitalisation: string | null; date_entree: string; date_sortie: string | null; service: string | null; lit: string | null; diagnostic_entree: string | null; hospitalization_status: string | null; discharge_reason: string | null; modifie_le: string | null; deleted_at: string | null; deletion_reason: string | null; type_sejour: string | null; patient: { id: string; prenom: string; nom: string; numero_dossier: string; ancien_numero_dossier: string | null; telephone_parent: string | null; date_naissance: string | null; tranche_age: string | null; sexe: string | null } | null; isDoublon?: boolean };

type Pending = { id: string; date_entree: string; motif: string | null; diagnostic_entree: string | null; type_sejour: string; patient: { id: string; prenom: string; nom: string; numero_dossier: string; telephone_parent: string | null } | null };

function badgeFor(h: Row) {
  if (h.hospitalization_status === "cloturee") {
    if (isDecesHospitalisation(h.discharge_reason)) return { label: "Décédé", cls: "bg-destructive/15 text-destructive" };
    if (h.discharge_reason === "Référence" || h.discharge_reason === "Transfert") return { label: "Référé/Transféré", cls: "bg-orange-500/15 text-orange-600" };
    return { label: "Exéat réalisé", cls: "bg-muted text-muted-foreground" };
  }
  return { label: "Hospitalisé", cls: "bg-success/15 text-success" };
}

function List() {
  const isSecretaire = useIsSecretaire();
  const canManage = useCanManageHospitalisations();
  const [editing, setEditing] = useState<{ id: string; label: string } | null>(null);
  const { ask: askDelete, dialog: deleteDialog } = useSoftDelete();
  const [items, setItems] = useState<Row[]>([]);
  const [bestMatchId, setBestMatchId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [statut, setStatut] = useState<"tous" | "en_cours" | "cloturee">("en_cours");
  const [typeSejour, setTypeSejour] = useState<"tous" | "hospitalisation" | "observation" | "express">("tous");
  const [motifSortie, setMotifSortie] = useState<string>("tous");
  const [service, setService] = useState("");
  const [debut, setDebut] = useState("");
  const [fin, setFin] = useState("");
  const [diag, setDiag] = useState("");
  const [filtreSup, setFiltreSup] = useState<"actifs" | "supprimes" | "tous">("actifs");
  const [reloadKey, setReloadKey] = useState(0);
  const [pending, setPending] = useState<Pending[]>([]);

  // Statistiques globales
  type StatRow = { id: string; date_entree: string; date_sortie: string | null; service: string | null; lit: string | null; hospitalization_status: string | null; discharge_reason: string | null; patient: { id: string; prenom: string; nom: string; numero_dossier: string } | null };
  const [allHospi, setAllHospi] = useState<StatRow[]>([]);
  const [allBeds, setAllBeds] = useState<{ id: string; service: string | null; room: string | null; label: string | null }[]>([]);
  useEffect(() => {
    (async () => {
      const [{ data: h }, { data: b }] = await Promise.all([
        fetchAllRows((from, to) => supabase.from("hospitalisations")
          .select("id,date_entree,date_sortie,service,lit,hospitalization_status,discharge_reason,patient:patients!inner(id,prenom,nom,numero_dossier)")
          .is("deleted_at", null)
          .not("lit", "is", null)
          .neq("lit", "")
          .order("date_entree", { ascending: false }).order("id").range(from, to)),
        supabase.from("beds").select("id,service,room,label").eq("status", "actif"),
      ]);
      setAllHospi((h ?? []) as unknown as StatRow[]);
      setAllBeds((b ?? []) as { id: string; service: string | null; room: string | null; label: string | null }[]);
    })();
  }, [reloadKey]);

  const stats = useMemo(() => {
    const enCours = allHospi.filter((r) => !r.date_sortie && r.hospitalization_status !== "cloturee");
    const exeats = allHospi.filter((r) => r.hospitalization_status === "cloturee" && r.discharge_reason === "Exéat");
    const occ = new Set(enCours.map((r) => `${(r.service ?? "").trim().toLowerCase()}::${(r.lit ?? "").trim().toLowerCase()}`));
    const libres = allBeds.filter((b) => !occ.has(`${(b.service ?? "").trim().toLowerCase()}::${(b.label ?? "").trim().toLowerCase()}`));
    return { enCours, exeats, libres };
  }, [allHospi, allBeds]);

  const [drill, setDrill] = useState<null | "en_cours" | "exeat" | "libres">(null);

  // Décisions anesthésiste : patients à hospitaliser suite à VPA (sans hospitalisation active).
  type VpaHosp = { id: string; patient_id: string; motif: string | null; diagnostic: string | null; date_validation_vpa: string | null; date_realisation_vpa: string | null; patient: { id: string; prenom: string; nom: string; numero_dossier: string } | null };
  const [vpaHosp, setVpaHosp] = useState<VpaHosp[]>([]);
  useEffect(() => {
    (async () => {
      const { data } = await fetchAllRows((from, to) => supabase.from("vpa_requests")
        .select("id,patient_id,motif,diagnostic,date_validation_vpa,date_realisation_vpa,patient:patients!inner(id,prenom,nom,numero_dossier)")
        .eq("decision", "hospitaliser")
        .is("deleted_at", null)
        .order("date_realisation_vpa", { ascending: false }).order("id").range(from, to));
      const openIds = new Set(allHospi.filter((r) => !r.date_sortie && r.hospitalization_status !== "cloturee").map((r) => r.patient?.id).filter(Boolean) as string[]);
      const rows = ((data ?? []) as unknown as VpaHosp[]).filter((v) => v.patient && !openIds.has(v.patient.id));
      setVpaHosp(rows);
    })();
  }, [reloadKey, allHospi]);

  // File d'attente d'admission : hospitalisations créées (via consultation ou anesthésie) sans lit attribué.
  useEffect(() => {
    (async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await fetchAllRows<Pending>((from, to) => (supabase.from("hospitalisations") as any)
        .select("id,date_entree,motif,diagnostic_entree,type_sejour,patient:patients!inner(id,prenom,nom,numero_dossier,telephone_parent)")
        .eq("pending_admission", true)
        .is("deleted_at", null)
        .order("date_entree", { ascending: false }).order("id").range(from, to));
      setPending(((data ?? []) as unknown) as Pending[]);
    })();
  }, [reloadKey]);


  useEffect(() => {
    setLoading(true);
    const t = setTimeout(async () => {
      let req = supabase.from("hospitalisations")
        .select("id,numero_dossier_hospitalisation,date_entree,date_sortie,discharge_date,discharge_time,service,lit,diagnostic_entree,hospitalization_status,discharge_reason,modifie_le,deleted_at,deletion_reason,type_sejour,patient:patients!inner(id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent,date_naissance,tranche_age,sexe)")
        .not("lit", "is", null)
        .neq("lit", "")
        .order("date_entree", { ascending: false }).order("id");
      req = req.eq("pending_admission", false);
      if (typeSejour !== "tous") req = req.eq("type_sejour", typeSejour);
      if (statut === "en_cours") req = req.is("date_sortie", null);
      if (statut === "cloturee") req = req.eq("hospitalization_status", "cloturee");
      if (motifSortie === "Décès") req = req.ilike("discharge_reason", "Décès%");
      else if (motifSortie !== "tous") req = req.eq("discharge_reason", motifSortie);
      if (filtreSup === "actifs") req = req.is("deleted_at", null);
      if (filtreSup === "supprimes") req = req.not("deleted_at", "is", null);
      if (debut) req = req.gte("date_entree", debut);
      if (fin) req = req.lte("date_entree", fin);
      const { data, error } = await fetchAllRows((from, to) => req.range(from, to));
      if (error) { toast.error("Impossible de charger toutes les hospitalisations"); setLoading(false); return; }
      let list = (data ?? []) as unknown as Row[];
      let bestId: string | null = null;
      if (service.trim()) list = searchAndScore(list, service, [{ get: (h) => h.service }]).map(({ row }) => row);
      if (diag.trim()) list = searchAndScore(list, diag, [{ get: (h) => h.diagnostic_entree }]).map(({ row }) => row);
      if (q.trim()) {
        const statutLabel = (h: Row) => {
          if (h.hospitalization_status === "cloturee") {
            if (isDecesHospitalisation(h.discharge_reason)) return "décédé décès clôturée";
            if (h.discharge_reason === "Référence" || h.discharge_reason === "Transfert") return "référé transféré clôturée";
            return "exéat exeat clôturée terminée";
          }
          return "en cours hospitalisé actif";
        };
        const typeLabel = (h: Row) => h.type_sejour === "observation" ? "mise en observation" : "hospitalisation";
        const fields: FieldSpec<Row>[] = [
          { get: (h) => h.patient?.nom, mode: "text", weight: 3 },
          { get: (h) => h.patient?.prenom, mode: "text", weight: 3 },
          { get: (h) => h.patient?.numero_dossier, mode: "identifier", weight: 3 },
          { get: (h) => h.patient?.ancien_numero_dossier, mode: "identifier", weight: 2 },
          { get: (h) => h.numero_dossier_hospitalisation, mode: "identifier", weight: 2 },
          { get: (h) => h.patient?.telephone_parent, mode: "identifier", weight: 2 },
          { get: (h) => h.service, mode: "text" },
          { get: (h) => h.lit, mode: "identifier" },
          { get: (h) => h.diagnostic_entree, mode: "text", weight: 2 },
          { get: (h) => statutLabel(h), mode: "text" },
          { get: (h) => h.discharge_reason, mode: "text" },
          { get: (h) => typeLabel(h), mode: "text" },
          { get: (h) => h.date_entree ? `${h.date_entree} ${formatDate(h.date_entree)}` : "", mode: "text" },
          { get: (h) => h.date_sortie ? `${h.date_sortie} ${formatDate(h.date_sortie)}` : "", mode: "text" },
        ];
        const scored = searchAndScore(list, q, fields);
        const bIdx = bestScoreIndex(scored);
        bestId = bIdx >= 0 ? scored[bIdx].row.id : null;
        list = scored.map((s) => s.row);
      }

      const openByPatient = new Map<string, number>();
      list.forEach((h) => {
        if (!h.date_sortie && h.hospitalization_status !== "cloturee" && h.patient) {
          openByPatient.set(h.patient.id, (openByPatient.get(h.patient.id) ?? 0) + 1);
        }
      });
      list = list.map((h) => ({ ...h, isDoublon: !!h.patient && !h.date_sortie && h.hospitalization_status !== "cloturee" && (openByPatient.get(h.patient.id) ?? 0) > 1 }));
      setItems(list);
      setBestMatchId(bestId);
      setLoading(false);
    }, 200);
    return () => clearTimeout(t);
  }, [q, statut, typeSejour, motifSortie, service, debut, fin, diag, filtreSup, reloadKey]);

  const reset = () => { setStatut("tous"); setTypeSejour("tous"); setMotifSortie("tous"); setService(""); setDebut(""); setFin(""); setDiag(""); setFiltreSup("actifs"); };
  const hasF = statut !== "tous" || typeSejour !== "tous" || motifSortie !== "tous" || !!service || !!debut || !!fin || !!diag || filtreSup !== "actifs";
  const orderedItems = useMemo(() => sortByPatientName(items, (h) => h.patient, (h) => h.date_entree), [items]);
  const pagination = useListPagination(orderedItems, JSON.stringify([q, statut, typeSejour, motifSortie, service, debut, fin, diag, filtreSup]));
  const pendingPagination = useListPagination(sortByPatientName(searchAndScore(pending, q, [{ get: (p) => `${p.patient?.prenom ?? ""} ${p.patient?.nom ?? ""} ${p.patient?.numero_dossier ?? ""} ${p.patient?.telephone_parent ?? ""} ${p.motif ?? ""} ${p.diagnostic_entree ?? ""}` }]).map(({ row }) => row), (p) => p.patient), q);
  const vpaPagination = useListPagination(sortByPatientName(searchAndScore(vpaHosp, q, [{ get: (p) => `${p.patient?.prenom ?? ""} ${p.patient?.nom ?? ""} ${p.patient?.numero_dossier ?? ""} ${p.motif ?? ""} ${p.diagnostic ?? ""}` }]).map(({ row }) => row), (p) => p.patient), q);

  const handleCloturer = async (id: string) => {
    const reason = window.prompt("Motif de clôture (Exéat, Décès, Référence, Transfert) :", "Exéat");
    if (!reason || !reason.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("hospitalisations") as any).update({ hospitalization_status: "cloturee", discharge_reason: reason.trim(), date_sortie: today }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Hospitalisation clôturée");
    const patientId = items.find((h) => h.id === id)?.patient?.id;
    if (patientId && isDecesHospitalisation(reason)) void syncPatientDeces(patientId);
    setItems((prev) => prev.map((h) => h.id === id ? { ...h, hospitalization_status: "cloturee", discharge_reason: reason.trim(), date_sortie: today, isDoublon: false } : h));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Hospitalisations</h1>
          <p className="text-sm text-muted-foreground">Séjours en cours et passés.</p>
        </div>
        <div className="flex items-center gap-2">
          <WhatsAppBouton
            modele="hospitalisation"
            titre="Contacter les familles des hospitalisés par WhatsApp"
            candidats={orderedItems.filter((h) => h.patient).map((h) => ({ patientId: h.patient!.id, date: h.date_entree, contexte: `${h.date_sortie ? "Sorti le " + formatDate(h.date_sortie) : "En cours"} · entrée le ${formatDate(h.date_entree)}` }))}
          />
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => downloadCsv("hospitalisations", items, [
              { header: "Patient", value: (h) => h.patient ? `${h.patient.prenom} ${h.patient.nom}` : "" },
              { header: "N° dossier", value: (h) => h.patient?.numero_dossier },
              { header: "Ancien n°", value: (h) => h.patient?.ancien_numero_dossier },
              { header: "Téléphone", value: (h) => h.patient?.telephone_parent },
              { header: "Âge / Tranche", value: (h) => ageDisplay(h.patient) },
              { header: "Sexe", value: (h) => sexeLabel(h.patient?.sexe) },
              { header: "Date d'entrée", value: (h) => h.date_entree },
              { header: "Date de sortie", value: (h) => h.date_sortie },
              { header: "Lit", value: (h) => h.lit },
              { header: "Diagnostic d'entrée", value: (h) => h.diagnostic_entree },
            ])}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> CSV
          </button>
          <button type="button" disabled={items.length === 0} onClick={() => exportHospitalisationsXlsx(items)} className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"><FileSpreadsheet className="h-4 w-4" /> Excel</button>
          <button type="button" disabled={items.length === 0} onClick={() => exportHospitalisationsPdf(items)} className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"><FileText className="h-4 w-4" /> PDF</button>
          {!isSecretaire && <Link to="/hospitalisations/nouveau" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Nouvelle hospitalisation</Link>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button onClick={() => setDrill("en_cours")} className="group flex items-center justify-between rounded-xl border bg-card p-4 text-left shadow-sm hover:border-primary/40 hover:shadow-md transition">
          <div>
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Hospitalisations en cours</div>
            <div className="mt-1 text-3xl font-bold text-primary">{stats.enCours.length}</div>
      </div>

      {vpaHosp.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-indigo-200 bg-indigo-50/40 shadow-sm dark:border-indigo-900/50 dark:bg-indigo-950/20">
          <div className="flex items-center justify-between border-b border-indigo-200/70 bg-indigo-100/60 px-4 py-2 dark:border-indigo-900/50 dark:bg-indigo-950/40">
            <div className="flex items-center gap-2 text-sm font-semibold text-indigo-800 dark:text-indigo-200">
              <Stethoscope className="h-4 w-4" />Décision anesthésiste — à hospitaliser
            </div>
            <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-xs font-medium text-white">{vpaHosp.length}</span>
          </div>
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-indigo-700/80 dark:text-indigo-300/80">
              <tr><th className="px-4 py-2">Date VPA</th><th className="px-4 py-2">Patient</th><th className="px-4 py-2">Diagnostic</th><th className="px-4 py-2">Motif</th><th className="px-4 py-2 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-indigo-200/60 dark:divide-indigo-900/40">
              {vpaPagination.rows.map((v) => (
                <tr key={v.id} className="hover:bg-indigo-100/40 dark:hover:bg-indigo-950/40">
                  <td className="px-4 py-2 whitespace-nowrap text-xs text-muted-foreground">{formatDate(v.date_validation_vpa ?? v.date_realisation_vpa)}</td>
                  <td className="px-4 py-2">
                    {v.patient ? <Link to="/patients/$id" params={{ id: v.patient.id }} className="font-medium text-primary hover:underline">{v.patient.prenom} {v.patient.nom}</Link> : "—"}
                    {v.patient && <div className="text-xs font-mono text-muted-foreground">{v.patient.numero_dossier}</div>}
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">{v.diagnostic ?? "—"}</td>
                  <td className="px-4 py-2 text-muted-foreground">{v.motif ?? "—"}</td>
                  <td className="px-4 py-2 text-right">
                    {!isSecretaire && (
                      <Link
                        to="/hospitalisations/nouveau"
                        search={{ patient_id: v.patient_id, diagnostic: v.diagnostic ?? "", motif: v.motif ?? "" }}
                        title="Hospitaliser ce patient"
                        className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                      >
                        <BedDouble className="h-3.5 w-3.5" />Hospitaliser
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ListPagination {...vpaPagination} />
        </div>
      )}

          <BedDouble className="h-8 w-8 text-primary/70" strokeWidth={2.5} />
        </button>
        <button onClick={() => setDrill("exeat")} className="group flex items-center justify-between rounded-xl border bg-card p-4 text-left shadow-sm hover:border-emerald-400/50 hover:shadow-md transition">
          <div>
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Exéats réalisés</div>
            <div className="mt-1 text-3xl font-bold text-emerald-600 dark:text-emerald-400">{stats.exeats.length}</div>
          </div>
          <LogOut className="h-8 w-8 text-emerald-500/70" strokeWidth={2.5} />
        </button>
        <button onClick={() => setDrill("libres")} className="group flex items-center justify-between rounded-xl border bg-card p-4 text-left shadow-sm hover:border-sky-400/50 hover:shadow-md transition">
          <div>
            <div className="text-xs uppercase tracking-wide text-muted-foreground">Lits disponibles</div>
            <div className="mt-1 text-3xl font-bold text-sky-600 dark:text-sky-400">{stats.libres.length}<span className="ml-1 text-sm font-medium text-muted-foreground">/ {allBeds.length}</span></div>
          </div>
          <BedDouble className="h-8 w-8 text-sky-500/70" strokeWidth={2.5} />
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
              <tr><th className="px-4 py-2">Date</th><th className="px-4 py-2">Type</th><th className="px-4 py-2">Patient</th><th className="px-4 py-2">Diagnostic</th><th className="px-4 py-2">Motif</th><th className="px-4 py-2 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-amber-200/60 dark:divide-amber-900/40">
              {pendingPagination.rows.map((p) => (
                <tr key={p.id} className="hover:bg-amber-100/40 dark:hover:bg-amber-950/40">
                  <td className="px-4 py-2 whitespace-nowrap text-xs text-muted-foreground">{formatDate(p.date_entree)}</td>
                  <td className="px-4 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${p.type_sejour === "observation" ? "bg-sky-500/15 text-sky-700 dark:text-sky-300" : "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"}`}>
                      {p.type_sejour === "observation" ? "Observation" : "Hospitalisation"}
                    </span>
                  </td>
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
                    {!isSecretaire && (
                      <button
                        type="button"
                        onClick={() => askDelete("hospitalisations", p.id, { label: `Annulation de l'admission — ${p.patient ? `${p.patient.prenom} ${p.patient.nom}` : ""} (la consultation reste comptabilisée)`, onDone: () => setReloadKey((k) => k + 1) })}
                        className="ml-2 inline-flex items-center gap-1 rounded-md border border-destructive/40 px-2.5 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/10"
                      >
                        Annuler
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ListPagination {...pendingPagination} />
        </div>
      )}

      <SmartSearch
        value={q}
        onSubmit={setQ}
        placeholder="Rechercher : patient, n° dossier, téléphone, service, lit, diagnostic…"
        loading={loading}
        resultsCount={q.trim() ? items.length : undefined}
      />

      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
        <label className="block"><span className="mb-1 block text-xs font-medium">Statut</span>
          <SearchableSelect value={statut} onChange={(e) => setStatut(e.target.value as typeof statut)} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="tous">Tous</option><option value="en_cours">En cours</option><option value="cloturee">Clôturée</option>
          </SearchableSelect>
        </label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Type de séjour</span>
          <SearchableSelect value={typeSejour} onChange={(e) => setTypeSejour(e.target.value as typeof typeSejour)} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="tous">Tous</option><option value="hospitalisation">Hospitalisation</option><option value="observation">Mise en observation</option><option value="express">Hospitalisation express</option>
          </SearchableSelect>
        </label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Motif de sortie</span>
          <SearchableSelect value={motifSortie} onChange={(e) => setMotifSortie(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="tous">Tous</option><option value="Exéat">Exéat</option><option value="Décès">Décès</option><option value="Référence">Référence</option><option value="Transfert">Transfert</option>
          </SearchableSelect>
        </label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Service</span><input value={service} onChange={(e) => setService(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Diag. d'entrée</span><input value={diag} onChange={(e) => setDiag(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Entrée du</span><input type="date" value={debut} onChange={(e) => setDebut(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Au</span><input type="date" value={fin} onChange={(e) => setFin(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
        {hasF && <button onClick={reset} className="rounded-md border px-3 py-2 text-sm hover:bg-accent">Réinitialiser</button>}
      </div>
      <div className="overflow-x-auto rounded-lg border border-border/70 bg-card shadow-soft">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground">
            <tr><th className="px-4 py-3">N° hosp.</th><th className="px-4 py-3">Entrée</th><th className="px-4 py-3">Sortie</th><th className="px-4 py-3">Durée du séjour</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Salle</th><th className="px-4 py-3">Lit</th><th className="px-4 py-3">Diagnostic d'entrée</th><th className="px-4 py-3">Statut</th><th className="px-4 py-3 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y">
            {loading && <tr><td colSpan={10} className="p-8 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && items.length === 0 && <tr><td colSpan={10} className="p-10 text-center text-muted-foreground"><BedDouble className="mx-auto mb-2 h-6 w-6" />Aucune hospitalisation.</td></tr>}
            {!loading && pagination.rows.map((h) => {
              const b = badgeFor(h);
              const isDeleted = !!h.deleted_at;
              return (
              <tr key={h.id} className={`hover:bg-accent/40 ${isDeleted ? "opacity-60" : ""} ${h.id === bestMatchId ? BEST_MATCH_ROW_CLASS : ""}`}>
                <td className="px-4 py-3 whitespace-nowrap font-mono text-xs">{h.numero_dossier_hospitalisation ?? "—"}</td>
                <td className="px-4 py-3 whitespace-nowrap">{isDeleted ? formatDate(h.date_entree) : <Link to="/hospitalisations/$id" params={{ id: h.id }} className="text-primary hover:underline">{formatDate(h.date_entree)}</Link>}</td>
                <td className="px-4 py-3 whitespace-nowrap">{stayExitDate(h) ? <>{formatDate(stayExitDate(h) ?? "")} <span className="text-xs text-muted-foreground">{h.discharge_time?.slice(0, 5)}</span></> : h.hospitalization_status === "cloturee" ? "Non renseignée" : <span className="text-success">En cours</span>}</td>
                <td className="px-4 py-3 whitespace-nowrap"><StayDurationBadge stay={h} /></td>
                <td className="px-4 py-3">
                  {h.patient ? <Link to="/patients/$id" params={{ id: h.patient.id }} className="font-medium text-primary hover:underline">{h.patient.prenom} {h.patient.nom}</Link> : "—"}
                  {h.patient && (
                    <div className="text-xs font-mono text-muted-foreground">
                      {h.patient.numero_dossier}
                      {h.patient.ancien_numero_dossier && <span className="ml-2 normal-case">· ancien : {h.patient.ancien_numero_dossier}</span>}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{h.service ?? "—"}</td>
                <td className="px-4 py-3 text-muted-foreground">{h.lit ?? "—"}</td>
                <td className="px-4 py-3">{isDeleted ? (h.diagnostic_entree ?? "—") : <Link to="/hospitalisations/$id" params={{ id: h.id }} className="hover:underline">{h.diagnostic_entree ?? "—"}</Link>}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {isDeleted
                      ? <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-400" title={h.deletion_reason ?? ""}>Supprimé</span>
                      : <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${b.cls}`}>{b.label}</span>}
                    {h.isDoublon && !isDeleted && <span className="rounded-full bg-orange-500/15 px-2 py-0.5 text-xs font-medium text-orange-700 dark:text-orange-400">Doublon</span>}
                    {h.modifie_le && !isDeleted && <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">Modifiée</span>}
                    {h.isDoublon && !isSecretaire && !isDeleted && <button onClick={() => handleCloturer(h.id)} className="rounded-md border border-orange-500/40 bg-orange-500/10 px-2 py-0.5 text-xs font-medium text-orange-700 hover:bg-orange-500/20 dark:text-orange-400">Clôturer</button>}
                  </div>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {canManage && !isDeleted && (
                    <button
                      onClick={() => setEditing({ id: h.id, label: `Hospitalisation du ${formatDate(h.date_entree)}${h.patient ? " — " + h.patient.prenom + " " + h.patient.nom : ""}` })}
                      title="Modifier"
                      aria-label="Modifier"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-accent"
                    ><Pencil className="h-4 w-4" /></button>
                  )}
                  {canManage && !isDeleted && (
                    <button
                      onClick={() => askDelete("hospitalisations", h.id, {
                        label: `Hospitalisation du ${formatDate(h.date_entree)}${h.patient ? " — " + h.patient.prenom + " " + h.patient.nom : ""}`,
                        onDone: () => setReloadKey((k) => k + 1),
                      })}
                      title="Supprimer"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-destructive hover:bg-destructive/10"
                    ><Trash2 className="h-4 w-4" /></button>
                  )}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
        {!loading && <ListPagination {...pagination} />}
      </div>
      {deleteDialog}
      {editing && <ModifierHospitalisationDialog hospitalisationId={editing.id} label={editing.label} onClose={() => setEditing(null)} />}

      <Dialog open={drill !== null} onOpenChange={(o) => !o && setDrill(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {drill === "en_cours" && `Hospitalisations en cours (${stats.enCours.length})`}
              {drill === "exeat" && `Exéats réalisés (${stats.exeats.length})`}
              {drill === "libres" && `Lits disponibles (${stats.libres.length}/${allBeds.length})`}
            </DialogTitle>
          </DialogHeader>
          {drill === "libres" ? (
            stats.libres.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Aucun lit disponible.</p>
            ) : (
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
                    <tr><th className="px-3 py-2 text-left">Service</th><th className="px-3 py-2 text-left">Salle</th><th className="px-3 py-2 text-left">Lit</th></tr>
                  </thead>
                  <tbody className="divide-y">
                    {stats.libres.map((b) => (
                      <tr key={b.id}><td className="px-3 py-2">{b.service ?? "—"}</td><td className="px-3 py-2">{b.room ?? "—"}</td><td className="px-3 py-2 font-mono">{b.label ?? "—"}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            (() => {
              const rows = drill === "en_cours" ? stats.enCours : stats.exeats;
              if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">Aucun élément.</p>;
              return (
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-left">Patient</th>
                        <th className="px-3 py-2 text-left">N° dossier</th>
                        <th className="px-3 py-2 text-left">Service</th>
                        <th className="px-3 py-2 text-left">Lit</th>
                        <th className="px-3 py-2 text-left">Entrée</th>
                        {drill === "exeat" && <th className="px-3 py-2 text-left">Sortie</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {rows.map((r) => (
                        <tr key={r.id} className="hover:bg-accent/40">
                          <td className="px-3 py-2">
                            {r.patient ? (
                              <Link to="/hospitalisations/$id" params={{ id: r.id }} onClick={() => setDrill(null)} className="font-medium text-primary hover:underline">
                                {r.patient.prenom} {r.patient.nom}
                              </Link>
                            ) : "—"}
                          </td>
                          <td className="px-3 py-2 font-mono text-xs">{r.patient?.numero_dossier ?? "—"}</td>
                          <td className="px-3 py-2">{r.service ?? "—"}</td>
                          <td className="px-3 py-2">{r.lit ?? "—"}</td>
                          <td className="px-3 py-2">{formatDate(r.date_entree)}</td>
                          {drill === "exeat" && <td className="px-3 py-2">{r.date_sortie ? formatDate(r.date_sortie) : "—"}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
