import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Download, Printer, Save } from "lucide-react";
import { toast } from "sonner";
import { generatePrescriptionPdf } from "@/lib/prescriptions-pdf";
import { SpecialtyPrescriptionDialog } from "@/components/SpecialtyPrescriptionDialog";
import { PathologieCombobox } from "@/components/PathologieCombobox";
import { InterventionsMultiSelect, serializeInterventions } from "@/components/InterventionsMultiSelect";
import type { SpecialtyKind } from "@/lib/specialty-prescription-pdf";



type Examen = { id: string; nom: string; categorie: "laboratoire" | "imagerie" };
type Tab = "laboratoire" | "imagerie" | "vpa";

export function PrescriptionDialog({
  open,
  onClose,
  patientId,
  patientLabel,
  diagnosticPrincipal,
  motif,
  consultationId,
  hospitalisationId,
  defaultTab,
}: {
  open: boolean;
  onClose: () => void;
  patientId: string;
  patientLabel: string;
  diagnosticPrincipal: string | null;
  motif?: string | null;
  consultationId?: string;
  hospitalisationId?: string;
  defaultTab?: Tab;
}) {
  const [type, setType] = useState<Tab>(defaultTab ?? "laboratoire");
  const [catalogue, setCatalogue] = useState<Examen[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [custom, setCustom] = useState("");
  const [extras, setExtras] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  // VPA fields (enrichis : demande complète)
  const [dateVpa, setDateVpa] = useState(new Date().toISOString().slice(0, 10));
  const [vpaInterventionPrevue, setVpaInterventionPrevue] = useState("");
  const [vpaDiagnostic, setVpaDiagnostic] = useState(diagnosticPrincipal ?? "");
  const [vpaDiagnosticPrefilled, setVpaDiagnosticPrefilled] = useState(false);
  const [vpaUrgence, setVpaUrgence] = useState<"programmee" | "urgente" | "tres_urgente">("programmee");
  const [vpaDateSouhaitee, setVpaDateSouhaitee] = useState("");
  const [vpaPoids, setVpaPoids] = useState("");
  const [vpaObservations, setVpaObservations] = useState("");

  // Types d'intervention (combobox partagé avec le module Intervention)
  const [interventionTypes, setInterventionTypes] = useState<string[]>([]);
  const [interventionTypeOpen, setInterventionTypeOpen] = useState(false);
  const [interventionTypeQ, setInterventionTypeQ] = useState("");
  const interventionTypeRef = useRef<HTMLDivElement>(null);


  // Infos patient / chirurgien préremplies
  const [patientInfo, setPatientInfo] = useState<{
    numero_dossier?: string | null;
    nom?: string | null;
    prenom?: string | null;
    sexe?: string | null;
    date_naissance?: string | null;
    poids?: number | null;
  } | null>(null);
  const [chirurgienLabel, setChirurgienLabel] = useState<string>("");
  const [vpaActive, setVpaActive] = useState<{ id: string; statut: string } | null>(null);

  const [specialty, setSpecialty] = useState<SpecialtyKind | null>(null);

  useEffect(() => {
    if (!open) return;
    (async () => {
      const { data } = await supabase.from("catalogue_examens").select("id,nom,categorie").eq("actif", true).order("nom");
      setCatalogue((data ?? []) as Examen[]);

      // Patient
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: p } = await (supabase.from("patients") as any)
        .select("numero_dossier,nom,prenom,sexe,date_naissance")
        .eq("id", patientId)
        .maybeSingle();
      if (p) {
        setPatientInfo(p);
      }

      // Chirurgien (utilisateur courant)
      const { data: u } = await supabase.auth.getUser();
      if (u.user?.id) {
        const { data: prof } = await supabase.from("profiles").select("prenom,nom").eq("id", u.user.id).maybeSingle();
        const label = [prof?.prenom, prof?.nom].filter(Boolean).join(" ").trim() || u.user.email || "";
        setChirurgienLabel(label);
      }

      // VPA active existante pour ce patient ?
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: existing } = await (supabase.from("vpa_requests") as any)
        .select("id,statut")
        .eq("patient_id", patientId)
        .in("statut", ["rdv_non_fixe", "rdv_fixe", "vpa_en_cours"])
        .limit(1)
        .maybeSingle();
      setVpaActive(existing ?? null);

      // Types d'intervention (source partagée avec le module Intervention)
      const { data: ti } = await supabase.from("types_interventions").select("nom").order("nom");
      setInterventionTypes((ti ?? []).map((d: { nom: string }) => d.nom));

      // Pré-remplissage du diagnostic : prop si fournie, sinon dernière consultation
      if (diagnosticPrincipal) {
        setVpaDiagnostic((v) => v || diagnosticPrincipal);
        setVpaDiagnosticPrefilled(false);
      } else {
        const { data: lastC } = await supabase
          .from("consultations")
          .select("diagnostic_principal")
          .eq("patient_id", patientId)
          .is("deleted_at", null)
          .not("diagnostic_principal", "is", null)
          .order("date_consultation", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (lastC?.diagnostic_principal) {
          setVpaDiagnostic((v) => v || lastC.diagnostic_principal || "");
          setVpaDiagnosticPrefilled(true);
        }
      }
    })();
  }, [open, patientId, diagnosticPrincipal]);


  // Fermer le dropdown types au clic extérieur
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (interventionTypeRef.current && !interventionTypeRef.current.contains(e.target as Node)) setInterventionTypeOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const filteredInterventionTypes = useMemo(() => {
    const q = interventionTypeQ.trim().toLowerCase();
    return q ? interventionTypes.filter((t) => t.toLowerCase().includes(q)) : interventionTypes;
  }, [interventionTypes, interventionTypeQ]);
  const canAddInterventionType = interventionTypeQ.trim() && !interventionTypes.some((t) => t.toLowerCase() === interventionTypeQ.trim().toLowerCase());

  const ajouterInterventionType = async () => {
    const nom = interventionTypeQ.trim();
    if (!nom) return;
    const { error } = await supabase.from("types_interventions").insert({ nom });
    if (error) return toast.error(error.message);
    setInterventionTypes((t) => [...t, nom].sort());
    setVpaInterventionPrevue(nom);
    setInterventionTypeQ("");
    setInterventionTypeOpen(false);
  };


  const ageStr = useMemo(() => {
    if (!patientInfo?.date_naissance) return "";
    const d = new Date(patientInfo.date_naissance);
    const diff = Date.now() - d.getTime();
    const years = Math.floor(diff / (365.25 * 24 * 3600 * 1000));
    return years >= 0 ? `${years} ans` : "";
  }, [patientInfo?.date_naissance]);

  const list = useMemo(
    () => catalogue.filter((e) => type !== "vpa" && e.categorie === type),
    [catalogue, type]
  );
  const examensFinals = useMemo(() => {
    const names = list.filter((e) => selected.has(e.id)).map((e) => e.nom);
    return [...names, ...extras];
  }, [list, selected, extras]);

  const toggle = (id: string) => {
    setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };

  const ajouterCustom = async () => {
    const nom = custom.trim();
    if (!nom || type === "vpa") return;
    const { data, error } = await supabase.from("catalogue_examens").insert({ nom, categorie: type }).select("id,nom,categorie").single();
    if (error && !error.message.includes("duplicate")) {
      setExtras((x) => [...x, nom]); setCustom(""); return;
    }
    if (data) {
      setCatalogue((c) => [...c, data as Examen]);
      setSelected((s) => { const n = new Set(s); n.add(data.id); return n; });
    } else {
      setExtras((x) => [...x, nom]);
    }
    setCustom("");
  };

  const reset = () => { setSelected(new Set()); setExtras([]); setCustom(""); setNotes(""); };

  const buildPdf = () => generatePrescriptionPdf({
    patientId,
    type,
    examens: examensFinals,
    diagnosticPrincipal,
    notes: notes || null,
    date: type === "vpa" ? dateVpa : date,
    vpa: type === "vpa" ? { numero: null, date: dateVpa || null, decision: "encours", anesthesiste: null } : null,
  });

  const DEFAULT_EXAM_ITEMS: { code: string; libelle: string }[] = [
    { code: "nfs", libelle: "NFS" },
    { code: "groupe", libelle: "Groupe sanguin / Rhésus" },
    { code: "coag", libelle: "Bilan de coagulation" },
    { code: "glycemie", libelle: "Glycémie" },
    { code: "iono", libelle: "Ionogramme sanguin" },
    { code: "creat", libelle: "Créatininémie" },
    { code: "ecg", libelle: "ECG" },
    { code: "rx_thorax", libelle: "Radiographie thoracique" },
    { code: "echo", libelle: "Échographie" },
    { code: "scanner", libelle: "Scanner" },
    { code: "irm", libelle: "IRM" },
    { code: "autre", libelle: "Autres examens" },
  ];

  const enregistrer = async () => {
    if (type !== "vpa" && examensFinals.length === 0) return toast.error("Sélectionnez au moins un examen");
    if (type === "vpa" && !vpaInterventionPrevue.trim()) return toast.error("Indiquez l'intervention prévue");
    if (type === "vpa" && vpaActive) return toast.error("Une demande de VPA est déjà en cours pour ce patient. Attendez la décision (validée, non validée, reportée) ou son annulation avant d'en créer une nouvelle.");
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const payload: Record<string, unknown> = {
        patient_id: patientId,
        consultation_id: consultationId ?? null,
        hospitalisation_id: hospitalisationId ?? null,
        type,
        date_prescription: type === "vpa" ? dateVpa : date,
        diagnostic_principal: diagnosticPrincipal,
        examens: type === "vpa" ? [] : examensFinals,
        notes: type === "vpa" ? (vpaObservations || null) : (notes || null),
        numero_vpa: null,
        date_vpa: type === "vpa" ? (dateVpa || null) : null,
        decision_vpa: null,
        anesthesiste_vpa: null,
        created_by: u.user?.id,
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: pres, error } = await (supabase.from("prescriptions") as any).insert(payload).select("id").single();
      if (error) throw error;

      if (type === "vpa") {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: vpa, error: vpaErr } = await (supabase.from("vpa_requests") as any).insert({
          prescription_id: pres?.id ?? null,
          patient_id: patientId,
          consultation_id: consultationId ?? null,
          intervention_prevue: vpaInterventionPrevue.trim(),
          chirurgien_id: u.user?.id ?? null,
          diagnostic: vpaDiagnostic.trim() || null,
          niveau_urgence: vpaUrgence,
          date_intervention_souhaitee: vpaDateSouhaitee || null,
          observations_chirurgien: vpaObservations || null,
          poids_demande: vpaPoids ? Number(vpaPoids) : null,
          created_by: u.user?.id ?? null,
        }).select("id").single();
        if (vpaErr) throw vpaErr;
        if (vpa?.id) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          await (supabase.from("vpa_exam_items") as any).insert(
            DEFAULT_EXAM_ITEMS.map((it) => ({ vpa_id: vpa.id, code: it.code, libelle: it.libelle }))
          );
        }
      }
      toast.success(type === "vpa" ? "Demande VPA enregistrée" : "Prescription enregistrée");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally { setSaving(false); }
  };


  const telecharger = async () => {
    const doc = await buildPdf();
    doc.save(`${type}_${type === "vpa" ? dateVpa : date}.pdf`);
  };

  const imprimer = async () => {
    const doc = await buildPdf();
    doc.autoPrint();
    const url = doc.output("bloburl");
    window.open(url, "_blank");
  };

  const tabs: { v: Tab; label: string }[] = [
    { v: "laboratoire", label: "Laboratoire" },
    { v: "imagerie", label: "Imagerie" },
    { v: "vpa", label: "VPA" },
  ];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {type === "vpa" ? `Visite pré-anesthésique — ${patientLabel}` : `Prescrire des examens — ${patientLabel}`}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-2 border-b">
            {tabs.map((t) => (
              <button key={t.v} onClick={() => { setType(t.v); reset(); }} className={`border-b-2 px-3 py-2 text-sm font-medium ${type === t.v ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>{t.label}</button>
            ))}
            {type !== "vpa" && (
              <div className="ml-auto">
                <label className="flex items-center gap-2 text-xs">
                  Date : <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-md border bg-background px-2 py-1 text-sm" />
                </label>
              </div>
            )}
          </div>

          {diagnosticPrincipal && type !== "vpa" && (
            <div className="rounded-md bg-secondary/40 px-3 py-2 text-sm"><b>Diagnostic principal :</b> {diagnosticPrincipal}</div>
          )}

          {type === "vpa" ? (
            <div className="space-y-3">
              <div className="rounded-md bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
                La VPA sera créée et transmise au médecin anesthésiste-réanimateur. Vous suivrez son statut dans le module <b>VPA</b>.
              </div>
              {vpaActive && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  Une demande de VPA est <b>déjà en cours</b> pour ce patient (statut : {vpaActive.statut}). Vous ne pouvez pas en créer une nouvelle tant qu'elle n'est pas validée, non validée, reportée ou annulée.
                </div>
              )}

              {/* Infos patient préremplies (lecture seule) */}
              <div className="rounded-md border bg-card px-3 py-2 text-sm">
                <div className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Patient</div>
                <div className="grid gap-x-4 gap-y-1 sm:grid-cols-3">
                  <div><span className="text-muted-foreground">N° dossier :</span> <b>{patientInfo?.numero_dossier ?? "—"}</b></div>
                  <div className="sm:col-span-2"><span className="text-muted-foreground">Nom & prénom :</span> <b>{[patientInfo?.nom, patientInfo?.prenom].filter(Boolean).join(" ") || patientLabel}</b></div>
                  <div><span className="text-muted-foreground">Âge :</span> <b>{ageStr || "—"}</b></div>
                  <div><span className="text-muted-foreground">Sexe :</span> <b>{patientInfo?.sexe ?? "—"}</b></div>
                  <div><span className="text-muted-foreground">Chirurgien demandeur :</span> <b>{chirurgienLabel || "—"}</b></div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium">Date de la demande</span>
                  <input type="date" value={dateVpa} onChange={(e) => setDateVpa(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
                </label>
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-medium">Niveau d'urgence</span>
                  <select value={vpaUrgence} onChange={(e) => setVpaUrgence(e.target.value as typeof vpaUrgence)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                    <option value="programmee">Programmée</option>
                    <option value="urgente">Urgente</option>
                    <option value="tres_urgente">Très urgente</option>
                  </select>
                </label>
                <div className="sm:col-span-2" ref={interventionTypeRef}>
                  <span className="mb-1 block text-xs font-medium">Intervention prévue *</span>
                  <div className="rounded-md border bg-background">
                    <input
                      value={vpaInterventionPrevue ? vpaInterventionPrevue : interventionTypeQ}
                      onChange={(e) => { setVpaInterventionPrevue(""); setInterventionTypeQ(e.target.value); setInterventionTypeOpen(true); }}
                      onFocus={() => setInterventionTypeOpen(true)}
                      placeholder="Sélectionner ou saisir…"
                      className="w-full bg-transparent px-3 py-2 text-sm outline-none"
                    />
                    {interventionTypeOpen && (
                      <div className="max-h-48 overflow-y-auto border-t">
                        {filteredInterventionTypes.map((t) => (
                          <button type="button" key={t} onClick={() => { setVpaInterventionPrevue(t); setInterventionTypeQ(""); setInterventionTypeOpen(false); }} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-accent">{t}</button>
                        ))}
                        {filteredInterventionTypes.length === 0 && !canAddInterventionType && <div className="px-3 py-2 text-xs text-muted-foreground">Aucun résultat.</div>}
                        {canAddInterventionType && <button type="button" onClick={ajouterInterventionType} className="block w-full px-3 py-2 text-left text-sm text-primary hover:bg-accent">+ Ajouter « {interventionTypeQ.trim()} »</button>}
                      </div>
                    )}
                  </div>
                </div>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium">Date souhaitée</span>
                  <input type="date" value={vpaDateSouhaitee} onChange={(e) => setVpaDateSouhaitee(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
                </label>
                <div className="sm:col-span-2">
                  <PathologieCombobox label="Diagnostic" value={vpaDiagnostic} onChange={(v) => { setVpaDiagnostic(v); setVpaDiagnosticPrefilled(false); }} placeholder="Choisir ou saisir un diagnostic…" />
                  {vpaDiagnosticPrefilled && <span className="mt-1 block text-xs text-muted-foreground">Pré-rempli depuis la dernière consultation</span>}
                </div>


                <label className="block">
                  <span className="mb-1 block text-xs font-medium">Poids (kg)</span>
                  <input type="number" step="0.1" value={vpaPoids} onChange={(e) => setVpaPoids(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
                </label>
                <label className="block sm:col-span-3">
                  <span className="mb-1 block text-xs font-medium">Observations du chirurgien</span>
                  <textarea value={vpaObservations} onChange={(e) => setVpaObservations(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
                </label>
              </div>
            </div>

          ) : (
            <>
              <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto rounded-md border p-3">
                {list.map((e) => (
                  <label key={e.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggle(e.id)} />
                    {e.nom}
                  </label>
                ))}
                {list.length === 0 && <div className="col-span-2 text-center text-sm text-muted-foreground">Catalogue vide.</div>}
              </div>

              {extras.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {extras.map((x) => (
                    <span key={x} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">+ {x}</span>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Ajouter un examen non listé…" className="flex-1 rounded-md border bg-background px-3 py-2 text-sm" />
                <button onClick={ajouterCustom} className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent"><Plus className="h-4 w-4" />Ajouter</button>
              </div>
            </>
          )}

          {type !== "vpa" && (
            <label className="block">
              <span className="mb-1 block text-xs font-medium">Renseignements cliniques / Notes</span>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            </label>
          )}


          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-secondary/30 px-3 py-2 text-xs">
            <span className="font-medium">Autres prescriptions :</span>
            <button onClick={() => setSpecialty("platre")} className="rounded border bg-card px-2 py-1 hover:bg-accent">+ Plâtre</button>
            <button onClick={() => setSpecialty("kine")} className="rounded border bg-card px-2 py-1 hover:bg-accent">+ Kinésithérapie</button>
            <button onClick={() => setSpecialty("dilatation")} className="rounded border bg-card px-2 py-1 hover:bg-accent">+ Dilatations</button>
          </div>
        </div>

        <DialogFooter className="flex-wrap gap-2">
          <button onClick={onClose} className="rounded-md border px-4 py-2 text-sm">Fermer</button>
          <button onClick={enregistrer} disabled={saving || (type === "vpa" && !!vpaActive)} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent disabled:opacity-60"><Save className="h-4 w-4" />Enregistrer</button>
          <button onClick={imprimer} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent"><Printer className="h-4 w-4" />Imprimer</button>
          <button onClick={telecharger} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90"><Download className="h-4 w-4" />Télécharger PDF</button>
        </DialogFooter>
      </DialogContent>
      {specialty && (
        <SpecialtyPrescriptionDialog
          open={true}
          onClose={() => setSpecialty(null)}
          patientId={patientId}
          patientLabel={patientLabel}
          diagnostic={diagnosticPrincipal}
          indication={motif ?? null}
          kind={specialty}
          consultationId={consultationId}
          hospitalisationId={hospitalisationId}
        />
      )}
    </Dialog>
  );
}
