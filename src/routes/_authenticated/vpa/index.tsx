import { sortByPatientName } from "@/lib/patient-sort";
import { SearchableSelect } from "@/components/SearchableSelect";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ageDisplay, formatDate } from "@/lib/medical";
import { HeartPulse, Eye, Zap, CalendarClock, CalendarPlus, Save, X, FileSpreadsheet, FileText, Trash2, ChevronLeft, ChevronRight, BedDouble, AlertTriangle } from "lucide-react";
import { SmartSearch } from "@/components/SmartSearch";
import { BEST_MATCH_ROW_CLASS, bestScoreIndex, searchAndScore, type FieldSpec } from "@/lib/smart-search";
import { ListPagination } from "@/components/ListPagination";
import { useListPagination } from "@/hooks/use-list-pagination";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { toast } from "sonner";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { InterventionsMultiSelect, serializeInterventions } from "@/components/InterventionsMultiSelect";
import { useServerFn } from "@tanstack/react-start";
import { creerDemandeVpa, fixerRdvVpa } from "@/lib/vpa.functions";

import { downloadCsv } from "@/lib/csv-export";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useSoftDelete } from "@/components/DeleteReasonDialog";

export const Route = createFileRoute("/_authenticated/vpa/")({
  head: () => ({ meta: [{ title: "Visites pré-anesthésiques — CHIRPEDIA" }, { name: "description", content: "Demandes et rendez-vous de visite pré-anesthésique dans CHIRPEDIA." }, { property: "og:title", content: "Visites pré-anesthésiques — CHIRPEDIA" }, { property: "og:description", content: "Suivez les demandes VPA, examens et décisions anesthésiques." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: VpaList,
});

type VpaRow = {
  id: string;
  statut: string;
  rdv_date: string | null;
  rdv_heure: string | null;
  rdv_lieu: string | null;
  rdv_statut: string | null;
  intervention_prevue: string | null;
  niveau_urgence: string | null;
  decision: string | null;
  anesthesiste_nom: string | null;
  created_at: string;
  date_realisation_vpa: string | null;
  deleted_at: string | null;
  deletion_reason: string | null;
  patient: { id: string; prenom: string; nom: string; numero_dossier: string; sexe: string | null; date_naissance: string | null; telephone_parent: string | null; telephone_urgence: string | null } | null;
  hospi_id?: string | null;
  hospi_active?: boolean;
  hospi_sortie?: string | null;
};

const DECISION_BADGE: Record<string, { label: string; cls: string }> = {
  validee: { label: "Apte", cls: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  non_validee: { label: "Inapte", cls: "bg-rose-100 text-rose-700 border-rose-200" },
  reportee: { label: "Reporté", cls: "bg-yellow-100 text-yellow-700 border-yellow-200" },
  hospitaliser: { label: "À hospitaliser", cls: "bg-red-100 text-red-700 border-red-200" },
  hospitalise: { label: "Hospitalisé", cls: "bg-emerald-600 text-white border-emerald-700" },
};

function DecisionCell({ r, onOpenHospi }: { r: VpaRow; onOpenHospi: (id: string) => void }) {
  if (!r.decision) return <span className="text-muted-foreground">—</span>;
  if (r.decision === "hospitaliser" && r.hospi_id && r.hospi_active) {
    const b = DECISION_BADGE.hospitalise;
    return (
      <button
        onClick={(e) => { e.stopPropagation(); onOpenHospi(r.hospi_id!); }}
        title="Ouvrir le dossier d'hospitalisation"
        className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${b.cls} hover:opacity-90`}
      >{b.label}</button>
    );
  }
  const b = DECISION_BADGE[r.decision];
  if (!b) return <span>{r.decision}</span>;
  return <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${b.cls}`}>{b.label}</span>;
}

// Mapping d'affichage des statuts pour la liste VPA
const DISPLAY_STATUS: Record<string, { label: string; cls: string }> = {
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

function computeDisplayStatus(r: VpaRow): keyof typeof DISPLAY_STATUS {
  if (r.statut === "annulee") return "annulee";
  if (r.decision === "hospitaliser" && r.hospi_id && r.hospi_active) return "hospitalise";
  if (r.decision === "hospitaliser") return "hospitaliser";
  if (r.decision === "validee") return "validee";
  if (r.decision === "non_validee") return "non_validee";
  if (r.decision === "reportee") return "reportee";
  if (r.date_realisation_vpa) return "realisee";
  if (!r.rdv_date) return "demande";
  return "en_attente";
}


const DAILY_CAP = 10;

function StatutPill({ k }: { k: keyof typeof DISPLAY_STATUS }) {
  const s = DISPLAY_STATUS[k];
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>;
}

type PeriodKey = "tous" | "jour" | "semaine" | "personnalise";
type EnrichedRow = VpaRow & { display: string };

function exportFileBase(statut: string, bounds: { from: string; to: string } | null) {
  const label = statut === "tous" ? "tous_statuts" : statut;
  const period = bounds ? `${bounds.from}_${bounds.to}` : "toutes_periodes";
  return `VPA_${label}_${period}`;
}

function rowsToExportData(rows: EnrichedRow[]) {
  return rows.map((r) => ({
    numero_dossier: r.patient?.numero_dossier ?? "",
    patient: r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "",
    age: r.patient ? ageDisplay({ date_naissance: r.patient.date_naissance }) : "",
    sexe: r.patient?.sexe ?? "",
    telephone: r.patient?.telephone_parent ?? r.patient?.telephone_urgence ?? "",
    intervention: r.intervention_prevue ?? "",
    date_demande: formatDate(r.created_at),
    date_rdv: r.rdv_date ? `${formatDate(r.rdv_date)}${r.rdv_heure ? " " + r.rdv_heure.slice(0, 5) : ""}` : "",
    lieu: r.rdv_lieu ?? "",
    anesthesiste: r.anesthesiste_nom ?? "",
    urgence: r.niveau_urgence ?? "",
    decision: r.decision ?? "",
    statut: DISPLAY_STATUS[r.display]?.label ?? r.display,
  }));
}

function exportExcel(rows: EnrichedRow[], statut: string, bounds: { from: string; to: string } | null) {
  const data = rowsToExportData(rows);
  if (statut === "validee") {
    downloadCsv(exportFileBase(statut, bounds), data, [
      { header: "N° dossier", value: (r) => r.numero_dossier },
      { header: "Patient", value: (r) => r.patient },
      { header: "Statut", value: (r) => r.statut },
      { header: "Téléphone", value: (r) => r.telephone },
    ]);
    return;
  }
  downloadCsv(exportFileBase(statut, bounds), data, [
    { header: "N° dossier", value: (r) => r.numero_dossier },
    { header: "Patient", value: (r) => r.patient },
    { header: "Âge", value: (r) => r.age },
    { header: "Sexe", value: (r) => r.sexe },
    { header: "Intervention prévue", value: (r) => r.intervention },
    { header: "Date demande", value: (r) => r.date_demande },
    { header: "Date RDV", value: (r) => r.date_rdv },
    { header: "Lieu", value: (r) => r.lieu },
    { header: "Anesthésiste", value: (r) => r.anesthesiste },
    { header: "Urgence", value: (r) => r.urgence },
    { header: "Décision", value: (r) => r.decision },
    { header: "Statut", value: (r) => r.statut },
  ]);
}

function exportPdf(rows: EnrichedRow[], statut: string, bounds: { from: string; to: string } | null) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const label = statut === "tous" ? "Tous statuts" : DISPLAY_STATUS[statut]?.label ?? statut;
  const period = bounds ? `${formatDate(bounds.from)} → ${formatDate(bounds.to)}` : "Toutes périodes";
  doc.setFontSize(14);
  doc.text("Visites pré-anesthésiques", 14, 14);
  doc.setFontSize(10);
  doc.text(`Statut : ${label}  ·  Période : ${period}  ·  ${rows.length} demande(s)`, 14, 20);
  const data = rowsToExportData(rows);
  if (statut === "validee") {
    autoTable(doc, {
      startY: 25,
      styles: { fontSize: 9, cellPadding: 2 },
      headStyles: { fillColor: [30, 64, 175] },
      head: [["N° dossier", "Patient", "Statut", "Téléphone"]],
      body: data.map((r) => [r.numero_dossier, r.patient, r.statut, r.telephone]),
    });
  } else {
    autoTable(doc, {
      startY: 25,
      styles: { fontSize: 8, cellPadding: 1.5 },
      headStyles: { fillColor: [30, 64, 175] },
      head: [["N° dossier", "Patient", "Âge", "Intervention", "Demande", "RDV", "Anesthésiste", "Urgence", "Décision", "Statut"]],
      body: data.map((r) => [r.numero_dossier, r.patient, r.age, r.intervention, r.date_demande, r.date_rdv, r.anesthesiste, r.urgence, r.decision, r.statut]),
    });
  }
  doc.save(`${exportFileBase(statut, bounds)}.pdf`);
}



function VpaList() {
  const navigate = useNavigate();
  const { ask: askDelete, dialog: deleteDialog } = useSoftDelete();
  const [rows, setRows] = useState<VpaRow[]>([]);
  const [q, setQ] = useState("");
  const [statut, setStatut] = useState<string>("tous");
  const [loading, setLoading] = useState(true);
  const [rdvFor, setRdvFor] = useState<VpaRow | null>(null);
  const [rdvResetDecision, setRdvResetDecision] = useState(false);
  const [periode, setPeriode] = useState<PeriodKey>("tous");
  const today = new Date().toISOString().slice(0, 10);
  const [dateFrom, setDateFrom] = useState<string>(today);
  const [dateTo, setDateTo] = useState<string>(today);
  const [filtreSup, setFiltreSup] = useState<"actifs" | "supprimes" | "tous">("actifs");

  const reload = async () => {
    setLoading(true);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let req: any = (supabase.from("vpa_requests") as any).select(
      "id,statut,rdv_date,rdv_heure,rdv_lieu,rdv_statut,intervention_prevue,niveau_urgence,decision,anesthesiste_nom,created_at,date_realisation_vpa,deleted_at,deletion_reason,patient:patients(id,prenom,nom,numero_dossier,sexe,date_naissance,telephone_parent,telephone_urgence)"
    );
    if (filtreSup === "actifs") req = req.is("deleted_at", null);
    else if (filtreSup === "supprimes") req = req.not("deleted_at", "is", null);
    req = req.order("created_at", { ascending: false }).order("id");
    const { data, error } = await fetchAllRows<VpaRow>((from, to) => req.range(from, to));
    if (error) { toast.error("Impossible de charger toutes les VPA"); setLoading(false); return; }
    const list = ((data ?? []) as VpaRow[]);
    // Hydrate hospi info for patients decided "hospitaliser"
    const pids = Array.from(new Set(list.filter((r) => r.decision === "hospitaliser" && r.patient?.id).map((r) => r.patient!.id)));
    if (pids.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: hs } = await (supabase.from("hospitalisations") as any)
        .select("id,patient_id,date_entree,date_sortie")
        .in("patient_id", pids)
        .is("deleted_at", null)
        .order("date_entree", { ascending: false });
      const map = new Map<string, { id: string; date_sortie: string | null }>();
      for (const h of (hs ?? []) as { id: string; patient_id: string; date_sortie: string | null }[]) {
        if (!map.has(h.patient_id)) map.set(h.patient_id, { id: h.id, date_sortie: h.date_sortie });
      }
      for (const r of list) {
        if (r.decision === "hospitaliser" && r.patient?.id && map.has(r.patient.id)) {
          const h = map.get(r.patient.id)!;
          r.hospi_id = h.id;
          r.hospi_sortie = h.date_sortie;
          r.hospi_active = !h.date_sortie;
        }
      }
    }
    setRows(list);
    setLoading(false);
  };

  useEffect(() => { reload(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [filtreSup]);

  const enriched = useMemo(() => rows.map((r) => ({ ...r, display: computeDisplayStatus(r) })), [rows]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { tous: enriched.length };
    enriched.forEach((r) => { c[r.display] = (c[r.display] ?? 0) + 1; });
    return c;
  }, [enriched]);

  const periodBounds = useMemo(() => {
    if (periode === "tous") return null;
    if (periode === "jour") return { from: today, to: today };
    if (periode === "semaine") {
      const d = new Date();
      const dow = (d.getDay() + 6) % 7; // lundi = 0
      const start = new Date(d); start.setDate(d.getDate() - dow);
      const end = new Date(start); end.setDate(start.getDate() + 6);
      return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
    }
    return { from: dateFrom, to: dateTo };
  }, [periode, dateFrom, dateTo, today]);

  // Patients exéatés (VPA "à hospitaliser" avec hospi terminée) — retirés de la liste principale
  const aReprogrammer = useMemo(
    () => enriched.filter((r) => !r.deleted_at && r.decision === "hospitaliser" && r.hospi_id && !r.hospi_active),
    [enriched],
  );

  const vpaFields: FieldSpec<EnrichedRow>[] = useMemo(() => [
    { get: (r) => r.patient?.nom, mode: "text", weight: 3 },
    { get: (r) => r.patient?.prenom, mode: "text", weight: 3 },
    { get: (r) => r.patient?.numero_dossier, mode: "identifier", weight: 3 },
    { get: (r) => r.patient?.telephone_parent, mode: "identifier", weight: 2 },
    { get: (r) => r.patient?.telephone_urgence, mode: "identifier", weight: 2 },
    { get: (r) => r.intervention_prevue, mode: "text", weight: 2 },
    { get: (r) => r.anesthesiste_nom, mode: "text" },
    { get: (r) => DISPLAY_STATUS[r.display]?.label, mode: "text" },
    { get: (r) => r.decision, mode: "text" },
    { get: (r) => r.niveau_urgence === "urgence" ? "urgence urgent" : r.niveau_urgence, mode: "text" },
    { get: (r) => r.rdv_lieu, mode: "text" },
    { get: (r) => r.rdv_date ? `${r.rdv_date} ${new Date(r.rdv_date).toLocaleDateString("fr-FR")}` : "", mode: "text" },
    { get: (r) => r.rdv_heure, mode: "identifier" },
    { get: (r) => r.patient?.sexe === "M" ? "garçon" : r.patient?.sexe === "F" ? "fille" : "", mode: "text" },
  ], []);


  const filtered = useMemo(() => {
    const base = enriched.filter((r) => {
      if (!r.deleted_at && r.decision === "hospitaliser" && r.hospi_id && !r.hospi_active) return false;
      if (statut !== "tous" && r.display !== statut) return false;
      if (periodBounds) {
        const ref = r.rdv_date ?? r.created_at.slice(0, 10);
        if (ref < periodBounds.from || ref > periodBounds.to) return false;
      }
      return true;
    });
    if (!q.trim()) return base;
    return searchAndScore(base, q, vpaFields).map((s) => s.row);
  }, [enriched, statut, periodBounds, q, vpaFields]);

  // Ligne la plus pertinente de la recherche (score strictement le plus élevé).
  const bestMatchId = useMemo(() => {
    if (!q.trim()) return null;
    const base = enriched.filter((r) => {
      if (filtreSup === "actifs" && r.deleted_at) return false;
      if (filtreSup === "supprimes" && !r.deleted_at) return false;
      if (statut !== "tous" && r.display !== statut) return false;
      if (periodBounds) {
        const ref = r.rdv_date ?? r.created_at.slice(0, 10);
        if (ref < periodBounds.from || ref > periodBounds.to) return false;
      }
      return true;
    });
    const scored = searchAndScore(base, q, vpaFields);
    const idx = bestScoreIndex(scored);
    return idx >= 0 ? scored[idx].row.id : null;
  }, [enriched, statut, periodBounds, q, vpaFields, filtreSup]);
  const orderedRows = useMemo(() => sortByPatientName(filtered, (r) => r.patient, (r) => r.created_at), [filtered]);
  const pagination = useListPagination(orderedRows, JSON.stringify([q, statut, periode, dateFrom, dateTo, filtreSup]));

  const openDemande = (id: string) => navigate({ to: "/vpa/$id", params: { id }, search: { tab: "fiche" } });

  const recevoirUrgence = async (r: VpaRow) => {
    // "tres_urgente" correspond au niveau d'urgence maximal autorisé par la base.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("vpa_requests") as any)
      .update({ niveau_urgence: "tres_urgente", rdv_statut: "venu" })
      .eq("id", r.id);
    if (error) { toast.error(error.message); return; }
    toast.success("Patient reçu en urgence");
    navigate({ to: "/vpa/$id", params: { id: r.id }, search: { tab: "fiche" } });
  };

  const onRowClick = (r: VpaRow & { display: string }) => {
    if (r.display === "demande") setRdvFor(r);
    else openDemande(r.id);
  };

  const sansRdv = enriched.filter((r) => !r.deleted_at && !r.rdv_date && r.statut !== "annulee" && r.decision !== "validee");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [agendaMonth, setAgendaMonth] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [selectedDay, setSelectedDay] = useState<string | null>(today);

  const rdvsByDay = useMemo(() => {
    const m = new Map<string, (VpaRow & { display: string })[]>();
    enriched.forEach((r) => {
      if (!r.rdv_date || r.deleted_at || r.statut === "annulee") return;
      const arr = m.get(r.rdv_date) ?? [];
      arr.push(r); m.set(r.rdv_date, arr);
    });
    return m;
  }, [enriched]);

  const rdvsOfSelectedDay = selectedDay ? (rdvsByDay.get(selectedDay) ?? []) : [];
  const fixesJour = rdvsOfSelectedDay.length;
  const disponibleJour = Math.max(0, DAILY_CAP - fixesJour);

  // Alertes RDV imminents (J-3, J-2, J-0) sur les demandes non décidées
  const alertes = useMemo(() => {
    const t0 = new Date(today + "T00:00:00").getTime();
    const buckets: Record<0 | 2 | 3, (VpaRow & { display: string })[]> = { 0: [], 2: [], 3: [] };
    enriched.forEach((r) => {
      if (!r.rdv_date || r.deleted_at) return;
      if (r.decision) return; // décision prise
      if (r.statut === "annulee") return;
      const d = new Date(r.rdv_date + "T00:00:00").getTime();
      const days = Math.round((d - t0) / 86400000);
      if (days === 0 || days === 2 || days === 3) buckets[days as 0 | 2 | 3].push(r);
    });
    return buckets;
  }, [enriched, today]);
  const totalAlertes = alertes[0].length + alertes[2].length + alertes[3].length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary"><HeartPulse className="h-5 w-5" /></div>
        <div className="flex-1">
          <h1 className="text-xl font-semibold">Visites pré-anesthésiques</h1>
          <p className="text-sm text-muted-foreground">Demandes émises via « Prescrire des examens » ou créées depuis cette liste. Cliquez une « Demande » pour fixer le rendez-vous.</p>
        </div>
        <button onClick={() => setPickerOpen(true)} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          <CalendarClock className="h-4 w-4" /> Créer un rendez-vous VPA
          {sansRdv.length > 0 && <span className="rounded-full bg-primary-foreground/20 px-2 py-0.5 text-xs">{sansRdv.length}</span>}
        </button>
      </div>

      {/* Agenda VPA */}
      <VpaAgendaBlock
        month={agendaMonth}
        setMonth={setAgendaMonth}
        rdvsByDay={rdvsByDay}
        selectedDay={selectedDay}
        setSelectedDay={setSelectedDay}
        rdvsOfSelectedDay={rdvsOfSelectedDay}
        fixesJour={fixesJour}
        disponibleJour={disponibleJour}
        onOpen={(id) => openDemande(id)}
        onEditRdv={(r) => setRdvFor(r)}
      />

      {/* Alertes RDV VPA imminents (J-3 / J-2 / J-0) */}
      {totalAlertes > 0 && (
        <div className="rounded-md border border-rose-300 bg-rose-50 p-3">
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-rose-900">
            <AlertTriangle className="h-4 w-4" />
            Alertes RDV VPA imminents
            <span className="rounded-full bg-rose-200 px-2 py-0.5 text-xs">{totalAlertes}</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {([[0, "Aujourd'hui", "bg-rose-100 border-rose-300 text-rose-800"], [2, "Dans 2 jours", "bg-orange-100 border-orange-300 text-orange-800"], [3, "Dans 3 jours", "bg-amber-100 border-amber-300 text-amber-800"]] as const).map(([k, label, cls]) => (
              <div key={k} className={`rounded-md border ${cls} p-2`}>
                <div className="mb-1 text-xs font-semibold">{label} <span className="opacity-75">({alertes[k].length})</span></div>
                {alertes[k].length === 0 ? (
                  <div className="text-xs opacity-70">—</div>
                ) : (
                  <ul className="space-y-1">
                    {alertes[k].map((r) => (
                      <li key={r.id}>
                        <button onClick={() => openDemande(r.id)} className="w-full truncate rounded bg-white/60 px-2 py-1 text-left text-xs hover:bg-white">
                          {r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—"} · {r.rdv_heure ? r.rdv_heure.slice(0, 5) : "—"}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VPA à reprogrammer après séjour */}
      {aReprogrammer.length > 0 && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3">
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-amber-900">
            <BedDouble className="h-4 w-4" />
            VPA à reprogrammer après séjour
            <span className="rounded-full bg-amber-200 px-2 py-0.5 text-xs">{aReprogrammer.length}</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {aReprogrammer.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 rounded-md border bg-card px-3 py-2 text-sm">
                <div className="min-w-0">
                  <div className="truncate font-medium">{r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—"}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    N° {r.patient?.numero_dossier} · Exéaté le {formatDate(r.hospi_sortie)}
                  </div>
                </div>
                <button
                  onClick={() => { setRdvResetDecision(true); setRdvFor(r); }}
                  className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/5 px-2 py-1 text-xs text-primary hover:bg-primary/10"
                >
                  <CalendarClock className="h-3.5 w-3.5" /> Reprogrammer
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Compteurs par statut */}
      <div className="flex flex-wrap gap-2">
        <button onClick={() => setStatut("tous")} className={`rounded-full border px-3 py-1 text-xs ${statut === "tous" ? "bg-primary text-primary-foreground border-primary" : "bg-card"}`}>
          Tous <span className="ml-1 opacity-75">({counts.tous ?? 0})</span>
        </button>
        {Object.entries(DISPLAY_STATUS).map(([k, v]) => (
          <button key={k} onClick={() => setStatut(k)} className={`rounded-full border px-3 py-1 text-xs ${statut === k ? "bg-primary text-primary-foreground border-primary" : "bg-card"}`}>
            {v.label} <span className="ml-1 opacity-75">({counts[k] ?? 0})</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-md border bg-card p-3">
        <SmartSearch
          value={q}
          onSubmit={setQ}
          placeholder="Rechercher patient, n° dossier, téléphone, intervention…"
          loading={loading}
          resultsCount={q.trim() ? filtered.length : undefined}
          containerClassName="w-72 space-y-1.5"
        />

        <div className="flex flex-wrap items-center gap-1 ml-auto">
          <span className="text-xs text-muted-foreground mr-1">Période :</span>
          {([
            { k: "tous", l: "Toutes" },
            { k: "jour", l: "Aujourd'hui" },
            { k: "semaine", l: "Cette semaine" },
            { k: "personnalise", l: "Personnalisé" },
          ] as { k: PeriodKey; l: string }[]).map(({ k, l }) => (
            <button key={k} onClick={() => setPeriode(k)} className={`rounded-full border px-3 py-1 text-xs ${periode === k ? "bg-primary text-primary-foreground border-primary" : "bg-card"}`}>{l}</button>
          ))}
          {periode === "personnalise" && (
            <div className="flex items-center gap-1 ml-2">
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="rounded-md border bg-background px-2 py-1 text-xs" />
              <span className="text-xs">→</span>
              <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="rounded-md border bg-background px-2 py-1 text-xs" />
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-muted-foreground">
          {filtered.length} résultat{filtered.length > 1 ? "s" : ""} — Statut : <b>{statut === "tous" ? "Tous" : DISPLAY_STATUS[statut]?.label ?? statut}</b>
          {periodBounds && <> · Période : <b>{formatDate(periodBounds.from)} → {formatDate(periodBounds.to)}</b></>}
        </div>
        <div className="flex gap-2">
          <button onClick={() => exportExcel(filtered, statut, periodBounds)} disabled={filtered.length === 0} className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent disabled:opacity-50">
            <FileSpreadsheet className="h-3.5 w-3.5" /> Exporter Excel
          </button>
          <button onClick={() => exportPdf(filtered, statut, periodBounds)} disabled={filtered.length === 0} className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent disabled:opacity-50">
            <FileText className="h-3.5 w-3.5" /> Exporter PDF
          </button>
        </div>
      </div>


      <div className="overflow-x-auto rounded-lg border border-border/70 bg-card shadow-soft">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
            {statut === "validee" ? (
              <tr>
                <th className="px-3 py-2 text-left">N° dossier</th>
                <th className="px-3 py-2 text-left">Patient</th>
                <th className="px-3 py-2 text-left">Statut</th>
                <th className="px-3 py-2 text-left">Téléphone</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            ) : (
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
            )}
          </thead>
          <tbody>
            {loading && <tr><td colSpan={statut === "validee" ? 5 : 10} className="px-3 py-6 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={statut === "validee" ? 5 : 10} className="px-3 py-6 text-center text-muted-foreground">Aucune demande VPA.</td></tr>}
            {!loading && pagination.rows.map((r) => {
              const isDeleted = !!r.deleted_at;
              const tel = r.patient?.telephone_parent ?? r.patient?.telephone_urgence ?? "—";
              const statutCell = isDeleted
                ? <span className="inline-flex rounded-full bg-rose-500/15 px-2 py-0.5 text-xs font-medium text-rose-700" title={r.deletion_reason ?? ""}>Supprimé</span>
                : <StatutPill k={r.display as keyof typeof DISPLAY_STATUS} />;
              const actions = (
                <div className="flex justify-end gap-1">
                  {!isDeleted && (
                    <>
                      <button onClick={() => recevoirUrgence(r)} title="Recevoir en urgence" className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-card px-2 py-1 text-xs text-rose-700 hover:bg-rose-50">
                        <Zap className="h-3.5 w-3.5" /> Urgence
                      </button>
                      <button onClick={() => setRdvFor(r)} className="inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/5 px-2 py-1 text-xs text-primary hover:bg-primary/10">
                        <CalendarClock className="h-3.5 w-3.5" /> {r.rdv_date ? "Modifier RDV" : "Fixer RDV"}
                      </button>
                      {r.decision === "validee" && r.patient && (
                        <button
                          onClick={() => navigate({
                            to: "/interventions",
                            search: {
                              tab: "programme",
                              openProgrammer: 1,
                              patientId: r.patient!.id,
                              vpaId: r.id,
                              diagnostic: "",
                              indication: r.intervention_prevue ?? "",
                            },
                          })}
                          title="Programmer l'intervention"
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs text-emerald-700 hover:bg-emerald-100"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" /> Programmer
                        </button>
                      )}
                      <button onClick={() => openDemande(r.id)} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent">
                        <Eye className="h-3.5 w-3.5" /> Ouvrir
                      </button>
                      <button
                        onClick={() => askDelete("vpa_requests", r.id, {
                          label: `Demande VPA${r.patient ? " — " + r.patient.prenom + " " + r.patient.nom : ""}`,
                          onDone: () => reload(),
                        })}
                        title="Supprimer"
                        className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-card px-2 py-1 text-xs text-rose-700 hover:bg-rose-50"
                      ><Trash2 className="h-3.5 w-3.5" /></button>
                    </>
                  )}
                </div>
              );

              if (statut === "validee") {
                return (
                  <tr key={r.id} onClick={() => !isDeleted && onRowClick(r)} className={`border-t hover:bg-muted/30 ${isDeleted ? "opacity-60" : "cursor-pointer"} ${r.id === bestMatchId ? BEST_MATCH_ROW_CLASS : ""}`}>
                    <td className="px-3 py-2 font-mono text-xs">{r.patient?.numero_dossier}</td>
                    <td className="px-3 py-2 font-medium">{r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—"}</td>
                    <td className="px-3 py-2">{statutCell}</td>
                    <td className="px-3 py-2">{tel}</td>
                    <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>{actions}</td>
                  </tr>
                );
              }

              return (
                <tr key={r.id} onClick={() => !isDeleted && onRowClick(r)} className={`border-t hover:bg-muted/30 ${isDeleted ? "opacity-60" : "cursor-pointer"} ${r.id === bestMatchId ? BEST_MATCH_ROW_CLASS : ""}`}>
                  <td className="px-3 py-2 font-mono text-xs">{r.patient?.numero_dossier}</td>
                  <td className="px-3 py-2 font-medium">{r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—"}</td>
                  <td className="px-3 py-2">{r.patient ? ageDisplay({ date_naissance: r.patient.date_naissance }) : "—"}</td>
                  <td className="px-3 py-2">{r.intervention_prevue ?? "—"}</td>
                  <td className="px-3 py-2">{formatDate(r.created_at)}</td>
                  <td className="px-3 py-2">{r.rdv_date ? `${formatDate(r.rdv_date)}${r.rdv_heure ? " " + r.rdv_heure.slice(0,5) : ""}` : "—"}</td>
                  <td className="px-3 py-2">{r.anesthesiste_nom ?? "—"}</td>
                  <td className="px-3 py-2"><DecisionCell r={r} onOpenHospi={(id) => navigate({ to: "/hospitalisations/$id", params: { id } })} /></td>
                  <td className="px-3 py-2">{statutCell}</td>
                  <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>{actions}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!loading && <ListPagination {...pagination} />}
      </div>


      {rdvFor && (
        <RdvDialog
          row={rdvFor}
          resetDecision={rdvResetDecision}
          onClose={() => { setRdvFor(null); setRdvResetDecision(false); }}
          onSaved={async () => { setRdvFor(null); setRdvResetDecision(false); await reload(); }}
        />
      )}

      {pickerOpen && (
        <PickerDialog
          sansRdv={sansRdv}
          onClose={() => setPickerOpen(false)}
          onPickExisting={(r) => { setPickerOpen(false); setRdvFor(r); }}
          onCreated={async (r) => { setPickerOpen(false); await reload(); if (!r.rdv_date) setRdvFor(r); }}
          existingActive={enriched.filter((r) => !r.deleted_at && r.statut !== "annulee" && r.decision !== "validee" && r.decision !== "non_validee")}
        />
      )}
      {deleteDialog}
    </div>
  );
}

function PickerDialog({ sansRdv, existingActive, onClose, onPickExisting, onCreated }: {
  sansRdv: (VpaRow & { display: string })[];
  existingActive: (VpaRow & { display: string })[];
  onClose: () => void;
  onPickExisting: (r: VpaRow) => void;
  onCreated: (r: VpaRow) => void | Promise<void>;
}) {
  const createVpaFn = useServerFn(creerDemandeVpa);
  const [tab, setTab] = useState<"existing" | "new">("existing");
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [interventions, setInterventions] = useState<string[]>([]);
  const [urgence, setUrgence] = useState<"programmee" | "urgente" | "tres_urgente">("programmee");
  const [rdvDate, setRdvDate] = useState("");
  const [rdvHeure, setRdvHeure] = useState("");
  const [rdvLieu, setRdvLieu] = useState("");
  const [anes, setAnes] = useState("");
  const [creating, setCreating] = useState(false);

  const existingForPatient = patient ? existingActive.find((r) => r.patient?.id === patient.id) : null;

  const createDemande = async () => {
    if (!patient) { toast.error("Sélectionnez un patient"); return; }
    if (existingForPatient) { toast.error("Une demande VPA active existe déjà pour ce patient"); return; }
    // Si une date est saisie, on vérifie la capacité du jour (forçable)
    if (rdvDate) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { count } = await (supabase.from("vpa_requests") as any)
        .select("id", { count: "exact", head: true })
        .eq("rdv_date", rdvDate)
        .is("deleted_at", null)
        .neq("statut", "annulee");
      if ((count ?? 0) >= DAILY_CAP) {
        const ok = window.confirm(`La capacité du ${rdvDate} est atteinte (${count}/${DAILY_CAP} RDV). Forcer l'ajout d'un rendez-vous supplémentaire ?`);
        if (!ok) return;
      }
    }
    setCreating(true);
    try {
      const data = await createVpaFn({
        data: {
          patient_id: patient.id,
          intervention_prevue: serializeInterventions(interventions) || null,
          niveau_urgence: urgence,
          rdv_date: rdvDate || null,
          rdv_heure: rdvHeure || null,
          rdv_lieu: rdvLieu.trim() || null,
          anesthesiste_nom: anes.trim() || null,
        },
      });
      setCreating(false);
      toast.success(rdvDate ? "Demande VPA créée et rendez-vous fixé" : "Demande VPA créée");
      await onCreated(data as VpaRow);
    } catch (err: unknown) {
      setCreating(false);
      const message = err instanceof Error ? err.message : "Erreur lors de la création";
      toast.error(message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-2xl rounded-md border bg-card p-4 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Créer un rendez-vous VPA</h2>
          <button onClick={onClose} className="rounded-md p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
        </div>
        <div className="mb-3 flex gap-1 rounded-md border bg-muted/40 p-1 text-sm">
          <button onClick={() => setTab("existing")} className={`flex-1 rounded px-3 py-1.5 ${tab === "existing" ? "bg-card shadow-sm font-medium" : ""}`}>Demande existante ({sansRdv.length})</button>
          <button onClick={() => setTab("new")} className={`flex-1 rounded px-3 py-1.5 ${tab === "new" ? "bg-card shadow-sm font-medium" : ""}`}>Nouveau patient (sans demande)</button>
        </div>

        {tab === "existing" && (
          <>
            <p className="mb-3 text-xs text-muted-foreground">Sélectionnez la demande VPA pour laquelle programmer un rendez-vous.</p>
            <div className="max-h-96 overflow-y-auto rounded-md border">
              {sansRdv.length === 0 && <div className="px-3 py-6 text-center text-sm text-muted-foreground">Toutes les demandes VPA actives ont déjà un rendez-vous.</div>}
              {sansRdv.map((r) => (
                <button key={r.id} onClick={() => onPickExisting(r)} className="flex w-full items-center justify-between border-b px-3 py-2 text-left text-sm last:border-0 hover:bg-accent">
                  <div>
                    <div className="font-medium">{r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—"} <span className="ml-2 font-mono text-xs text-muted-foreground">{r.patient?.numero_dossier}</span></div>
                    <div className="text-xs text-muted-foreground">{r.intervention_prevue ?? "—"} · Demandée le {formatDate(r.created_at)}</div>
                  </div>
                  <CalendarClock className="h-4 w-4 text-primary" />
                </button>
              ))}
            </div>
          </>
        )}

        {tab === "new" && (
          <div className="space-y-3 max-h-[70vh] overflow-y-auto pr-1">
            <p className="text-xs text-muted-foreground">Créer une demande VPA. Renseignez date &amp; heure pour fixer immédiatement le rendez-vous, sinon laissez vide pour placer le patient en « Demande ».</p>
            <PatientPicker value={patient} onChange={setPatient} />
            {existingForPatient && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-800">
                Une demande VPA active existe déjà pour ce patient.
                <button onClick={() => onPickExisting(existingForPatient)} className="ml-2 underline">Ouvrir la demande existante</button>
              </div>
            )}
            <div className="block">
              <span className="mb-1 block text-xs font-medium text-muted-foreground">Intervention prévue</span>
              <InterventionsMultiSelect value={interventions} onChange={setInterventions} />
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted-foreground">Niveau d'urgence</span>
              <SearchableSelect value={urgence} onChange={(e) => setUrgence(e.target.value as typeof urgence)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                <option value="programmee">Programmée</option>
                <option value="urgente">Urgente</option>
                <option value="tres_urgente">Très urgente</option>
              </SearchableSelect>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">Date du RDV (optionnel)</span>
                <input type="date" value={rdvDate} onChange={(e) => setRdvDate(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">Heure</span>
                <input type="time" value={rdvHeure} onChange={(e) => setRdvHeure(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">Lieu</span>
                <input value={rdvLieu} onChange={(e) => setRdvLieu(e.target.value)} placeholder="Consultation anesthésie…" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-medium text-muted-foreground">Médecin anesthésiste-réanimateur</span>
                <input value={anes} onChange={(e) => setAnes(e.target.value)} placeholder="Dr. Nom Prénom" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={onClose} className="rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent">Annuler</button>
              <button onClick={createDemande} disabled={creating || !patient || !!existingForPatient} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
                <Save className="h-4 w-4" /> {rdvDate ? "Créer et fixer le RDV" : "Créer la demande"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


function RdvDialog({ row, onClose, onSaved, resetDecision }: { row: VpaRow; onClose: () => void; onSaved: () => void | Promise<void>; resetDecision?: boolean }) {
  const fixerRdvFn = useServerFn(fixerRdvVpa);
  const [date, setDate] = useState(resetDecision ? "" : (row.rdv_date ?? ""));
  const [heure, setHeure] = useState(resetDecision ? "" : (row.rdv_heure ?? ""));
  const [lieu, setLieu] = useState(row.rdv_lieu ?? "");
  const [anes, setAnes] = useState(row.anesthesiste_nom ?? "");
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!date) { toast.error("Date requise"); return; }
    if (!row.patient?.id) { toast.error("Patient non identifiable"); return; }
    // Vérif capacité du jour (10 RDV max, forçable)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { count } = await (supabase.from("vpa_requests") as any)
      .select("id", { count: "exact", head: true })
      .eq("rdv_date", date)
      .is("deleted_at", null)
      .neq("statut", "annulee")
      .neq("id", row.id);
    if ((count ?? 0) >= DAILY_CAP) {
      const ok = window.confirm(`La capacité du ${date} est atteinte (${count}/${DAILY_CAP} RDV). Forcer l'ajout d'un rendez-vous supplémentaire ?`);
      if (!ok) return;
    }
    setSaving(true);
    try {
      await fixerRdvFn({
        data: {
          vpa_id: row.id,
          patient_id: row.patient.id,
          rdv_date: date,
          previous_rdv_date: resetDecision ? null : (row.rdv_date || null),
          rdv_heure: heure || null,
          rdv_lieu: lieu || null,
          anesthesiste_nom: anes.trim() || null,
          reset_decision: !!resetDecision,
          intervention_prevue: row.intervention_prevue,
        },
      });
      setSaving(false);
      toast.success("Rendez-vous fixé et ajouté au calendrier");
      await onSaved();
    } catch (err: unknown) {
      setSaving(false);
      const message = err instanceof Error ? err.message : "Erreur lors de l'enregistrement";
      toast.error(message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-md border bg-card p-4 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Fixer le rendez-vous VPA</h2>
          <button onClick={onClose} className="rounded-md p-1 hover:bg-muted"><X className="h-4 w-4" /></button>
        </div>
        <p className="mb-3 text-xs text-muted-foreground">
          {row.patient ? `${row.patient.prenom} ${row.patient.nom}` : ""}
          {row.patient && ` — N° ${row.patient.numero_dossier}`}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">Date *</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">Heure</span>
            <input type="time" value={heure} onChange={(e) => setHeure(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">Lieu</span>
            <input value={lieu} onChange={(e) => setLieu(e.target.value)} placeholder="Consultation anesthésie…" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">Médecin anesthésiste-réanimateur</span>
            <input value={anes} onChange={(e) => setAnes(e.target.value)} placeholder="Dr. Nom Prénom" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent">Annuler</button>
          <button onClick={submit} disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
            <Save className="h-4 w-4" />Enregistrer
          </button>
        </div>
      </div>
    </div>
  );
}

const MOIS_LABEL = ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
const JOURS_LABEL = ["L","M","M","J","V","S","D"];

function fmtIso(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function VpaAgendaBlock({
  month, setMonth, rdvsByDay, selectedDay, setSelectedDay,
  rdvsOfSelectedDay, fixesJour, disponibleJour, onOpen, onEditRdv,
}: {
  month: { y: number; m: number };
  setMonth: (m: { y: number; m: number }) => void;
  rdvsByDay: Map<string, (VpaRow & { display: string })[]>;
  selectedDay: string | null;
  setSelectedDay: (d: string) => void;
  rdvsOfSelectedDay: (VpaRow & { display: string })[];
  fixesJour: number;
  disponibleJour: number;
  onOpen: (id: string) => void;
  onEditRdv: (r: VpaRow) => void;
}) {
  const first = new Date(month.y, month.m, 1);
  const dow = (first.getDay() + 6) % 7; // lundi = 0
  const daysInMonth = new Date(month.y, month.m + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < dow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  const prev = () => { const d = new Date(month.y, month.m - 1, 1); setMonth({ y: d.getFullYear(), m: d.getMonth() }); };
  const next = () => { const d = new Date(month.y, month.m + 1, 1); setMonth({ y: d.getFullYear(), m: d.getMonth() }); };
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="grid gap-3 rounded-md border bg-card p-3 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button onClick={prev} className="rounded-md border bg-card p-1 hover:bg-accent"><ChevronLeft className="h-4 w-4" /></button>
            <div className="text-sm font-semibold">{MOIS_LABEL[month.m]} {month.y}</div>
            <button onClick={next} className="rounded-md border bg-card p-1 hover:bg-accent"><ChevronRight className="h-4 w-4" /></button>
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span>Capacité/jour : <b className="text-foreground">{DAILY_CAP}</b></span>
            <span className="text-emerald-700">Fixés : <b>{fixesJour}</b></span>
            <span className={disponibleJour === 0 ? "text-rose-700" : disponibleJour <= 3 ? "text-amber-700" : "text-sky-700"}>
              Disponibles : <b>{disponibleJour}</b>
            </span>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] uppercase text-muted-foreground">
          {JOURS_LABEL.map((j, i) => <div key={i}>{j}</div>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {cells.map((d, i) => {
            if (d === null) return <div key={i} className="h-14 rounded-md bg-transparent" />;
            const iso = fmtIso(month.y, month.m, d);
            const count = rdvsByDay.get(iso)?.length ?? 0;
            const isToday = iso === today;
            const isSelected = iso === selectedDay;
            const tone =
              count === 0 ? "bg-card hover:bg-accent" :
              count < DAILY_CAP * 0.7 ? "bg-sky-50 hover:bg-sky-100" :
              count < DAILY_CAP ? "bg-amber-50 hover:bg-amber-100" :
              "bg-rose-50 hover:bg-rose-100";
            return (
              <button
                key={i}
                onClick={() => setSelectedDay(iso)}
                className={`relative h-14 rounded-md border p-1 text-left transition ${tone} ${isSelected ? "ring-2 ring-primary" : ""} ${isToday ? "border-primary/50" : ""}`}
              >
                <div className={`text-xs ${isToday ? "font-bold text-primary" : ""}`}>{d}</div>
                {count > 0 && (
                  <div className="absolute bottom-1 right-1 flex items-center gap-1">
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${count >= DAILY_CAP ? "bg-rose-600 text-white" : count >= DAILY_CAP * 0.7 ? "bg-amber-500 text-white" : "bg-emerald-600 text-white"}`}>
                      {count}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-md border bg-background p-2">
        <div className="mb-2 flex items-center justify-between border-b pb-2">
          <div>
            <div className="text-xs uppercase text-muted-foreground">Rendez-vous du</div>
            <div className="text-sm font-semibold">{selectedDay ? formatDate(selectedDay) : "—"}</div>
          </div>
          <div className="text-right text-xs">
            <div className="text-emerald-700">{fixesJour} fixé{fixesJour > 1 ? "s" : ""}</div>
            <div className={disponibleJour === 0 ? "text-rose-700" : "text-sky-700"}>{disponibleJour} dispo.</div>
          </div>
        </div>
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {rdvsOfSelectedDay.length === 0 && (
            <div className="py-6 text-center text-xs text-muted-foreground">Aucun rendez-vous ce jour.</div>
          )}
          {rdvsOfSelectedDay
            .slice()
            .sort((a, b) => (a.rdv_heure ?? "").localeCompare(b.rdv_heure ?? ""))
            .map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 rounded-md border bg-card px-2 py-1.5 text-xs">
                <div className="min-w-0">
                  <div className="truncate font-medium">
                    {r.rdv_heure ? <span className="mr-2 font-mono text-primary">{r.rdv_heure.slice(0, 5)}</span> : null}
                    {r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—"}
                  </div>
                  <div className="truncate text-muted-foreground">{r.intervention_prevue ?? "—"}</div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <StatutPill k={r.display as keyof typeof DISPLAY_STATUS} />
                  <button onClick={() => onEditRdv(r)} title="Modifier RDV" className="rounded-md border bg-card px-1.5 py-1 hover:bg-accent"><CalendarClock className="h-3 w-3" /></button>
                  <button onClick={() => onOpen(r.id)} title="Ouvrir" className="rounded-md border bg-card px-1.5 py-1 hover:bg-accent"><Eye className="h-3 w-3" /></button>
                </div>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}

