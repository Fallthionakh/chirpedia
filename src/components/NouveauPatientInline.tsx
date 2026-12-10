import { upperName } from "@/lib/patient-name";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { SearchableSelect } from "@/components/SearchableSelect";
import type { PickedPatient } from "@/components/PatientPicker";

export function NouveauPatientInline({ onCancel, onCreated }: { onCancel: () => void; onCreated: (p: PickedPatient) => void }) {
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
        <label className="block"><span className="mb-1 block text-xs">Prénom *</span><input value={prenom} onChange={(e) => setPrenom(upperName(e.target.value))} className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs">Nom *</span><input value={nom} onChange={(e) => setNom(upperName(e.target.value))} className="w-full rounded-md border bg-background px-2 py-1.5 text-sm" /></label>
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
