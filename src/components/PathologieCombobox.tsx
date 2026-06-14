import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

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
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [items, setItems] = useState<string[]>([]);
  const listId = `path-list-${label.replace(/\s+/g, "-").toLowerCase()}`;

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("pathologies").select("nom").order("nom");
      setItems((data ?? []).map((d) => d.nom));
    })();
  }, []);

  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input
        list={listId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
      />
      <datalist id={listId}>
        {items.map((n) => <option key={n} value={n} />)}
      </datalist>
    </label>
  );
}
