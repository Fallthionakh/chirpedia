import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Plus, Pill, Stethoscope } from "lucide-react";

type Option = { id: string; libelle: string };
type Props = {
  open: boolean;
  onClose: () => void;
  patientId: string;
  patientLabel?: string;
  consultationId?: string | null;
  hospitalisationId?: string | null;
  onSaved?: () => void;
};

type Unite = "minute" | "heure" | "jour";

export function TraitementDialog({ open, onClose, patientId, patientLabel, consultationId, hospitalisationId, onSaved }: Props) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Prescrire un traitement{patientLabel ? ` — ${patientLabel}` : ""}</DialogTitle>
        </DialogHeader>
        <TraitementPrescriptionForm
          patientId={patientId}
          consultationId={consultationId}
          hospitalisationId={hospitalisationId}
          onSaved={() => {
            onSaved?.();
            onClose();
          }}
          onCancel={onClose}
        />
      </DialogContent>
    </Dialog>
  );
}

export function TraitementPrescriptionForm({
  patientId,
  consultationId,
  hospitalisationId,
  onSaved,
  onCancel,
  submitLabel = "Prescrire",
}: {
  patientId: string;
  consultationId?: string | null;
  hospitalisationId?: string | null;
  onSaved?: () => void;
  onCancel?: () => void;
  submitLabel?: string;
}) {
  const [tab, setTab] = useState<"medicament" | "acte">("medicament");
  const [formes, setFormes] = useState<Option[]>([]);
  const [voies, setVoies] = useState<Option[]>([]);
  const [actes, setActes] = useState<Option[]>([]);
  const [saving, setSaving] = useState(false);

  const nowLocal = () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  };

  const [m, setM] = useState({
    medicament: "",
    forme_id: "",
    voie_id: "",
    posologie: "",
    debut_at: nowLocal(),
    frequence_heures: "8",
    duree_jours: "1",
    retard_valeur: "30",
    retard_unite: "minute" as Unite,
  });
  const [a, setA] = useState({
    acte_id: "",
    instructions: "",
    debut_at: nowLocal(),
    frequence_heures: "",
    duree_jours: "1",
    retard_valeur: "30",
    retard_unite: "minute" as Unite,
  });

  useEffect(() => {
    (async () => {
      const [{ data: f }, { data: v }, { data: ac }] = await Promise.all([
        supabase.from("formes_pharmaceutiques").select("id,libelle").order("libelle"),
        supabase.from("voies_administration").select("id,libelle").order("libelle"),
        supabase.from("actes_infirmiers").select("id,libelle").order("libelle"),
      ]);
      setFormes((f ?? []) as Option[]);
      setVoies((v ?? []) as Option[]);
      setActes((ac ?? []) as Option[]);
    })();
  }, []);

  const addOption = async (table: "formes_pharmaceutiques" | "voies_administration" | "actes_infirmiers", current: Option[], setter: (l: Option[]) => void, fieldSetter: (id: string) => void) => {
    const libelle = window.prompt("Nouveau libellé");
    if (!libelle || !libelle.trim()) return;
    const { data, error } = await supabase.from(table).insert({ libelle: libelle.trim() }).select("id,libelle").single();
    if (error) return toast.error(error.message);
    setter([...current, data as Option].sort((x, y) => x.libelle.localeCompare(y.libelle)));
    fieldSetter((data as Option).id);
  };

  const buildSchedule = (debutAt: string, freqH: number, dureeJ: number): string[] => {
    const start = new Date(debutAt);
    const out: string[] = [];
    if (!freqH || freqH <= 0) {
      out.push(start.toISOString());
      return out;
    }
    const end = new Date(start.getTime() + dureeJ * 86400000);
    for (let t = new Date(start); t < end; t = new Date(t.getTime() + freqH * 3600000)) {
      out.push(t.toISOString());
    }
    return out;
  };

  const save = async () => {
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const payload = tab === "medicament"
        ? {
            patient_id: patientId,
            consultation_id: consultationId ?? null,
            hospitalisation_id: hospitalisationId ?? null,
            type: "medicament",
            medicament: m.medicament.trim() || null,
            forme_id: m.forme_id || null,
            voie_id: m.voie_id || null,
            posologie: m.posologie || null,
            debut_at: new Date(m.debut_at).toISOString(),
            frequence_heures: m.frequence_heures ? Number(m.frequence_heures) : null,
            duree_jours: m.duree_jours ? Number(m.duree_jours) : null,
            retard_valeur: Number(m.retard_valeur) || 30,
            retard_unite: m.retard_unite,
            cree_par: u.user?.id,
          }
        : {
            patient_id: patientId,
            consultation_id: consultationId ?? null,
            hospitalisation_id: hospitalisationId ?? null,
            type: "acte",
            acte_id: a.acte_id || null,
            instructions: a.instructions || null,
            debut_at: new Date(a.debut_at).toISOString(),
            frequence_heures: a.frequence_heures ? Number(a.frequence_heures) : null,
            duree_jours: a.duree_jours ? Number(a.duree_jours) : null,
            retard_valeur: Number(a.retard_valeur) || 30,
            retard_unite: a.retard_unite,
            cree_par: u.user?.id,
          };

      if (payload.type === "medicament" && !payload.medicament) {
        throw new Error("Nom du médicament requis");
      }
      if (payload.type === "acte" && !payload.acte_id) {
        throw new Error("Acte requis");
      }

      const { data: trt, error } = await supabase.from("traitements").insert(payload as never).select("id,debut_at,frequence_heures,duree_jours").single();
      if (error) throw error;

      const sched = buildSchedule(
        (trt as { debut_at: string }).debut_at,
        Number((trt as { frequence_heures: number | null }).frequence_heures ?? 0),
        Number((trt as { duree_jours: number | null }).duree_jours ?? 1),
      );
      if (sched.length > 0) {
        const rows = sched.map((s) => ({ traitement_id: (trt as { id: string }).id, scheduled_at: s }));
        const { error: e2 } = await supabase.from("traitement_executions").insert(rows);
        if (e2) throw e2;
      }
      toast.success("Traitement prescrit");
      onSaved?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="mb-3 inline-flex rounded-md border bg-secondary/40 p-1">
        <button onClick={() => setTab("medicament")} className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-sm ${tab === "medicament" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>
          <Pill className="h-4 w-4" />Médicament
        </button>
        <button onClick={() => setTab("acte")} className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-sm ${tab === "acte" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>
          <Stethoscope className="h-4 w-4" />Acte
        </button>
      </div>

      {tab === "medicament" ? (
        <div className="grid gap-3 md:grid-cols-2">
          <label className="block md:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">Médicament</span>
            <input value={m.medicament} onChange={(e) => setM({ ...m, medicament: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" placeholder="Ex. Paracétamol 500 mg" />
          </label>
          <PickerWithAdd label="Forme pharmaceutique" value={m.forme_id} onChange={(v) => setM({ ...m, forme_id: v })} options={formes} onAdd={() => addOption("formes_pharmaceutiques", formes, setFormes, (id) => setM({ ...m, forme_id: id }))} />
          <PickerWithAdd label="Voie d'administration" value={m.voie_id} onChange={(v) => setM({ ...m, voie_id: v })} options={voies} onAdd={() => addOption("voies_administration", voies, setVoies, (id) => setM({ ...m, voie_id: id }))} />
          <label className="block md:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">Posologie</span>
            <input value={m.posologie} onChange={(e) => setM({ ...m, posologie: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" placeholder="Ex. 1 cp x 3/j" />
          </label>
          <Field label="Début" type="datetime-local" value={m.debut_at} onChange={(v) => setM({ ...m, debut_at: v })} />
          <Field label="Fréquence (heures)" type="number" value={m.frequence_heures} onChange={(v) => setM({ ...m, frequence_heures: v })} />
          <Field label="Durée (jours)" type="number" value={m.duree_jours} onChange={(v) => setM({ ...m, duree_jours: v })} />
          <DelayPicker valeur={m.retard_valeur} unite={m.retard_unite} onValeur={(v) => setM({ ...m, retard_valeur: v })} onUnite={(u) => setM({ ...m, retard_unite: u })} />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          <PickerWithAdd label="Acte" value={a.acte_id} onChange={(v) => setA({ ...a, acte_id: v })} options={actes} onAdd={() => addOption("actes_infirmiers", actes, setActes, (id) => setA({ ...a, acte_id: id }))} className="md:col-span-2" />
          <label className="block md:col-span-2">
            <span className="mb-1.5 block text-sm font-medium">Instructions</span>
            <textarea value={a.instructions} onChange={(e) => setA({ ...a, instructions: e.target.value })} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <Field label="Début" type="datetime-local" value={a.debut_at} onChange={(v) => setA({ ...a, debut_at: v })} />
          <Field label="Fréquence (heures, vide = 1 fois)" type="number" value={a.frequence_heures} onChange={(v) => setA({ ...a, frequence_heures: v })} />
          <Field label="Durée (jours)" type="number" value={a.duree_jours} onChange={(v) => setA({ ...a, duree_jours: v })} />
          <DelayPicker valeur={a.retard_valeur} unite={a.retard_unite} onValeur={(v) => setA({ ...a, retard_valeur: v })} onUnite={(u) => setA({ ...a, retard_unite: u })} />
        </div>
      )}

      <DialogFooter className="mt-4">
        {onCancel ? (
          <button onClick={onCancel} className="rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent">Annuler</button>
        ) : null}
        <button onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
          <Plus className="h-4 w-4" />{saving ? "…" : submitLabel}
        </button>
      </DialogFooter>
    </>
  );
}

function Field({ label, type, value, onChange, step }: { label: string; type: string; value: string; onChange: (v: string) => void; step?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input type={type} step={step} value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
    </label>
  );
}

function PickerWithAdd({ label, value, onChange, options, onAdd, className }: { label: string; value: string; onChange: (v: string) => void; options: Option[]; onAdd: () => void; className?: string }) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <div className="flex gap-2">
        <select value={value} onChange={(e) => onChange(e.target.value)} className="flex-1 rounded-md border bg-background px-3 py-2 text-sm">
          <option value="">—</option>
          {options.map((o) => <option key={o.id} value={o.id}>{o.libelle}</option>)}
        </select>
        <button type="button" onClick={onAdd} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 text-sm hover:bg-accent" title="Ajouter à la liste">
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </label>
  );
}

function DelayPicker({ valeur, unite, onValeur, onUnite }: { valeur: string; unite: Unite; onValeur: (v: string) => void; onUnite: (u: Unite) => void }) {
  return (
    <label className="block md:col-span-2">
      <span className="mb-1.5 block text-sm font-medium">Délai avant « en retard »</span>
      <div className="flex gap-2">
        <input type="number" min={1} value={valeur} onChange={(e) => onValeur(e.target.value)} className="w-24 rounded-md border bg-background px-3 py-2 text-sm" />
        <select value={unite} onChange={(e) => onUnite(e.target.value as Unite)} className="rounded-md border bg-background px-3 py-2 text-sm">
          <option value="minute">minutes</option>
          <option value="heure">heures</option>
          <option value="jour">jours</option>
        </select>
      </div>
    </label>
  );
}
