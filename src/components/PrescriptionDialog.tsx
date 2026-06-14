import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Download, Printer, Save, Plus } from "lucide-react";
import { toast } from "sonner";
import { generatePrescriptionPdf } from "@/lib/prescriptions-pdf";

type Examen = { id: string; nom: string; categorie: "laboratoire" | "imagerie" };

export function PrescriptionDialog({
  open,
  onClose,
  patientId,
  patientLabel,
  diagnosticPrincipal,
  consultationId,
  hospitalisationId,
}: {
  open: boolean;
  onClose: () => void;
  patientId: string;
  patientLabel: string;
  diagnosticPrincipal: string | null;
  consultationId?: string;
  hospitalisationId?: string;
}) {
  const [type, setType] = useState<"laboratoire" | "imagerie">("laboratoire");
  const [catalogue, setCatalogue] = useState<Examen[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [custom, setCustom] = useState("");
  const [extras, setExtras] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    (async () => {
      const { data } = await supabase.from("catalogue_examens").select("id,nom,categorie").eq("actif", true).order("nom");
      setCatalogue((data ?? []) as Examen[]);
    })();
  }, [open]);

  const list = useMemo(() => catalogue.filter((e) => e.categorie === type), [catalogue, type]);
  const examensFinals = useMemo(() => {
    const names = list.filter((e) => selected.has(e.id)).map((e) => e.nom);
    return [...names, ...extras];
  }, [list, selected, extras]);

  const toggle = (id: string) => {
    setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  };

  const ajouterCustom = async () => {
    const nom = custom.trim();
    if (!nom) return;
    // ajouter au catalogue ET à la sélection courante
    const { data, error } = await supabase.from("catalogue_examens").insert({ nom, categorie: type }).select("id,nom,categorie").single();
    if (error && !error.message.includes("duplicate")) {
      // si autre erreur, fallback en extras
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
    patientId, type, examens: examensFinals, diagnosticPrincipal, notes: notes || null, date,
  });

  const enregistrer = async () => {
    if (examensFinals.length === 0) return toast.error("Sélectionnez au moins un examen");
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from("prescriptions").insert({
        patient_id: patientId,
        consultation_id: consultationId ?? null,
        hospitalisation_id: hospitalisationId ?? null,
        type, date_prescription: date,
        diagnostic_principal: diagnosticPrincipal,
        examens: examensFinals,
        notes: notes || null,
        created_by: u.user?.id,
      });
      if (error) throw error;
      toast.success("Prescription enregistrée");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally { setSaving(false); }
  };

  const telecharger = async () => {
    const doc = await buildPdf();
    doc.save(`prescription_${type}_${date}.pdf`);
  };

  const imprimer = async () => {
    const doc = await buildPdf();
    doc.autoPrint();
    const url = doc.output("bloburl");
    window.open(url, "_blank");
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Prescrire des examens — {patientLabel}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-2 border-b">
            {(["laboratoire", "imagerie"] as const).map((t) => (
              <button key={t} onClick={() => { setType(t); reset(); }} className={`border-b-2 px-3 py-2 text-sm font-medium capitalize ${type === t ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`}>{t}</button>
            ))}
            <div className="ml-auto">
              <label className="flex items-center gap-2 text-xs">
                Date : <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-md border bg-background px-2 py-1 text-sm" />
              </label>
            </div>
          </div>

          {diagnosticPrincipal && (
            <div className="rounded-md bg-secondary/40 px-3 py-2 text-sm"><b>Diagnostic principal :</b> {diagnosticPrincipal}</div>
          )}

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

          <label className="block">
            <span className="mb-1 block text-xs font-medium">Renseignements cliniques / Notes</span>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
        </div>

        <DialogFooter className="flex-wrap gap-2">
          <button onClick={onClose} className="rounded-md border px-4 py-2 text-sm">Fermer</button>
          <button onClick={enregistrer} disabled={saving} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent disabled:opacity-60"><Save className="h-4 w-4" />Enregistrer</button>
          <button onClick={imprimer} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm hover:bg-accent"><Printer className="h-4 w-4" />Imprimer</button>
          <button onClick={telecharger} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90"><Download className="h-4 w-4" />Télécharger PDF</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
