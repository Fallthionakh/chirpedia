import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { zodValidator } from "@tanstack/zod-adapter";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ArrowLeft, Save, AlertTriangle, Stethoscope, BedDouble, Check, CalendarPlus, FolderOpen, ClipboardList } from "lucide-react";
import { STRUCTURES_REFERENCE, TRANCHES_AGE, typeFromTranche, trancheFromAgeUnit, sexeLabel, calculerAge, trancheLabel } from "@/lib/medical";
import { BackButton } from "@/components/BackButton";
import { RendezVousDialog } from "@/components/RendezVousDialog";

const searchSchema = z.object({
  rdv_date: z.string().optional(),
  rdv_heure: z.string().optional(),
  rdv_type: z.enum(["consultation", "hospitalisation", "intervention", "autre"]).optional(),
});

export const Route = createFileRoute("/_authenticated/patients/nouveau")({
  head: () => ({ meta: [{ title: "Nouveau patient — CHIRPED" }] }),
  validateSearch: zodValidator(searchSchema),
  component: NouveauPatient,
});

type Doublon = { id: string; prenom: string; nom: string; numero_dossier: string; personne_a_contacter: string | null; telephone_parent: string | null };
type PatientRow = { id: string; prenom: string; nom: string; numero_dossier: string; ancien_numero_dossier: string | null; sexe: string | null; date_naissance: string | null; tranche_age: string | null; telephone_parent: string | null };
type Visit = { kind: "consultation" | "hospitalisation" | "vpa"; date: string; statut: string };
type Match = PatientRow & { visit: Visit | null };

function NouveauPatient() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [saving, setSaving] = useState(false);
  const [doublons, setDoublons] = useState<Doublon[] | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [phoneMatches, setPhoneMatches] = useState<Match[]>([]);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [rdvCreated, setRdvCreated] = useState(false);
  const [ageMode, setAgeMode] = useState<"ddn" | "tranche" | "num">("ddn");
  const [ageAns, setAgeAns] = useState<string>("");
  const [ageMois, setAgeMois] = useState<string>("");
  const [ageInconnu, setAgeInconnu] = useState<boolean>(false);
  const [form, setForm] = useState({
    ancien_numero_dossier: "",
    prenom: "",
    nom: "",
    sexe: "M" as "M" | "F" | "I",
    date_naissance: "",
    tranche_age: "" as "" | "0_28j" | "29j_35m" | "3_6a" | "7_11a" | "12_15a" | "0j_15a" | "inconnu",
    adresse: "",
    telephone_parent: "",
    personne_a_contacter: "",
    telephone_urgence: "",
    couverture_medicale: "",
    structure_reference: "" as string,
    atcd_medicaux: "",
    atcd_chirurgicaux: "",
    atcd_allergiques: "",
    atcd_medicamenteux: "",
    atcd_familiaux_malformations: "",
    atcd_familiaux_hereditaires: "",
    atcd_familiaux_autres: "",
  });

  // Tranche calculée
  const trancheCalculee = ageMode === "num"
    ? (ageInconnu
        ? "inconnu"
        : ((ageAns || ageMois)
            ? trancheFromAgeUnit((Number(ageAns) || 0) * 12 + (Number(ageMois) || 0), "mois")
            : null))
    : ageMode === "ddn"
      ? (form.date_naissance
          ? trancheFromAgeUnit(
              Math.max(0, Math.floor((Date.now() - new Date(form.date_naissance).getTime()) / (1000 * 60 * 60 * 24 * 30.4375))),
              "mois",
            )
          : null)
      : null;


  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  // Recherche des visites des patients candidats
  const enrichWithVisits = async (list: PatientRow[]): Promise<Match[]> => {
    if (list.length === 0) return [];
    const ids = list.map((p) => p.id);
    const [c, h, v] = await Promise.all([
      supabase.from("consultations").select("patient_id,date_consultation,statut,created_at").in("patient_id", ids).is("deleted_at", null).order("created_at", { ascending: false }),
      supabase.from("hospitalisations").select("patient_id,date_entree,hospitalization_status,created_at").in("patient_id", ids).is("deleted_at", null).order("created_at", { ascending: false }),
      supabase.from("prescriptions").select("patient_id,date_prescription,decision_vpa,created_at").in("patient_id", ids).eq("type", "vpa").is("deleted_at", null).order("created_at", { ascending: false }),
    ]);
    const latest = new Map<string, Visit>();
    const consider = (pid: string, candidate: Visit) => {
      const cur = latest.get(pid);
      if (!cur || candidate.date > cur.date) latest.set(pid, candidate);
    };
    (c.data ?? []).forEach((r) => consider(r.patient_id, { kind: "consultation", date: r.date_consultation, statut: r.statut }));
    (h.data ?? []).forEach((r) => consider(r.patient_id, { kind: "hospitalisation", date: r.date_entree, statut: r.hospitalization_status }));
    (v.data ?? []).forEach((r) => consider(r.patient_id, { kind: "vpa", date: r.date_prescription, statut: r.decision_vpa ?? "—" }));
    return list.map((p) => ({ ...p, visit: latest.get(p.id) ?? null }));
  };

  // Lookup similar existing patients when "Ancien numéro de dossier" is filled
  useEffect(() => {
    const term = form.ancien_numero_dossier.trim();
    if (term.length < 2) { setMatches([]); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      const like = `%${term}%`;
      const { data: pats } = await supabase
        .from("patients")
        .select("id,prenom,nom,numero_dossier,ancien_numero_dossier,sexe,date_naissance,tranche_age,telephone_parent")
        .or(`numero_dossier.ilike.${like},ancien_numero_dossier.ilike.${like}`)
        .limit(10);
      const enriched = await enrichWithVisits((pats ?? []) as PatientRow[]);
      if (!cancelled) setMatches(enriched);
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [form.ancien_numero_dossier]);

  // Lookup similar existing patients when "Téléphone parent / tuteur" is filled
  useEffect(() => {
    const term = form.telephone_parent.replace(/\s+/g, "").trim();
    if (term.length < 4) { setPhoneMatches([]); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      const like = `%${term}%`;
      const { data: pats } = await supabase
        .from("patients")
        .select("id,prenom,nom,numero_dossier,ancien_numero_dossier,sexe,date_naissance,tranche_age,telephone_parent")
        .or(`telephone_parent.ilike.${like},telephone_urgence.ilike.${like}`)
        .limit(10);
      const enriched = await enrichWithVisits((pats ?? []) as PatientRow[]);
      if (!cancelled) setPhoneMatches(enriched);
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [form.telephone_parent]);

  const doInsert = async (forceBis: boolean) => {
    setSaving(true);
    try {
      if (ageMode === "ddn" && !form.date_naissance) { toast.error("Date de naissance requise"); setSaving(false); return; }
      if (ageMode === "tranche" && !form.tranche_age) { toast.error("Tranche d'âge requise"); setSaving(false); return; }
      if (ageMode === "num" && !ageInconnu && !ageAns && !ageMois) { toast.error("Âge requis"); setSaving(false); return; }
      if (ageMode === "num" && !ageInconnu && !trancheCalculee) { toast.error("Âge hors limites pédiatrie"); setSaving(false); return; }

      const tranche_final = ageMode === "tranche" ? form.tranche_age : ageMode === "num" ? (trancheCalculee ?? null) : null;
      const { data: userRes } = await supabase.auth.getUser();
      const payload = {
        ...form,
        date_naissance: ageMode === "ddn" ? form.date_naissance : null,
        tranche_age: tranche_final,
        structure_reference: (form.structure_reference || null) as "poste_sante" | "centre_sante" | "hopital" | "lui_meme" | null,
        ancien_numero_dossier: form.ancien_numero_dossier || null,
        created_by: userRes.user?.id,
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await supabase.from("patients").insert(payload as any).select("id,numero_dossier").single();
      if (error) throw error;
      if (forceBis) {
        const nouveau = `${data.numero_dossier}-bis`;
        await supabase.from("patients").update({ numero_dossier: nouveau }).eq("id", data.id);
      }
      toast.success("Patient enregistré");
      setCreatedId(data.id);
      if (search.rdv_date) {
        const { data: u } = await supabase.auth.getUser();
        const rdvType = search.rdv_type ?? "consultation";
        const { error: rdvErr } = await supabase.from("rendez_vous").insert({
          patient_id: data.id, date_rdv: search.rdv_date, heure_rdv: search.rdv_heure || null,
          type: rdvType, created_by: u.user?.id,
        });
        if (!rdvErr && rdvType === "intervention") {
          await supabase.from("programmation_interventions").insert({
            patient_id: data.id, date_prevue: search.rdv_date, heure_prevue: search.rdv_heure || null,
            type_intervention: "À préciser", created_by: u.user?.id,
          });
        }
        if (rdvErr) toast.error("RDV : " + rdvErr.message);
        else { toast.success("Rendez-vous créé"); setRdvCreated(true); }
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de l'enregistrement");
    } finally {
      setSaving(false);
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const contact = form.personne_a_contacter.trim();
    if (contact && !doublons) {
      const { data } = await supabase.from("patients")
        .select("id,prenom,nom,numero_dossier,personne_a_contacter,telephone_parent")
        .ilike("personne_a_contacter", contact)
        .limit(10);
      if (data && data.length > 0) {
        setDoublons(data as Doublon[]);
        return;
      }
    }
    doInsert(false);
  };

  if (createdId) {
    return <PatientCreeConfirmation id={createdId} rdvCreated={rdvCreated} onRdvCreated={() => setRdvCreated(true)} />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center gap-3">
        <BackButton fallback="/patients" />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Nouveau patient</h1>
          <p className="text-sm text-muted-foreground">Création d'un dossier patient.</p>
        </div>
      </div>

      {doublons && doublons.length > 0 && (
        <div className="rounded-lg border border-warning/40 bg-warning/5 p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-medium text-warning-foreground">
            <AlertTriangle className="h-4 w-4 text-warning" />
            Doublon possible : un ou plusieurs patients ont la même personne à contacter.
          </div>
          <ul className="divide-y rounded-md border bg-card">
            {doublons.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                <div>
                  <div className="font-medium">{d.prenom} {d.nom}</div>
                  <div className="text-xs text-muted-foreground">N° {d.numero_dossier} · Contact : {d.personne_a_contacter ?? "—"}{d.telephone_parent ? ` · ${d.telephone_parent}` : ""}</div>
                </div>
                <button type="button" onClick={() => navigate({ to: "/patients/$id", params: { id: d.id } })} className="rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent">Choisir</button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" onClick={() => setDoublons(null)} className="rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent">Annuler</button>
            <button type="button" disabled={saving} onClick={() => doInsert(true)} className="rounded-md bg-warning px-3 py-2 text-sm font-medium text-warning-foreground hover:opacity-90 disabled:opacity-60">Forcer l'ajout (n° bis)</button>
          </div>
        </div>
      )}

      {matches.length > 0 && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-medium">
            <AlertTriangle className="h-4 w-4 text-primary" />
            Patient(s) trouvé(s) avec un numéro similaire — sélectionnez pour le considérer comme ancien patient.
          </div>
          <ul className="divide-y rounded-md border bg-card">
            {matches.map((m) => {
              const ageStr = m.date_naissance ? calculerAge(m.date_naissance) : m.tranche_age === "inconnu" ? "Âge inconnu" : (trancheLabel(m.tranche_age) ?? "—");
              const visitLabel = m.visit ? (m.visit.kind === "vpa" ? "VPA" : m.visit.kind === "consultation" ? "Consultation" : "Hospitalisation") : "Aucune visite";
              const visitStatut = m.visit?.statut === "en_cours" ? "En cours" : m.visit?.statut === "termine" ? "Terminée" : m.visit?.statut === "arrive_decede" ? "Décédé" : m.visit?.statut === "hospitalise" ? "Hospitalisé" : m.visit?.statut ?? "";
              return (
                <li key={m.id} className="flex flex-col gap-2 p-3 text-sm md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <div className="font-medium">{m.prenom} {m.nom} <span className="ml-1 text-xs font-mono text-muted-foreground">N° {m.numero_dossier}{m.ancien_numero_dossier ? ` · ancien ${m.ancien_numero_dossier}` : ""}</span></div>
                    <div className="text-xs text-muted-foreground">{sexeLabel(m.sexe)} · {ageStr}{m.telephone_parent ? ` · ☎ ${m.telephone_parent}` : ""}</div>
                    <div className="text-xs text-muted-foreground">Dernière visite : {visitLabel}{m.visit ? ` · ${m.visit.date} · ${visitStatut}` : ""}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => navigate({ to: "/patients/$id", params: { id: m.id } })} className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1.5 text-xs hover:bg-accent"><FolderOpen className="h-3.5 w-3.5" />Dossier</button>
                    <button type="button" onClick={() => navigate({ to: "/consultations/nouveau", search: { patient_id: m.id } })} className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"><Stethoscope className="h-3.5 w-3.5" />Consultation</button>
                    <button type="button" onClick={() => navigate({ to: "/hospitalisations/nouveau", search: { patient_id: m.id } })} className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"><BedDouble className="h-3.5 w-3.5" />Hospitalisation</button>
                    <button type="button" onClick={() => navigate({ to: "/interventions/nouveau", search: { patient_id: m.id } })} className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1.5 text-xs hover:bg-accent"><ClipboardList className="h-3.5 w-3.5" />Intervention</button>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 text-xs text-muted-foreground">Ou continuez ci-dessous pour créer un nouveau patient.</div>
        </div>
      )}

      {phoneMatches.length > 0 && (
        <div className="rounded-lg border border-warning/40 bg-warning/5 p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-medium">
            <AlertTriangle className="h-4 w-4 text-warning" />
            Patient(s) trouvé(s) avec un téléphone similaire — sélectionnez un dossier existant ou continuez pour créer un nouveau patient.
          </div>
          <ul className="divide-y rounded-md border bg-card">
            {phoneMatches.map((m) => {
              const ageStr = m.date_naissance ? calculerAge(m.date_naissance) : m.tranche_age === "inconnu" ? "Âge inconnu" : (trancheLabel(m.tranche_age) ?? "—");
              const visitLabel = m.visit ? (m.visit.kind === "vpa" ? "VPA" : m.visit.kind === "consultation" ? "Consultation" : "Hospitalisation") : "Aucune visite";
              const visitStatut = m.visit?.statut === "en_cours" ? "En cours" : m.visit?.statut === "termine" ? "Terminée" : m.visit?.statut === "arrive_decede" ? "Décédé" : m.visit?.statut === "hospitalise" ? "Hospitalisé" : m.visit?.statut ?? "";
              return (
                <li key={m.id} className="flex flex-col gap-2 p-3 text-sm md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <div className="font-medium">{m.prenom} {m.nom} <span className="ml-1 text-xs font-mono text-muted-foreground">N° {m.numero_dossier}{m.ancien_numero_dossier ? ` · ancien ${m.ancien_numero_dossier}` : ""}</span></div>
                    <div className="text-xs text-muted-foreground">{sexeLabel(m.sexe)} · {ageStr}{m.telephone_parent ? ` · ☎ ${m.telephone_parent}` : ""}</div>
                    <div className="text-xs text-muted-foreground">Dernière visite : {visitLabel}{m.visit ? ` · ${m.visit.date} · ${visitStatut}` : ""}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => navigate({ to: "/patients/$id", params: { id: m.id } })} className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1.5 text-xs hover:bg-accent"><FolderOpen className="h-3.5 w-3.5" />Dossier</button>
                    <button type="button" onClick={() => navigate({ to: "/consultations/nouveau", search: { patient_id: m.id } })} className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"><Stethoscope className="h-3.5 w-3.5" />Consultation</button>
                    <button type="button" onClick={() => navigate({ to: "/hospitalisations/nouveau", search: { patient_id: m.id } })} className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"><BedDouble className="h-3.5 w-3.5" />Hospitalisation</button>
                    <button type="button" onClick={() => navigate({ to: "/interventions/nouveau", search: { patient_id: m.id } })} className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1.5 text-xs hover:bg-accent"><ClipboardList className="h-3.5 w-3.5" />Intervention</button>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Ou continuez ci-dessous pour créer un nouveau patient (passer outre).</span>
            <button type="button" onClick={() => setPhoneMatches([])} className="rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent">Ignorer</button>
          </div>
        </div>
      )}




      <form onSubmit={onSubmit} className="space-y-6">
        <Section title="Informations administratives">
          <Grid>
            <F label="Ancien numéro de dossier" value={form.ancien_numero_dossier} onChange={(v) => set("ancien_numero_dossier", v)} />
            <F label="Prénom *" value={form.prenom} onChange={(v) => set("prenom", v)} required />
            <F label="Nom *" value={form.nom} onChange={(v) => set("nom", v)} required />
            <Select label="Sexe *" value={form.sexe} onChange={(v) => set("sexe", v as "M" | "F" | "I")} options={[{ value: "M", label: "Garçon" }, { value: "F", label: "Fille" }, { value: "I", label: "Indéterminé" }]} />
            <div className="md:col-span-2 rounded-md border bg-secondary/30 p-3">
              <div className="mb-2 flex flex-wrap items-center gap-4 text-sm">
                <span className="font-medium">Âge *</span>
                <label className="flex items-center gap-1.5"><input type="radio" name="ageMode" checked={ageMode === "ddn"} onChange={() => setAgeMode("ddn")} />Date de naissance</label>
                <label className="flex items-center gap-1.5"><input type="radio" name="ageMode" checked={ageMode === "num"} onChange={() => setAgeMode("num")} />Âge (valeur)</label>
                <label className="flex items-center gap-1.5"><input type="radio" name="ageMode" checked={ageMode === "tranche"} onChange={() => setAgeMode("tranche")} />Tranche d'âge</label>
              </div>
              {ageMode === "ddn" && (
                <div className="grid gap-3 md:grid-cols-3">
                  <F label="Date de naissance *" type="date" value={form.date_naissance} onChange={(v) => set("date_naissance", v)} required />
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium">Tranche d'âge</span>
                    <input value={trancheCalculee ? (TRANCHES_AGE.find((t) => t.value === trancheCalculee)?.label ?? "") : ""} readOnly className="w-full rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground" />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium">Type</span>
                    <input value={typeFromTranche(trancheCalculee) ?? ""} readOnly className="w-full rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground" />
                  </label>
                </div>
              )}
              {ageMode === "num" && (
                <div className="space-y-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={ageInconnu} onChange={(e) => { setAgeInconnu(e.target.checked); if (e.target.checked) { setAgeAns(""); setAgeMois(""); } }} />
                    Âge inconnu
                  </label>
                  {!ageInconnu && (
                    <div className="grid gap-3 md:grid-cols-4">
                      <Select label="Années *" value={ageAns} onChange={setAgeAns} options={[{ value: "", label: "—" }, ...Array.from({ length: 16 }, (_, i) => ({ value: String(i), label: String(i) }))]} />
                      <Select label="Mois" value={ageMois} onChange={setAgeMois} options={[{ value: "", label: "—" }, ...Array.from({ length: 12 }, (_, i) => ({ value: String(i), label: String(i) }))]} />
                      <label className="block">
                        <span className="mb-1.5 block text-sm font-medium">Tranche d'âge</span>
                        <input value={trancheCalculee ? (TRANCHES_AGE.find((t) => t.value === trancheCalculee)?.label ?? "") : ""} readOnly className="w-full rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground" />
                      </label>
                      <label className="block">
                        <span className="mb-1.5 block text-sm font-medium">Type</span>
                        <input value={typeFromTranche(trancheCalculee) ?? ""} readOnly className="w-full rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground" />
                      </label>
                    </div>
                  )}
                </div>
              )}
              {ageMode === "tranche" && (
                <div className="grid gap-3 md:grid-cols-2">
                  <Select label="Tranche d'âge *" value={form.tranche_age} onChange={(v) => set("tranche_age", v as typeof form.tranche_age)} options={[{ value: "", label: "—" }, ...TRANCHES_AGE.map((t) => ({ value: t.value, label: t.label }))]} />
                  <label className="block">
                    <span className="mb-1.5 block text-sm font-medium">Type</span>
                    <input value={typeFromTranche(form.tranche_age) ?? ""} readOnly className="w-full rounded-md border bg-muted px-3 py-2 text-sm text-muted-foreground" />
                  </label>
                </div>
              )}
            </div>
            <F label="Téléphone parent / tuteur" value={form.telephone_parent} onChange={(v) => set("telephone_parent", v)} />
            <F label="Adresse" value={form.adresse} onChange={(v) => set("adresse", v)} className="md:col-span-2" />
            <F label="Personne à contacter" value={form.personne_a_contacter} onChange={(v) => { set("personne_a_contacter", v); setDoublons(null); }} />
            <F label="Téléphone urgence" value={form.telephone_urgence} onChange={(v) => set("telephone_urgence", v)} />
            <F label="Couverture médicale" value={form.couverture_medicale} onChange={(v) => set("couverture_medicale", v)} />
            <Select label="Structure de référence" value={form.structure_reference} onChange={(v) => set("structure_reference", v)} options={[{ value: "", label: "—" }, ...STRUCTURES_REFERENCE.map((s) => ({ value: s.value, label: s.label }))]} />
          </Grid>
        </Section>



        <div className="flex justify-end gap-3">
          <Link to="/patients" className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</Link>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
            <Save className="h-4 w-4" /> {saving ? "Enregistrement…" : "Enregistrer le patient"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border bg-card p-5 shadow-sm">
      <h2 className="mb-4 text-base font-semibold">{title}</h2>
      {children}
    </div>
  );
}
function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 md:grid-cols-2">{children}</div>;
}
function F({ label, value, onChange, type = "text", required, className }: { label: string; value: string; onChange: (v: string) => void; type?: string; required?: boolean; className?: string }) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} required={required} className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring" />
    </label>
  );
}
function TA({ label, value, onChange, className }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring" />
    </label>
  );
}
function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

function PatientCreeConfirmation({ id, rdvCreated, onRdvCreated }: { id: string; rdvCreated: boolean; onRdvCreated: () => void }) {
  const [openRdv, setOpenRdv] = useState(false);
  return (
    <>
      <div className="mx-auto max-w-2xl space-y-5 text-center">
        <div className="rounded-lg border bg-card p-8 shadow-sm">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success"><Check className="h-6 w-6" /></div>
          <h1 className="text-xl font-semibold">Patient enregistré</h1>
          {rdvCreated && <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs text-primary"><CalendarPlus className="h-3 w-3" />Rendez-vous programmé</p>}
          <p className="mt-2 text-sm text-muted-foreground">Souhaitez-vous poursuivre ?</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/patients/$id" params={{ id }} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent"><FolderOpen className="h-4 w-4" />Voir le dossier</Link>
            <button onClick={() => setOpenRdv(true)} className="inline-flex items-center gap-2 rounded-md border border-primary/30 bg-primary/10 px-4 py-2 text-sm font-medium text-primary hover:bg-primary/20"><CalendarPlus className="h-4 w-4" />Ajouter un rendez-vous</button>
            <Link to="/consultations/nouveau" search={{ patient_id: id }} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Stethoscope className="h-4 w-4" /> Consultation</Link>
            <Link to="/hospitalisations/nouveau" search={{ patient_id: id }} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><BedDouble className="h-4 w-4" /> Hospitalisation</Link>
          </div>
        </div>
      </div>
      <RendezVousDialog open={openRdv} onClose={() => setOpenRdv(false)} patientId={id} onSaved={onRdvCreated} />
    </>
  );
}
