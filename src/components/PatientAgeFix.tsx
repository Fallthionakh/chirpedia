import { SearchableSelect } from "@/components/SearchableSelect";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { TRANCHES_AGE, ageDisplay } from "@/lib/medical";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type P = { id: string; sexe: string | null; date_naissance: string | null; tranche_age?: string | null; telephone_parent?: string | null; adresse?: string | null };

/** Formulaire de correction des informations personnelles du patient, sans quitter la page. */
export function PatientInfoEditor({ patient, onSaved, onClose }: { patient: P; onSaved: (p: Partial<P>) => void; onClose?: () => void }) {
  const [ddn, setDdn] = useState(patient.date_naissance ?? "");
  const [tr, setTr] = useState(patient.tranche_age ?? "");
  const [sx, setSx] = useState(patient.sexe ?? "");
  const [tel, setTel] = useState(patient.telephone_parent ?? "");
  const [adr, setAdr] = useState(patient.adresse ?? "");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setDdn(patient.date_naissance ?? ""); setTr(patient.tranche_age ?? ""); setSx(patient.sexe ?? "");
    setTel(patient.telephone_parent ?? ""); setAdr(patient.adresse ?? "");
  }, [patient]);
  const save = async () => {
    if (tel.length > 30 || adr.length > 300) return toast.error("Téléphone ou adresse trop long");
    setBusy(true);
    const payload = { date_naissance: ddn || null, tranche_age: tr || null, sexe: (sx || patient.sexe) as "M" | "F" | "I", telephone_parent: tel.trim() || null, adresse: adr.trim() || null };
    const { error } = await supabase.from("patients").update(payload).eq("id", patient.id);
    setBusy(false);
    if (error) return toast.error(error.message);
    onSaved(payload); onClose?.(); toast.success("Informations du patient mises à jour");
  };
  const c = "rounded-md border bg-background px-2 py-1 text-sm";
  return (
    <div className="mt-2 flex flex-wrap items-end gap-2 text-xs">
      <label>Date de naissance<br /><input type="date" value={ddn} onChange={(e) => setDdn(e.target.value)} className={c} /></label>
      <label>Tranche d'âge<br /><SearchableSelect value={tr} onChange={(e) => setTr(e.target.value)} className={c}><option value="">—</option>{TRANCHES_AGE.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</SearchableSelect></label>
      <label>Sexe<br /><SearchableSelect value={sx} onChange={(e) => setSx(e.target.value)} className={c}><option value="M">Masculin</option><option value="F">Féminin</option><option value="I">Indéterminé</option></SearchableSelect></label>
      <label>Téléphone<br /><input value={tel} maxLength={30} onChange={(e) => setTel(e.target.value)} className={c} /></label>
      <label className="min-w-[200px] flex-1">Adresse<br /><input value={adr} maxLength={300} onChange={(e) => setAdr(e.target.value)} className={`${c} w-full`} /></label>
      <button type="button" disabled={busy} onClick={() => void save()} className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground disabled:opacity-50">Enregistrer</button>
      {onClose && <button type="button" onClick={onClose} className="rounded-md border px-3 py-1.5 text-sm hover:bg-accent">Annuler</button>}
    </div>
  );
}

/** Bandeau âge/sexe utilisé pour l'interprétation biologique, corrigeable sans quitter la page. */
export function PatientAgeFix({ patient, onSaved }: { patient: P; onSaved: (p: Partial<P>) => void }) {
  const missing = !patient.date_naissance && (!patient.tranche_age || patient.tranche_age === "inconnu");
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={missing ? "softDanger" : "softInfo"}>
          {missing && <AlertTriangle className="h-3.5 w-3.5 shrink-0" />}
          <span>{missing ? "Âge non renseigné : les alertes biologiques dépendant de l'âge ne peuvent pas être calculées." : <>Interprétation selon : <b>{ageDisplay(patient)}</b>{!patient.date_naissance && " (tranche d'âge)"}</>}</span>
        </Badge>
        <div className="flex flex-wrap gap-2">
          {([
            ["Naissance", patient.date_naissance ? new Date(patient.date_naissance).toLocaleDateString("fr-FR") : null],
            ["Tranche d'âge", TRANCHES_AGE.find((t) => t.value === patient.tranche_age)?.label ?? null],
            ["Sexe", patient.sexe === "M" ? "Masculin" : patient.sexe === "F" ? "Féminin" : patient.sexe === "I" ? "Indéterminé" : null],
            ["Tél", patient.telephone_parent ?? null],
            ["Adresse", patient.adresse ?? null],
          ] as [string, string | null][]).map(([k, v]) => (
            <Badge key={k} variant={!v ? "softDanger" : k === "Sexe" ? "softSuccess" : k === "Tél" || k === "Adresse" ? "softNeutral" : "softInfo"}>{k} : <b>{v || "non renseigné"}</b></Badge>
          ))}
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen((o) => !o)} className="h-7 gap-1 rounded-full px-3 text-xs"><Pencil className="h-3 w-3" />Corriger</Button>
      </div>
      {open && <PatientInfoEditor patient={patient} onSaved={onSaved} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** Pastille colorée indiquant un délai en jours entre deux dates. */
export function DelaiPastille({ label, from, to }: { label: string; from?: string | null; to?: string | null }) {
  if (!from || !to) return <Badge variant="softNeutral">{label} : —</Badge>;
  const d = Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000);
  const tone = d < 0 ? "softDanger" : d <= 3 ? "softSuccess" : d <= 7 ? "softWarning" : "softDanger";
  return <Badge variant={tone} title={d < 0 ? "Date incohérente (ordre inversé)" : undefined}>{label} : {d} j</Badge>;
}
