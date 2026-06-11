import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { ArrowLeft, Save } from "lucide-react";
import { STRUCTURES_REFERENCE } from "@/lib/medical";

export const Route = createFileRoute("/_authenticated/patients/nouveau")({
  head: () => ({ meta: [{ title: "Nouveau patient — CHIRPED" }] }),
  component: NouveauPatient,
});

function NouveauPatient() {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    ancien_numero_dossier: "",
    prenom: "",
    nom: "",
    sexe: "M" as "M" | "F",
    date_naissance: "",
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

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const payload = {
        ...form,
        structure_reference: (form.structure_reference || null) as "poste_sante" | "centre_sante" | "hopital" | "lui_meme" | null,
        ancien_numero_dossier: form.ancien_numero_dossier || null,
        created_by: userRes.user?.id,
      };
      const { data, error } = await supabase.from("patients").insert(payload).select("id").single();
      if (error) throw error;
      toast.success("Patient enregistré");
      navigate({ to: "/patients/$id", params: { id: data.id } });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de l'enregistrement");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center gap-3">
        <Link to="/patients" className="inline-flex h-9 w-9 items-center justify-center rounded-md border bg-card hover:bg-accent"><ArrowLeft className="h-4 w-4" /></Link>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Nouveau patient</h1>
          <p className="text-sm text-muted-foreground">Création d'un dossier patient.</p>
        </div>
      </div>

      <form onSubmit={onSubmit} className="space-y-6">
        <Section title="Informations administratives">
          <Grid>
            <F label="Ancien numéro de dossier" value={form.ancien_numero_dossier} onChange={(v) => set("ancien_numero_dossier", v)} />
            <F label="Prénom *" value={form.prenom} onChange={(v) => set("prenom", v)} required />
            <F label="Nom *" value={form.nom} onChange={(v) => set("nom", v)} required />
            <Select label="Sexe *" value={form.sexe} onChange={(v) => set("sexe", v as "M" | "F")} options={[{ value: "M", label: "Garçon" }, { value: "F", label: "Fille" }]} />
            <F label="Date de naissance *" type="date" value={form.date_naissance} onChange={(v) => set("date_naissance", v)} required />
            <F label="Téléphone parent / tuteur" value={form.telephone_parent} onChange={(v) => set("telephone_parent", v)} />
            <F label="Adresse" value={form.adresse} onChange={(v) => set("adresse", v)} className="md:col-span-2" />
            <F label="Personne à contacter" value={form.personne_a_contacter} onChange={(v) => set("personne_a_contacter", v)} />
            <F label="Téléphone urgence" value={form.telephone_urgence} onChange={(v) => set("telephone_urgence", v)} />
            <F label="Couverture médicale" value={form.couverture_medicale} onChange={(v) => set("couverture_medicale", v)} />
            <Select label="Structure de référence" value={form.structure_reference} onChange={(v) => set("structure_reference", v)} options={[{ value: "", label: "—" }, ...STRUCTURES_REFERENCE.map((s) => ({ value: s.value, label: s.label }))]} />
          </Grid>
        </Section>

        <Section title="Antécédents personnels">
          <Grid>
            <TA label="Médicaux" value={form.atcd_medicaux} onChange={(v) => set("atcd_medicaux", v)} />
            <TA label="Chirurgicaux" value={form.atcd_chirurgicaux} onChange={(v) => set("atcd_chirurgicaux", v)} />
            <TA label="Allergiques" value={form.atcd_allergiques} onChange={(v) => set("atcd_allergiques", v)} />
            <TA label="Médicamenteux" value={form.atcd_medicamenteux} onChange={(v) => set("atcd_medicamenteux", v)} />
          </Grid>
        </Section>

        <Section title="Antécédents familiaux">
          <Grid>
            <TA label="Malformations" value={form.atcd_familiaux_malformations} onChange={(v) => set("atcd_familiaux_malformations", v)} />
            <TA label="Pathologies héréditaires" value={form.atcd_familiaux_hereditaires} onChange={(v) => set("atcd_familiaux_hereditaires", v)} />
            <TA label="Autres" value={form.atcd_familiaux_autres} onChange={(v) => set("atcd_familiaux_autres", v)} className="md:col-span-2" />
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
