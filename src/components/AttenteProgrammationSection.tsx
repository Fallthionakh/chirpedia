import { sortByPatientName } from "@/lib/patient-sort";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarPlus, Trash2, UserPlus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { NouveauPatientInline } from "@/components/NouveauPatientInline";
import { PathologieCombobox } from "@/components/PathologieCombobox";
import { SmartSearch } from "@/components/SmartSearch";
import { ListPagination } from "@/components/ListPagination";
import { useListPagination } from "@/hooks/use-list-pagination";
import { BEST_MATCH_ROW_CLASS, bestScoreIndex, searchAndScore } from "@/lib/smart-search";
import { formatDate, ageDisplay } from "@/lib/medical";
import { addToWaitingList, type WaitingRow } from "@/lib/attente-programmation";
import { loadVpaNumbers } from "@/lib/load-vpa-numbers";
import { vpaDisplay, vpaLabel, type VpaDisplay } from "@/lib/vpa-number";
import { VpaBadge } from "@/components/VpaBadge";

export function AttenteProgrammationSection({ canWrite, onProgrammer }: { canWrite: boolean; onProgrammer: (r: WaitingRow) => void }) {
  const [rows, setRows] = useState<WaitingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [diagnostic, setDiagnostic] = useState("");
  const [indication, setIndication] = useState("");
  const [note, setNote] = useState("");
  const [newPatient, setNewPatient] = useState(false);
  const [vpa, setVpa] = useState<Map<string, VpaDisplay>>(new Map());

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from("attente_programmation")
      .select("id,patient_id,diagnostic,indication,note,created_at,patient:patients(id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent,date_naissance,tranche_age,sexe)")
      .eq("statut", "en_attente").order("created_at", { ascending: true }).limit(1000);
    setLoading(false);
    if (error) return toast.error("Impossible de charger la liste d'attente");
    const list = (data ?? []) as unknown as WaitingRow[];
    setRows(list);
    try {
      const numbers = await loadVpaNumbers(list.map((r) => r.patient_id));
      setVpa(new Map(list.map((r) => [r.patient_id, vpaDisplay({}, r.patient_id, numbers.programmes, numbers.vpas)])));
    } catch { toast.error("Impossible de récupérer les numéros de VPA"); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const scored = useMemo(() => searchAndScore(rows, q, [
    { get: (r) => r.patient?.prenom, weight: 2 }, { get: (r) => r.patient?.nom, weight: 2 },
    { get: (r) => r.patient?.numero_dossier, mode: "identifier", weight: 3 },
    { get: (r) => r.patient?.ancien_numero_dossier, mode: "identifier", weight: 2 },
    { get: (r) => r.patient?.telephone_parent, mode: "identifier" },
    { get: (r) => r.diagnostic }, { get: (r) => r.indication }, { get: (r) => r.note },
    { get: (r) => { const d = vpa.get(r.patient_id); return d ? [vpaLabel(d.primary), ...d.others].join(" ") : ""; }, mode: "identifier", weight: 2 },
  ]), [rows, q, vpa]);
  const list = sortByPatientName(scored.map((s) => s.row), (r) => r.patient);
  const best = q.trim() ? list[bestScoreIndex(scored)]?.id : undefined;
  const pagination = useListPagination(list, q);
  const waitingIds = useMemo(() => rows.map((r) => r.patient_id), [rows]);

  const ajouter = async () => {
    if (!patient) return toast.error("Choisissez un patient");
    const res = await addToWaitingList([patient.id], { diagnostic, indication, note });
    if (res.error) return toast.error(res.error);
    toast.success(res.added ? "Patient ajouté à la liste d'attente" : "Ce patient est déjà en attente de programmation");
    setPatient(null); setDiagnostic(""); setIndication(""); setNote(""); setAdding(false); void load();
  };
  const retirer = async (r: WaitingRow) => {
    if (!window.confirm(`Retirer ${r.patient?.prenom ?? ""} ${r.patient?.nom ?? ""} de la liste d'attente ?`)) return;
    const { error } = await supabase.from("attente_programmation").update({ statut: "retire" }).eq("id", r.id);
    if (error) return toast.error("Retrait impossible");
    toast.success("Retiré de la liste d'attente"); void load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Patients en règle qui attendent d'être programmés, du plus ancien au plus récent.</p>
        {canWrite && <button onClick={() => setAdding((v) => !v)} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"><UserPlus className="h-4 w-4" />Ajouter un patient</button>}
      </div>
      {adding && (
        <div className="space-y-3 rounded-lg border bg-card p-4">
          {newPatient ? (
            <NouveauPatientInline onCancel={() => setNewPatient(false)} onCreated={(p) => { setPatient(p); setNewPatient(false); }} />
          ) : (
            <>
              <PatientPicker value={patient} onChange={setPatient} excludeIds={waitingIds} />
              {!patient && <button type="button" onClick={() => setNewPatient(true)} className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary hover:bg-primary/20"><UserPlus className="h-3.5 w-3.5" />Patient absent ? Créer un nouveau patient</button>}
            </>
          )}
          <p className="text-xs text-muted-foreground">Les patients déjà en attente ne sont pas proposés : un patient ne peut figurer qu'une fois dans la liste.</p>
          <PathologieCombobox label="Diagnostic" value={diagnostic} onChange={setDiagnostic} />
          <label className="block"><span className="mb-1 block text-xs font-medium">Indication opératoire</span><textarea value={indication} onChange={(e) => setIndication(e.target.value)} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          <label className="block"><span className="mb-1 block text-xs font-medium">Note</span><input value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          <div className="flex justify-end gap-2"><button onClick={() => setAdding(false)} className="rounded-md border px-3 py-2 text-sm">Annuler</button><button onClick={() => void ajouter()} className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">Mettre en attente</button></div>
        </div>
      )}
      <SmartSearch value={q} onSubmit={setQ} placeholder="Rechercher : nom, prénom, n° dossier, ancien n°, téléphone, N° VPA, diagnostic, indication…" resultsCount={q.trim() ? list.length : undefined} totalCount={rows.length} loading={loading} />
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-secondary/40 text-left text-xs uppercase text-muted-foreground">
            <tr><th className="px-3 py-3">En attente depuis</th><th className="px-3 py-3">Patient</th><th className="px-3 py-3">Âge</th><th className="px-3 py-3">N° dossier</th><th className="px-3 py-3">N° VPA</th><th className="px-3 py-3">Diagnostic</th><th className="px-3 py-3">Indication</th><th className="px-3 py-3">Note</th><th className="px-3 py-3 text-right">Actions</th></tr>
          </thead>
          <tbody className="divide-y">
            {!loading && list.length === 0 && <tr><td colSpan={9} className="p-8 text-center text-muted-foreground">Aucun patient en attente de programmation.</td></tr>}
            {pagination.rows.map((r) => (
              <tr key={r.id} className={r.id === best ? BEST_MATCH_ROW_CLASS : "hover:bg-accent/40"}>
                <td className="px-3 py-3 whitespace-nowrap">{formatDate(r.created_at.slice(0, 10))}</td>
                <td className="px-3 py-3 font-medium">{r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—"}{r.patient?.ancien_numero_dossier && <div className="text-xs font-normal text-muted-foreground">ancien : {r.patient.ancien_numero_dossier}</div>}</td>
                <td className="px-3 py-3 whitespace-nowrap">{r.patient ? ageDisplay(r.patient) : "—"}</td>
                <td className="px-3 py-3 font-mono text-xs">{r.patient?.numero_dossier ?? "—"}</td>
                <td className="px-3 py-3 text-xs">{(() => { const d = vpa.get(r.patient_id); return <VpaBadge value={d?.primary ?? {}} others={d?.others ?? []} emptyLabel="VPA à faire" />; })()}</td>
                <td className="px-3 py-3 max-w-[200px]"><span className="line-clamp-2">{r.diagnostic || "—"}</span></td>
                <td className="px-3 py-3 max-w-[200px]"><span className="line-clamp-2">{r.indication || "—"}</span></td>
                <td className="px-3 py-3 max-w-[160px]"><span className="line-clamp-2">{r.note || "—"}</span></td>
                <td className="px-3 py-3"><div className="flex justify-end gap-1">
                  {canWrite && <button onClick={() => onProgrammer(r)} title="Programmer" className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"><CalendarPlus className="h-4 w-4" />Programmer</button>}
                  {canWrite && <button onClick={() => void retirer(r)} title="Retirer" className="rounded p-1 text-destructive hover:bg-accent"><Trash2 className="h-4 w-4" /></button>}
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ListPagination {...pagination} />
    </div>
  );
}
