import { upperName } from "@/lib/patient-name";
import { SearchableSelect } from "@/components/SearchableSelect";
import { SharedLabelSelect } from "@/components/SharedLabelSelect";
import { useEffect, useState } from "react";
import { useFormDraft, clearFormDraft } from "@/hooks/use-form-draft";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { AlertTriangle, Save, Stethoscope, BedDouble, FolderOpen, ClipboardList, Hash } from "lucide-react";
import { STRUCTURES_REFERENCE, TRANCHES_AGE, typeFromTranche, trancheFromAgeUnit, sexeLabel, calculerAge, trancheLabel } from "@/lib/medical";
import type { PickedPatient } from "@/components/PatientPicker";
import { exactIdentityMatches } from "@/lib/patient-identity";

type PatientRow = { id: string; prenom: string; nom: string; numero_dossier: string; ancien_numero_dossier: string | null; sexe: string | null; date_naissance: string | null; tranche_age: string | null; telephone_parent: string | null; telephone_urgence?: string | null };
type Visit = { kind: "consultation" | "hospitalisation" | "vpa"; date: string; statut: string };
type Match = PatientRow & { visit: Visit | null };
type Doublon = { id: string; prenom: string; nom: string; numero_dossier: string; personne_a_contacter: string | null; telephone_parent: string | null };
type ArchiveMatch = { id: string; numero_dossier: string | null; nom: string | null; prenom: string | null; sexe: string | null; adresse: string | null; telephone: string | null; age_texte: string | null; age_mois: number | null; age_unite: string | null; diagnostic: string | null; annee: number | null; mois_cs: string | null };

const STRUCTURES_AVEC_DETAIL = new Set(["poste_sante", "centre_sante", "hopital"]);

export function PatientForm({ mode = "route", onCreated, onCancel }: {
  mode?: "route" | "dialog";
  onCreated: (p: PickedPatient & { rdvHint?: boolean }) => void;
  onCancel?: () => void;
}) {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  // Numéro d'identification CHIRPED : aperçu du prochain numéro, définitivement attribué à l'enregistrement
  const [prochainNumero, setProchainNumero] = useState<string | null>(null);
  useEffect(() => {
    let actif = true;
    const lire = async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data } = await (supabase.rpc as any)("chirped_prochain_numero_dossier");
      if (actif && typeof data === "string") setProchainNumero(data);
    };
    lire();
    const t = window.setInterval(lire, 20000);
    window.addEventListener("focus", lire);
    return () => { actif = false; window.clearInterval(t); window.removeEventListener("focus", lire); };
  }, []);
  const [doublons, setDoublons] = useState<Doublon[] | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [phoneMatches, setPhoneMatches] = useState<Match[]>([]);
  const [nameMatches, setNameMatches] = useState<Match[]>([]);
  const [archiveMatches, setArchiveMatches] = useState<ArchiveMatch[]>([]);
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
    structure_nom: "",
    structure_adresse: "",
    structure_telephone: "",
  });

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

  const DRAFT_KEY = "patient-nouveau";
  useFormDraft(
    DRAFT_KEY,
    { form, ageMode, ageAns, ageMois, ageInconnu },
    (d) => {
      setForm((prev) => ({ ...prev, ...d.form }));
      setAgeMode(d.ageMode);
      setAgeAns(d.ageAns);
      setAgeMois(d.ageMois);
      setAgeInconnu(d.ageInconnu);
    },
    {
      label: "Saisie patient restaurée",
      isEmpty: (v) => !v.form.prenom.trim() && !v.form.nom.trim() && !v.form.adresse.trim() && !v.form.telephone_parent.trim() && !v.form.ancien_numero_dossier.trim(),
    },
  );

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

  // Doublons par ancien / numéro de dossier
  useEffect(() => {
    const term = form.ancien_numero_dossier.trim();
    if (term.length < 2) { setMatches([]); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      const like = `%${term}%`;
      const { data: pats } = await supabase
        .from("patients")
        .select("id,prenom,nom,numero_dossier,ancien_numero_dossier,sexe,date_naissance,tranche_age,telephone_parent,telephone_urgence")
        .or(`numero_dossier.ilike.${like},ancien_numero_dossier.ilike.${like}`)
        .limit(10);
      const enriched = await enrichWithVisits((pats ?? []) as PatientRow[]);
      if (!cancelled) setMatches(enriched);
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [form.ancien_numero_dossier]);

  // Doublons par téléphone : numéro complet identique, jamais une simple partie du numéro.
  useEffect(() => {
    const p = form.telephone_parent.trim();
    const u = form.telephone_urgence.trim();
    if (p.replace(/\D/g, "").length < 4 && u.replace(/\D/g, "").length < 4) { setPhoneMatches([]); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      const terms = [p, u].filter((value) => value.replace(/\D/g, "").length >= 4);
      const filters = terms.flatMap((value) => {
        const digits = value.replace(/\D/g, "");
        const pattern = `%${digits.split("").join("%")}%`;
        return [`telephone_parent.ilike.${pattern}`, `telephone_urgence.ilike.${pattern}`];
      });
      const { data: pats } = await supabase
        .from("patients")
        .select("id,prenom,nom,numero_dossier,ancien_numero_dossier,sexe,date_naissance,tranche_age,telephone_parent,telephone_urgence")
        .or(filters.join(","))
        .limit(50);
      const exact = ((pats ?? []) as PatientRow[]).filter((row) =>
        exactIdentityMatches(row, { telephones: terms }).includes("telephone"),
      ).slice(0, 10);
      const enriched = await enrichWithVisits(exact);
      if (!cancelled) setPhoneMatches(enriched);
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [form.telephone_parent, form.telephone_urgence]);

  // Doublons par nom, prénom ou âge : seule une correspondance exacte déclenche la suggestion.
  useEffect(() => {
    const prenom = form.prenom.trim();
    const nom = form.nom.trim();
    const exactAgeMois = ageMode === "num" && !ageInconnu && (ageAns || ageMois)
      ? (Number(ageAns) || 0) * 12 + (Number(ageMois) || 0)
      : null;
    const requestedTranche = ageMode === "ddn" ? "" : ageMode === "tranche" ? form.tranche_age : (trancheCalculee ?? "");
    const hasAge = !!form.date_naissance || exactAgeMois != null || !!requestedTranche;
    if (prenom.length < 2 && nom.length < 2 && !hasAge) { setNameMatches([]); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      const filters: string[] = [];
      if (prenom.length >= 2) filters.push(`prenom.ilike.${prenom.replace(/[%(),]/g, " ").trim()}`);
      if (nom.length >= 2) filters.push(`nom.ilike.${nom.replace(/[%(),]/g, " ").trim()}`);
      if (form.date_naissance) filters.push(`date_naissance.eq.${form.date_naissance}`);
      if (requestedTranche) filters.push(`tranche_age.eq.${requestedTranche}`);
      if (!filters.length) { setNameMatches([]); return; }
      const { data: pats } = await supabase
        .from("patients")
        .select("id,prenom,nom,numero_dossier,ancien_numero_dossier,sexe,date_naissance,tranche_age,telephone_parent,telephone_urgence")
        .or(filters.join(","))
        .limit(50);
      const exact = ((pats ?? []) as PatientRow[]).filter((row) => exactIdentityMatches(row, {
        prenom: prenom.length >= 2 ? prenom : "",
        nom: nom.length >= 2 ? nom : "",
        dateNaissance: form.date_naissance,
        ageMois: exactAgeMois,
        trancheAge: requestedTranche,
      }).length > 0).slice(0, 10);
      const enriched = await enrichWithVisits(exact);
      if (!cancelled) setNameMatches(enriched);
    }, 350);
    return () => { cancelled = true; clearTimeout(t); };
  }, [form.prenom, form.nom, form.date_naissance, form.tranche_age, ageMode, ageAns, ageMois, ageInconnu, trancheCalculee]);

  // Doublons dans le registre des archives (base historique)
  useEffect(() => {
    const prenom = form.prenom.trim();
    const nom = form.nom.trim();
    const tel = form.telephone_parent.replace(/\s+/g, "").trim() || form.telephone_urgence.replace(/\s+/g, "").trim();
    const num = form.ancien_numero_dossier.trim();
    const byName = nom.length >= 2 && prenom.length >= 2;
    if (!byName && tel.length < 6 && num.length < 2) { setArchiveMatches([]); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      let req = supabase.from("archives_consultations")
        .select("id,numero_dossier,nom,prenom,sexe,adresse,telephone,age_texte,age_mois,age_unite,diagnostic,annee,mois_cs")
        .limit(10);
      if (byName) req = req.ilike("nom", `%${nom}%`).ilike("prenom", `%${prenom}%`);
      else if (num.length >= 2) req = req.ilike("numero_dossier", `%${num}%`);
      else req = req.ilike("telephone", `%${tel}%`);
      const { data } = await req;
      if (!cancelled) setArchiveMatches((data ?? []) as ArchiveMatch[]);
    }, 350);
    return () => { cancelled = true; clearTimeout(t); };
  }, [form.prenom, form.nom, form.telephone_parent, form.telephone_urgence, form.ancien_numero_dossier]);

  // Fusion : on conserve une seule identité en complétant les champs vides avec l'archive
  const fusionnerArchive = (a: ArchiveMatch) => {
    setForm((f) => ({
      ...f,
      prenom: f.prenom.trim() || (a.prenom ?? ""),
      nom: f.nom.trim() || (a.nom ?? ""),
      sexe: (a.sexe === "M" || a.sexe === "F" || a.sexe === "I") && !f.prenom.trim() ? a.sexe : f.sexe,
      adresse: f.adresse.trim() || (a.adresse ?? ""),
      telephone_parent: f.telephone_parent.trim() || (a.telephone ?? ""),
      ancien_numero_dossier: f.ancien_numero_dossier.trim() || (a.numero_dossier ?? ""),
    }));
    if (a.age_mois != null) {
      const total = Math.round(Number(a.age_mois));
      setAgeMode("num");
      setAgeInconnu(false);
      setAgeAns(String(Math.floor(total / 12)));
      setAgeMois(String(total % 12));
    }
    setArchiveMatches([]);
    toast.success("Informations de l'archive fusionnées dans la fiche");
  };

  const pickExistingOrNavigate = (m: Match) => {
    if (mode === "dialog") {
      onCreated({
        id: m.id, prenom: m.prenom, nom: m.nom, numero_dossier: m.numero_dossier,
        ancien_numero_dossier: m.ancien_numero_dossier, telephone_parent: m.telephone_parent,
        sexe: m.sexe, date_naissance: m.date_naissance, tranche_age: m.tranche_age,
      });
    } else {
      navigate({ to: "/patients/$id", params: { id: m.id } });
    }
  };


  const doInsert = async (forceBis: boolean) => {
    setSaving(true);
    try {
      if (!form.prenom.trim() || !form.nom.trim()) { toast.error("Prénom et nom requis"); setSaving(false); return; }
      if (ageMode === "ddn" && !form.date_naissance) { toast.error("Date de naissance requise"); setSaving(false); return; }
      if (ageMode === "tranche" && !form.tranche_age) { toast.error("Tranche d'âge requise"); setSaving(false); return; }
      if (ageMode === "num" && !ageInconnu && !ageAns && !ageMois) { toast.error("Âge requis"); setSaving(false); return; }
      if (ageMode === "num" && !ageInconnu && !trancheCalculee) { toast.error("Âge hors limites pédiatrie"); setSaving(false); return; }

      const tranche_final = ageMode === "tranche" ? form.tranche_age : ageMode === "num" ? (trancheCalculee ?? null) : null;
      const { data: userRes } = await supabase.auth.getUser();
      const structActive = STRUCTURES_AVEC_DETAIL.has(form.structure_reference);
      const payload = {
        ancien_numero_dossier: form.ancien_numero_dossier || null,
        prenom: form.prenom, nom: form.nom, sexe: form.sexe,
        adresse: form.adresse, telephone_parent: form.telephone_parent,
        personne_a_contacter: form.personne_a_contacter, telephone_urgence: form.telephone_urgence,
        couverture_medicale: form.couverture_medicale,
        date_naissance: ageMode === "ddn" ? form.date_naissance : null,
        tranche_age: tranche_final,
        structure_reference: (form.structure_reference || null) as "poste_sante" | "centre_sante" | "hopital" | "sau" | "lui_meme" | null,
        structure_nom: structActive ? (form.structure_nom || null) : null,
        structure_adresse: structActive ? (form.structure_adresse || null) : null,
        structure_telephone: structActive ? (form.structure_telephone || null) : null,
        created_by: userRes.user?.id,
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await supabase.from("patients").insert(payload as any).select("id,numero_dossier,ancien_numero_dossier,prenom,nom,telephone_parent,sexe,date_naissance,tranche_age").single();
      if (error) throw error;
      if (forceBis) {
        const nouveau = `${data.numero_dossier}-bis`;
        await supabase.from("patients").update({ numero_dossier: nouveau }).eq("id", data.id);
        data.numero_dossier = nouveau;
      }
      toast.success(`Patient enregistré — N° d'identification ${data.numero_dossier}`, { duration: 8000 });
      clearFormDraft(DRAFT_KEY);
      onCreated({
        id: data.id, prenom: data.prenom, nom: data.nom, numero_dossier: data.numero_dossier,
        ancien_numero_dossier: data.ancien_numero_dossier, telephone_parent: data.telephone_parent,
        sexe: data.sexe, date_naissance: data.date_naissance, tranche_age: data.tranche_age,
      });
    } catch (err: unknown) {
      toast.error(patientSaveError(err));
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
      if (data && data.length > 0) { setDoublons(data as Doublon[]); return; }
    }
    doInsert(false);
  };

  const renderMatchList = (list: Match[], title: string, tone: "primary" | "warning") => (
    <div className={`rounded-lg border p-4 ${tone === "primary" ? "border-primary/30 bg-primary/5" : "border-warning/40 bg-warning/5"}`}>
      <div className="mb-3 flex items-center gap-2 text-sm font-medium">
        <AlertTriangle className={`h-4 w-4 ${tone === "primary" ? "text-primary" : "text-warning"}`} />
        {title}
      </div>
      <ul className="divide-y rounded-md border bg-card">
        {list.map((m) => {
          const ageStr = m.date_naissance ? calculerAge(m.date_naissance) : m.tranche_age === "inconnu" ? "Âge inconnu" : (trancheLabel(m.tranche_age) ?? "—");
          const visitLabel = m.visit ? (m.visit.kind === "vpa" ? "VPA" : m.visit.kind === "consultation" ? "Consultation" : "Hospitalisation") : "Aucune visite";
          return (
            <li key={m.id} className="flex flex-col gap-2 p-3 text-sm md:flex-row md:items-center md:justify-between">
              <div className="min-w-0">
                <div className="font-medium">{m.prenom} {m.nom} <span className="ml-1 text-xs font-mono text-muted-foreground">N° {m.numero_dossier}{m.ancien_numero_dossier ? ` · ancien ${m.ancien_numero_dossier}` : ""}</span></div>
                <div className="text-xs text-muted-foreground">{sexeLabel(m.sexe)} · {ageStr}{m.telephone_parent ? ` · ☎ ${m.telephone_parent}` : ""}</div>
                <div className="text-xs text-muted-foreground">Dernière visite : {visitLabel}{m.visit ? ` · ${m.visit.date}` : ""}</div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => pickExistingOrNavigate(m)} className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90">
                  <FolderOpen className="h-3.5 w-3.5" />{mode === "dialog" ? "Sélectionner" : "Dossier"}
                </button>
                {mode === "route" && (
                  <>
                    <button type="button" onClick={() => navigate({ to: "/consultations/nouveau", search: { patient_id: m.id } })} className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1.5 text-xs hover:bg-accent"><Stethoscope className="h-3.5 w-3.5" />Consultation</button>
                    <button type="button" onClick={() => navigate({ to: "/hospitalisations/nouveau", search: { patient_id: m.id } })} className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1.5 text-xs hover:bg-accent"><BedDouble className="h-3.5 w-3.5" />Hospitalisation</button>
                    <button type="button" onClick={() => navigate({ to: "/interventions/nouveau", search: { patient_id: m.id } })} className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1.5 text-xs hover:bg-accent"><ClipboardList className="h-3.5 w-3.5" />Intervention</button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const structActive = STRUCTURES_AVEC_DETAIL.has(form.structure_reference);

  return (
    <div className="space-y-5">
      {doublons && doublons.length > 0 && (
        <div className="rounded-lg border border-warning/40 bg-warning/5 p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-medium">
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
                <button type="button" onClick={() => pickExistingOrNavigate({ ...d, ancien_numero_dossier: null, sexe: null, date_naissance: null, tranche_age: null, visit: null })} className="rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent">Choisir</button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" onClick={() => setDoublons(null)} className="rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent">Annuler</button>
            <button type="button" disabled={saving} onClick={() => doInsert(true)} className="rounded-md bg-warning px-3 py-2 text-sm font-medium text-warning-foreground hover:opacity-90 disabled:opacity-60">Forcer l'ajout (n° bis)</button>
          </div>
        </div>
      )}

      {archiveMatches.length > 0 && (
        <div className="rounded-lg border border-primary/30 bg-primary/5 p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-medium">
            <AlertTriangle className="h-4 w-4 text-primary" />
            Archives : {archiveMatches.length} dossier(s) historique(s) correspondant(s). Fusionner conserve une seule identité en complétant les informations manquantes.
          </div>
          <ul className="divide-y rounded-md border bg-card">
            {archiveMatches.map((a) => (
              <li key={a.id} className="flex flex-col gap-2 p-3 text-sm md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <div className="font-medium">{a.prenom} {a.nom} <span className="ml-1 text-xs font-mono text-muted-foreground">Archive N° {a.numero_dossier ?? "—"}</span></div>
                  <div className="text-xs text-muted-foreground">{sexeLabel(a.sexe)} · {a.age_texte || "Âge inconnu"}{a.telephone ? ` · ☎ ${a.telephone}` : ""}{a.adresse ? ` · ${a.adresse}` : ""}</div>
                  <div className="text-xs text-muted-foreground">{a.diagnostic || "Diagnostic non renseigné"}{a.annee ? ` · ${a.mois_cs ?? ""} ${a.annee}` : ""}</div>
                </div>
                <button type="button" onClick={() => fusionnerArchive(a)} className="inline-flex items-center gap-1 self-start rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90">
                  <FolderOpen className="h-3.5 w-3.5" />Fusionner
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-end">
            <button type="button" onClick={() => setArchiveMatches([])} className="rounded-md border bg-card px-3 py-1.5 text-xs hover:bg-accent">Ignorer les archives</button>
          </div>
        </div>
      )}

      {matches.length > 0 && renderMatchList(matches, "Patient(s) trouvé(s) avec un numéro similaire.", "primary")}
      {nameMatches.length > 0 && renderMatchList(nameMatches, "Patient(s) avec un nom, un prénom ou un âge strictement identique.", "primary")}
      {phoneMatches.length > 0 && renderMatchList(phoneMatches, "Patient(s) avec un téléphone strictement identique.", "warning")}

      <form onSubmit={onSubmit} className="space-y-6">
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Hash className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">N° d'identification du patient (automatique)</div>
            <div className="font-mono text-xl font-bold text-primary">{prochainNumero ?? `CHP-……/${new Date().getFullYear()}`}</div>
          </div>
          <p className="max-w-xs text-xs text-muted-foreground">Attribué automatiquement à l'enregistrement. Si un autre poste enregistre un patient au même moment, le numéro suivant est pris.</p>
        </div>
        <Section title="Informations administratives">
          <Grid>
            <F label="N° de dossier papier (facultatif)" value={form.ancien_numero_dossier} onChange={(v) => set("ancien_numero_dossier", v)} />
            <F label="Prénom *" value={form.prenom} onChange={(v) => set("prenom", upperName(v))} required />
            <F label="Nom *" value={form.nom} onChange={(v) => set("nom", upperName(v))} required />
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
            {structActive && (
              <div className="md:col-span-2 rounded-md border border-primary/20 bg-primary/5 p-3">
                <div className="mb-2 text-sm font-medium">Détails de la structure</div>
                <div className="grid gap-3 md:grid-cols-3">
                  <SharedLabelSelect scope="structure_name" label="Nom de la structure" value={form.structure_nom} onChange={(v) => set("structure_nom", v)} />
                  <F label="Adresse de la structure" value={form.structure_adresse} onChange={(v) => set("structure_adresse", v)} />
                  <F label="Téléphone de la structure" value={form.structure_telephone} onChange={(v) => set("structure_telephone", v)} />
                </div>
              </div>
            )}
          </Grid>
        </Section>

        <div className="flex justify-end gap-3">
          {mode === "dialog" ? (
            <button type="button" onClick={onCancel} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</button>
          ) : (
            <button type="button" onClick={() => onCancel ? onCancel() : navigate({ to: "/patients" })} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</button>
          )}
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
            <Save className="h-4 w-4" /> {saving ? "Enregistrement…" : "Enregistrer le patient"}
          </button>
        </div>
      </form>
    </div>
  );
}

function patientSaveError(error: unknown): string {
  const message = typeof error === "object" && error !== null && "message" in error && typeof error.message === "string"
    ? error.message
    : error instanceof Error ? error.message : "";
  if (/row-level security|permission denied|42501/i.test(message)) {
    return "Enregistrement refusé : votre compte n’a pas l’autorisation de créer ce patient. Contactez un administrateur.";
  }
  if (/patients_age_present_check/i.test(message)) {
    return "Enregistrement impossible : renseignez la date de naissance, l’âge ou la tranche d’âge.";
  }
  if (/patients_numero_dossier_key|duplicate key/i.test(message)) {
    return "Enregistrement impossible : ce numéro de dossier existe déjà. Choisissez le patient suggéré ou utilisez un autre numéro.";
  }
  return message ? `Enregistrement impossible : ${message}` : "Enregistrement impossible. Vérifiez les informations saisies et votre connexion, puis réessayez.";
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
function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <SearchableSelect value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </SearchableSelect>
    </label>
  );
}
