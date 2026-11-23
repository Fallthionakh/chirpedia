import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { CreatableSelect } from "@/components/CreatableSelect";
import { dropdownLabelSchema, type DropdownScope } from "@/lib/dropdown-labels";
import { normalizeLabel } from "@/lib/similarity";
import { fetchAllRows } from "@/lib/fetch-all-rows";

export function SharedLabelSelect({ scope, label, value, onChange, options = [], disabled = false }: {
  scope: DropdownScope; label?: string; value: string; onChange: (v: string) => void;
  options?: { id: string; libelle: string }[]; disabled?: boolean;
}) {
  const { user } = useAuth();
  const client = useQueryClient();
  const key = ["dropdown-labels", user?.id, scope];
  const query = useQuery({
    queryKey: key, enabled: !!user, staleTime: 30_000,
    queryFn: async () => {
      const req = supabase.from("dropdown_labels").select("label").eq("scope", scope).order("label").order("id");
      const { data, error } = await fetchAllRows((from, to) => req.range(from, to));
      if (error) throw new Error(error.message);
      return (data ?? []).map(o => ({ id: o.label, libelle: o.label }));
    },
  });
  const all = [...options];
  for (const option of query.data ?? []) if (!all.some(o => normalizeLabel(o.libelle) === normalizeLabel(option.libelle))) all.push(option);
  if (value && !all.some(o => o.id === value)) all.push({ id: value, libelle: value });
  return <div className="min-w-0"><CreatableSelect label={label} value={value} onChange={onChange} options={all} disabled={disabled}
    placeholder="Rechercher ou ajouter…" onCreate={user ? async raw => {
      const label = dropdownLabelSchema.parse(raw);
      const normalized_label = normalizeLabel(label);
      const { data, error } = await supabase.from("dropdown_labels").insert({ scope, label, normalized_label, created_by: user.id }).select("label").single();
      if (error) {
        if (error.code !== "23505") throw error;
        const existing = await supabase.from("dropdown_labels").select("label").eq("scope", scope).eq("normalized_label", normalized_label).single();
        if (existing.error) throw existing.error;
        await client.invalidateQueries({ queryKey: key });
        return existing.data.label;
      }
      await client.invalidateQueries({ queryKey: key });
      return data.label;
    } : undefined} />
    {query.isError && <p role="alert" className="text-xs text-destructive">Les choix enregistrés sont indisponibles.</p>}
  </div>;
}