import { SearchableSelect } from "@/components/SearchableSelect";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Bed = { id: string; service: string; room: string | null; label: string; status: string };

/**
 * Sélecteur de lit.
 * - Affiche la liste des lits actifs (filtrée par service si renseigné, sinon tous services).
 * - Exclut les lits déjà occupés par une hospitalisation en cours.
 */
export function BedPicker({ service, value, onChange, onServiceChange, excludeHospitalisationId }: { service: string; value: string; onChange: (v: string) => void; onServiceChange?: (s: string) => void; excludeHospitalisationId?: string }) {
  const [beds, setBeds] = useState<Bed[]>([]);
  const [occupied, setOccupied] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      setLoaded(false);
      let bedsQ = supabase.from("beds").select("id,service,room,label,status").eq("status", "actif").order("service").order("label");
      if (service.trim()) bedsQ = bedsQ.eq("service", service);
      let hospQ = supabase.from("hospitalisations").select("id,lit,service").is("date_sortie", null).is("deleted_at", null).neq("hospitalization_status", "cloturee");
      if (service.trim()) hospQ = hospQ.eq("service", service);
      const [{ data: bs }, { data: hs }] = await Promise.all([bedsQ, hospQ]);
      setBeds((bs ?? []) as Bed[]);
      const occ = new Set<string>();
      ((hs ?? []) as { id: string; lit: string | null; service: string | null }[])
        .filter((h) => h.id !== excludeHospitalisationId && h.lit)
        .forEach((h) => occ.add(`${h.service ?? ""}::${h.lit}`));
      setOccupied(occ);
      setLoaded(true);
    })();
  }, [service, excludeHospitalisationId]);

  const options = useMemo(
    () => beds.filter((b) => !occupied.has(`${b.service}::${b.label}`)),
    [beds, occupied],
  );

  const selectedBedId = useMemo(
    () => options.find((b) => b.label === value && (!service.trim() || b.service === service))?.id ?? "",
    [options, service, value],
  );

  useEffect(() => {
    if (!loaded || !value || selectedBedId) return;
    onChange("");
  }, [loaded, onChange, selectedBedId, value]);

  if (!loaded) return <input value={value} disabled placeholder="…" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />;
  if (beds.length === 0) {
    return (
      <div className="space-y-1">
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="Saisie libre (aucun lit actif défini)" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
        <p className="text-[11px] text-muted-foreground">Astuce : créez des lits dans <span className="font-medium">Lits</span> pour activer la sélection.</p>
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <SearchableSelect value={selectedBedId} onChange={(e) => {
        const b = options.find((x) => x.id === e.target.value);
        onChange(b?.label ?? "");
        if (b && onServiceChange && b.service && b.service !== service) onServiceChange(b.service);
      }} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
        <option value="">— Choisir un lit disponible —</option>
        {options.map((b) => (
          <option key={b.id} value={b.id}>
            {b.service ? `[${b.service}] ` : ""}{b.room ? `Ch. ${b.room} · ` : ""}Lit {b.label}
          </option>
        ))}
      </SearchableSelect>
      {options.length === 0 && <p className="text-[11px] text-muted-foreground">Aucun lit disponible (tous occupés).</p>}
    </div>
  );
}
