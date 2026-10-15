import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { TRANCHES_AGE, ageDisplay } from "@/lib/medical";

type P = { id: string; sexe: string | null; date_naissance: string | null; tranche_age?: string | null };

/** Bandeau âge/sexe utilisé pour l'interprétation biologique, corrigeable sans quitter la page. */
export function PatientAgeFix({ patient, onSaved }: { patient: P; onSaved: (p: Partial<P>) => void }) {
  const missing = !patient.date_naissance && (!patient.tranche_age || patient.tranche_age === "inconnu");
  const [open, setOpen] = useState(false);
  const [ddn, setDdn] = useState(patient.date_naissance ?? "");
  const [tr, setTr] = useState(patient.tranche_age ?? "");
  const [sx, setSx] = useState(patient.sexe ?? "");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const payload = { date_naissance: ddn || null, tranche_age: tr || null, sexe: (sx || patient.sexe) as "M" | "F" | "I" };
    const { error } = await supabase.from("patients").update(payload).eq("id", patient.id);
    setBusy(false);
    if (error) return toast.error(error.message);
    onSaved(payload); setOpen(false); toast.success("Informations du patient mises à jour");
  };
  const c = "rounded-md border bg-background px-2 py-1 text-sm";
  return (
    <div className={`mb-3 rounded-md border p-2 text-xs ${missing ? "border-destructive/50 bg-destructive/10" : "bg-muted/40"}`}>
      <div className="flex flex-wrap items-center gap-2">
        {missing && <AlertTriangle className="h-4 w-4 text-destructive" />}
        <span>{missing ? "Âge non renseigné : les alertes biologiques dépendant de l'âge ne peuvent pas être calculées." : <>Interprétation selon : <b>{ageDisplay(patient)}</b>{!patient.date_naissance && " (tranche d'âge)"} · sexe <b>{patient.sexe ?? "—"}</b></>}</span>
        <button type="button" onClick={() => setOpen((o) => !o)} className="ml-auto inline-flex items-center gap-1 rounded border px-2 py-1 hover:bg-accent"><Pencil className="h-3 w-3" />Corriger</button>
      </div>
      {open && (
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label>Date de naissance<br /><input type="date" value={ddn} onChange={(e) => setDdn(e.target.value)} className={c} /></label>
          <label>Tranche d'âge<br /><select value={tr} onChange={(e) => setTr(e.target.value)} className={c}><option value="">—</option>{TRANCHES_AGE.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></label>
          <label>Sexe<br /><select value={sx} onChange={(e) => setSx(e.target.value)} className={c}><option value="M">Garçon</option><option value="F">Fille</option><option value="I">Indéterminé</option></select></label>
          <button type="button" disabled={busy} onClick={() => void save()} className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground disabled:opacity-50">Enregistrer</button>
        </div>
      )}
    </div>
  );
}
