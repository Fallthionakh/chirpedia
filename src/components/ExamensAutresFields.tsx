import { useEffect, useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { findSimilar } from "@/lib/similarity";

export type ExamenAutre = { libelle: string; categorie: string; valeur: string };

/** Ajout d'examens supplémentaires (catalogue laboratoire / imagerie, enrichissable). */
export function ExamensAutresFields({ value, onChange, disabled, exclude = [], inputClass }: {
  value: ExamenAutre[]; onChange: (v: ExamenAutre[]) => void; disabled?: boolean; exclude?: string[]; inputClass: string;
}) {
  const [catalogue, setCatalogue] = useState<{ nom: string; categorie: string }[]>([]);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("laboratoire");
  useEffect(() => {
    supabase.from("catalogue_examens").select("nom,categorie").eq("actif", true).order("nom").then(({ data }) => setCatalogue(data ?? []));
  }, []);
  const taken = useMemo(() => new Set([...exclude, ...value.map((v) => v.libelle)].map((s) => s.toLowerCase())), [exclude, value]);
  const options = catalogue.filter((c) => c.categorie === cat && !taken.has(c.nom.toLowerCase()));

  const add = async () => {
    let nom = q.trim();
    if (!nom) return;
    const sim = findSimilar(catalogue, (c) => c.nom, nom);
    if (sim && (sim.identical || confirm(`Un examen proche existe : « ${sim.item.nom} ». Utiliser l'existant ?`))) nom = sim.item.nom;
    else {
      const { error } = await supabase.from("catalogue_examens").insert({ nom, categorie: cat });
      if (error && !/duplicate|unique/i.test(error.message)) return toast.error(error.message);
      setCatalogue((s) => [...s, { nom, categorie: cat }]);
    }
    if (taken.has(nom.toLowerCase())) return toast.info("Examen déjà présent");
    onChange([...value, { libelle: nom, categorie: cat, valeur: "" }]);
    setQ("");
  };

  return (
    <div className="mt-4 space-y-3">
      {value.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-4">
          {value.map((e, i) => (
            <label key={e.libelle} className="block">
              <span className="mb-1 flex items-center justify-between text-xs font-medium">
                <span>{e.libelle} <span className="text-muted-foreground">({e.categorie === "imagerie" ? "imagerie" : "labo"})</span></span>
                {!disabled && <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-destructive" aria-label="Retirer"><X className="h-3.5 w-3.5" /></button>}
              </span>
              <input disabled={disabled} value={e.valeur} onChange={(ev) => onChange(value.map((x, j) => (j === i ? { ...x, valeur: ev.target.value } : x)))} className={inputClass} />
            </label>
          ))}
        </div>
      )}
      {!disabled && (
        <div className="flex flex-wrap items-end gap-2 rounded-md border border-dashed p-3">
          <select value={cat} onChange={(e) => setCat(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="laboratoire">Laboratoire</option><option value="imagerie">Imagerie</option>
          </select>
          <input list="examens-autres-list" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void add(); } }} placeholder="Choisir ou saisir un examen…" className="min-w-[220px] flex-1 rounded-md border bg-background px-3 py-2 text-sm" />
          <datalist id="examens-autres-list">{options.map((o) => <option key={o.nom} value={o.nom} />)}</datalist>
          <button type="button" onClick={() => void add()} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Ajouter un examen</button>
        </div>
      )}
    </div>
  );
}
