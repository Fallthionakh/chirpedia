import { SearchableSelect } from "@/components/SearchableSelect";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { Pencil, Save, X, Eye } from "lucide-react";
import { MOIS_LABELS, ageArchive, trancheArchive, moisLabel, type ArchiveRow } from "@/lib/archives-export";

export type ArchiveRecord = ArchiveRow & { id: string };

const FIELDS: { key: keyof ArchiveRecord; label: string; type?: "number" }[] = [
  { key: "numero_dossier", label: "N° dossier" },
  { key: "nom", label: "Nom" },
  { key: "prenom", label: "Prénom" },
  { key: "adresse", label: "Adresse" },
  { key: "age_texte", label: "Âge (texte)" },
  { key: "age_mois", label: "Âge (en mois)", type: "number" },
  { key: "telephone", label: "Téléphone" },
  { key: "diagnostic", label: "Diagnostic" },
  { key: "revoyez_vous", label: "Revoyez-vous" },
  { key: "frequence", label: "Fréquence" },
  { key: "annee", label: "Année", type: "number" },
];

export function ArchiveRecordDialog({
  record,
  onClose,
  onSaved,
}: {
  record: ArchiveRecord | null;
  onClose: () => void;
  onSaved: (r: ArchiveRecord) => void;
}) {
  const { user } = useAuth();
  const { roles } = useRoles(user?.id);
  const canEdit = roles.includes("administrateur");
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState<ArchiveRecord | null>(record);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(record);
    setEdit(false);
  }, [record]);

  if (!record || !form) return null;

  const set = (k: keyof ArchiveRecord, v: string) =>
    setForm((f) => (f ? { ...f, [k]: v === "" ? null : v } : f));

  const save = async () => {
    setSaving(true);
    const payload = {
      numero_dossier: form.numero_dossier,
      nom: form.nom,
      prenom: form.prenom,
      adresse: form.adresse,
      age_texte: form.age_texte,
      age_mois: form.age_mois === null ? null : Number(form.age_mois),
      sexe: form.sexe,
      telephone: form.telephone,
      revoyez_vous: form.revoyez_vous,
      diagnostic: form.diagnostic,
      mois_cs: form.mois_cs,
      frequence: form.frequence,
      annee: form.annee === null ? null : Number(form.annee),
      mois: form.mois === null ? null : Number(form.mois),
    };
    const { data, error } = await supabase
      .from("archives_consultations")
      .update(payload)
      .eq("id", form.id)
      .select("id,numero_dossier,nom,prenom,adresse,age_texte,sexe,telephone,revoyez_vous,diagnostic,mois_cs,frequence,annee,mois,age_mois")
      .maybeSingle();
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Enregistrement mis à jour");
    if (data) onSaved(data as ArchiveRecord);
    setEdit(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4" onClick={onClose}>
      <div className="mt-10 w-full max-w-2xl rounded-xl border bg-card p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              {edit ? <Pencil className="h-4 w-4 text-primary" /> : <Eye className="h-4 w-4 text-primary" />}
              {[record.prenom, record.nom].filter(Boolean).join(" ") || "Enregistrement archivé"}
            </h2>
            <p className="text-xs text-muted-foreground">
              {record.numero_dossier ?? "—"} · {record.annee ?? "Année inconnue"} · {record.mois ? moisLabel(record.mois) : (record.mois_cs ?? "—")}
            </p>
          </div>
          <button onClick={onClose} className="rounded-md p-1 hover:bg-accent"><X className="h-4 w-4" /></button>
        </div>

        {!edit ? (
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {FIELDS.map((f) => (
              <div key={String(f.key)} className="flex justify-between gap-3 border-b py-1.5">
                <dt className="text-muted-foreground">{f.label}</dt>
                <dd className="text-right font-medium">{(record[f.key] as string | number | null) ?? "—"}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-3 border-b py-1.5">
              <dt className="text-muted-foreground">Sexe</dt>
              <dd className="text-right font-medium">{record.sexe === "M" ? "Garçon" : record.sexe === "F" ? "Fille" : "—"}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b py-1.5">
              <dt className="text-muted-foreground">Mois de consultation</dt>
              <dd className="text-right font-medium">{record.mois ? moisLabel(record.mois) : (record.mois_cs ?? "—")}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b py-1.5">
              <dt className="text-muted-foreground">Âge affiché</dt>
              <dd className="text-right font-medium">{ageArchive(record)}</dd>
            </div>
            <div className="flex justify-between gap-3 border-b py-1.5">
              <dt className="text-muted-foreground">Tranche d'âge</dt>
              <dd className="text-right font-medium">{trancheArchive(record.age_mois)}</dd>
            </div>
          </dl>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {FIELDS.map((f) => (
              <label key={String(f.key)} className="space-y-1 text-sm">
                <span className="text-muted-foreground">{f.label}</span>
                <input
                  type={f.type === "number" ? "number" : "text"}
                  value={(form[f.key] as string | number | null) ?? ""}
                  onChange={(e) => set(f.key, e.target.value)}
                  className="h-9 w-full rounded-md border bg-background px-2"
                />
              </label>
            ))}
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Sexe</span>
              <SearchableSelect value={form.sexe ?? ""} onChange={(e) => set("sexe", e.target.value)} className="h-9 w-full rounded-md border bg-background px-2">
                <option value="">—</option>
                <option value="M">Garçon</option>
                <option value="F">Fille</option>
              </SearchableSelect>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Mois</span>
              <SearchableSelect value={form.mois ?? ""} onChange={(e) => set("mois", e.target.value)} className="h-9 w-full rounded-md border bg-background px-2">
                <option value="">—</option>
                {MOIS_LABELS.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}
              </SearchableSelect>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-muted-foreground">Mois (texte d'origine)</span>
              <input value={form.mois_cs ?? ""} onChange={(e) => set("mois_cs", e.target.value)} className="h-9 w-full rounded-md border bg-background px-2" />
            </label>
          </div>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          {!edit && canEdit && (
            <button onClick={() => setEdit(true)} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
              <Pencil className="h-4 w-4" /> Modifier
            </button>
          )}
          {!edit && !canEdit && <span className="text-xs text-muted-foreground">Modification réservée aux administrateurs.</span>}
          {edit && (
            <>
              <button onClick={() => { setForm(record); setEdit(false); }} className="rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent">Annuler</button>
              <button disabled={saving} onClick={save} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
                <Save className="h-4 w-4" /> {saving ? "Enregistrement…" : "Enregistrer"}
              </button>
            </>
          )}
          <button onClick={onClose} className="rounded-md border bg-card px-3 py-2 text-sm hover:bg-accent">Fermer</button>
        </div>
      </div>
    </div>
  );
}
