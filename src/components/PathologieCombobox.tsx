import { useEffect, useId, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AddPathologieDialog, type Groupe } from "@/components/DiagnosticsPicker";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { exactSelectOption } from "@/lib/select-options";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

/**
 * Combobox simple : champ texte avec liste déroulante (datalist) issue de la table pathologies.
 * Permet la saisie libre et stocke un texte (compatible avec les colonnes text existantes).
 */
export function PathologieCombobox({
  label,
  value,
  onChange,
  placeholder = "Choisir ou saisir une pathologie…",
  className,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}) {
  const [items, setItems] = useState<string[]>([]);
  const [groupes, setGroupes] = useState<Groupe[]>([]);
  const [adding, setAdding] = useState(false);
  const listId = useId();

  useEffect(() => {
    (async () => {
      const [p, g] = await Promise.all([
        fetchAllRows((from, to) => supabase.from("pathologies").select("nom").order("nom").order("id").range(from, to)),
        fetchAllRows((from, to) => supabase.from("groupes_diagnostiques").select("id,nom").order("nom").order("id").range(from, to)),
      ]);
      setItems((p.data ?? []).map((d) => d.nom));
      setGroupes(g.data ?? []);
    })();
  }, []);

  return (
    <div className={`block ${className ?? ""}`}>
    <label>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input
        list={listId}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
      />
      <datalist id={listId}>
        {items.map((n) => <option key={n} value={n} />)}
      </datalist>
    </label>
    {!disabled && value.trim() && !exactSelectOption(items.map(n => ({ id: n, libelle: n })), value) && <Button type="button" variant="outline" size="sm" className="mt-2 h-auto whitespace-normal" onClick={() => setAdding(true)}><Plus />Ajouter « {value.trim()} » au référentiel</Button>}
    {adding && <AddPathologieDialog nom={value.trim()} groupes={groupes} onCancel={() => setAdding(false)} onAdded={(p, g) => {
      setItems(previous => [...new Set([...previous, p.nom])]);
      if (g) setGroupes(previous => [...previous.filter(x => x.id !== g.id), g]);
      onChange(p.nom); setAdding(false);
      window.dispatchEvent(new Event("diagnostic-reference-changed"));
    }} />}
    </div>
  );
}
