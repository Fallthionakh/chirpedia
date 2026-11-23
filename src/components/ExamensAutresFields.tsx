import { SearchableSelect } from "@/components/SearchableSelect";
import { useEffect, useMemo, useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { findSimilar } from "@/lib/similarity";
import { referenceExams, unitsFor, type LabReference } from "@/lib/lab-references";
import { LabValueInput } from "@/components/LabValueInput";

export type ExamenAutre = { libelle: string; categorie: string; valeur: string; unite?: string };

/** Ajout d'examens : prestation (référentiel / catalogue), unité, valeur avec surlignage hors normes. */
export function ExamensAutresFields({ value, onChange, disabled, exclude = [], inputClass, refs = [], sexe, ageJours }: {
  value: ExamenAutre[]; onChange: (v: ExamenAutre[]) => void; disabled?: boolean; exclude?: string[]; inputClass: string;
  refs?: LabReference[]; sexe?: string | null; ageJours?: number | null;
}) {
  const [catalogue, setCatalogue] = useState<{ nom: string; categorie: string }[]>([]);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("laboratoire");
  const [unite, setUnite] = useState("");
  const [val, setVal] = useState("");
  useEffect(() => {
    supabase.from("catalogue_examens").select("nom,categorie").eq("actif", true).order("nom").then(({ data }) => setCatalogue(data ?? []));
  }, []);
  const taken = useMemo(() => new Set([...exclude, ...value.map((v) => v.libelle)].map((s) => s.toLowerCase())), [exclude, value]);
  const options = useMemo(() => {
    const base = catalogue.filter((c) => c.categorie === cat).map((c) => c.nom);
    const all = cat === "laboratoire" ? [...referenceExams(refs), ...base] : base;
    return [...new Set(all)].filter((n) => !taken.has(n.toLowerCase()));
  }, [catalogue, cat, refs, taken]);
  const qUnits = unitsFor(refs, q);
  useEffect(() => { setUnite(qUnits[0] ?? ""); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = async () => {
    let nom = q.trim();
    if (!nom) return;
    const known = options.find((o) => o.toLowerCase() === nom.toLowerCase());
    if (known) nom = known;
    else {
      const sim = findSimilar(catalogue, (c) => c.nom, nom);
      if (sim && (sim.identical || confirm(`Un examen proche existe : « ${sim.item.nom} ». Utiliser l'existant ?`))) nom = sim.item.nom;
      else {
        const { error } = await supabase.from("catalogue_examens").insert({ nom, categorie: cat });
        if (error && !/duplicate|unique/i.test(error.message)) return toast.error(error.message);
        setCatalogue((s) => [...s, { nom, categorie: cat }]);
      }
    }
    if (taken.has(nom.toLowerCase())) return toast.info("Examen déjà présent");
    onChange([...value, { libelle: nom, categorie: cat, valeur: val, unite: unite || undefined }]);
    setQ(""); setVal(""); setUnite("");
  };

  const set = (i: number, patch: Partial<ExamenAutre>) => onChange(value.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <div className="mt-4 space-y-3">
      {value.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-4">
          {value.map((e, i) => (
            <div key={e.libelle} className="block">
              <span className="mb-1 flex items-center justify-between text-xs font-medium">
                <span>{e.libelle} <span className="text-muted-foreground">({e.categorie === "imagerie" ? "imagerie" : "labo"})</span></span>
                {!disabled && <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="text-muted-foreground hover:text-destructive" aria-label="Retirer"><X className="h-3.5 w-3.5" /></button>}
              </span>
              {e.categorie === "imagerie"
                ? <input disabled={disabled} value={e.valeur} onChange={(ev) => set(i, { valeur: ev.target.value })} className={inputClass} />
                : <LabValueInput examen={e.libelle} refs={refs} sexe={sexe} ageJours={ageJours} disabled={disabled} value={e.valeur} onChange={(v) => set(i, { valeur: v })} className={inputClass}
                    unite={e.unite ?? null} onUniteChange={(u) => set(i, { unite: u })} />}
            </div>
          ))}
        </div>
      )}
      {!disabled && (
        <div className="flex flex-wrap items-end gap-2 rounded-md border border-dashed p-3">
          <label className="text-xs font-medium">Type
            <SearchableSelect value={cat} onChange={(e) => setCat(e.target.value)} className="mt-1 block rounded-md border bg-background px-3 py-2 text-sm">
              <option value="laboratoire">Laboratoire</option><option value="imagerie">Imagerie</option>
            </SearchableSelect>
          </label>
          <label className="min-w-[200px] flex-1 text-xs font-medium">Prestation
            <input list="examens-autres-list" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void add(); } }} placeholder="Choisir ou saisir un examen…" className="mt-1 block w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <datalist id="examens-autres-list">{options.map((o) => <option key={o} value={o} />)}</datalist>
          {cat === "laboratoire" && (
            <label className="text-xs font-medium">Unité
              <input list="examens-unites-list" value={unite} onChange={(e) => setUnite(e.target.value)} placeholder="Unité" className="mt-1 block w-24 rounded-md border bg-background px-2 py-2 text-sm" />
              <datalist id="examens-unites-list">{qUnits.map((u) => <option key={u} value={u} />)}</datalist>
            </label>
          )}
          <label className="w-36 text-xs font-medium">Valeur
            {cat === "laboratoire" && q.trim()
              ? <div className="mt-1"><LabValueInput examen={q} refs={refs} sexe={sexe} ageJours={ageJours} value={val} onChange={setVal} className="w-full rounded-md border bg-background px-2 py-2 text-sm" unite={unite || null} /></div>
              : <input value={val} onChange={(e) => setVal(e.target.value)} className="mt-1 block w-full rounded-md border bg-background px-2 py-2 text-sm" />}
          </label>
          <button type="button" onClick={() => void add()} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Ajouter un examen</button>
        </div>
      )}
    </div>
  );
}
