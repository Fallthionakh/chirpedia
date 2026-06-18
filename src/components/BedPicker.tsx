import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Bed = { id: string; service: string; room: string | null; label: string; status: string };

/**
 * Sélecteur de lit pour un service donné.
 * - Affiche les lits actifs du service.
 * - Marque ceux déjà occupés (hospitalisation en cours).
 * - Si aucun lit n'existe pour ce service, laisse une saisie libre.
 */
export function BedPicker({ service, value, onChange, excludeHospitalisationId }: { service: string; value: string; onChange: (v: string) => void; excludeHospitalisationId?: string }) {
  const [beds, setBeds] = useState<Bed[]>([]);
  const [occupied, setOccupied] = useState<Map<string, { prenom: string; nom: string }>>(new Map());
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!service.trim()) { setBeds([]); setOccupied(new Map()); setLoaded(true); return; }
    (async () => {
      setLoaded(false);
      const [{ data: bs }, { data: hs }] = await Promise.all([
        supabase.from("beds").select("id,service,room,label,status").eq("service", service).eq("status", "actif").order("label"),
        supabase.from("hospitalisations").select("id,lit,service,patient:patients(prenom,nom)").eq("service", service).is("date_sortie", null).neq("hospitalization_status", "cloturee"),
      ]);
      setBeds((bs ?? []) as Bed[]);
      const m = new Map<string, { prenom: string; nom: string }>();
      ((hs ?? []) as unknown as { id: string; lit: string | null; patient: { prenom: string; nom: string } | null }[])
        .filter((h) => h.id !== excludeHospitalisationId && h.lit)
        .forEach((h) => { if (h.patient) m.set(h.lit!, h.patient); });
      setOccupied(m);
      setLoaded(true);
    })();
  }, [service, excludeHospitalisationId]);

  const options = useMemo(() => beds.map((b) => ({ ...b, busy: occupied.get(b.label) })).filter((b) => !b.busy || b.label === value), [beds, occupied, value]);

  if (!loaded) return <input value={value} disabled placeholder="…" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />;
  if (beds.length === 0) {
    return (
      <div className="space-y-1">
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="Saisie libre (aucun lit défini pour ce service)" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
        <p className="text-[11px] text-muted-foreground">Astuce : créez les lits dans <span className="font-medium">Lits</span> pour activer la sélection.</p>
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
        <option value="">— Choisir un lit disponible —</option>
        {options.map((b) => (
          <option key={b.id} value={b.label}>
            {b.room ? `Ch. ${b.room} · ` : ""}Lit {b.label}
          </option>
        ))}
      </select>
      {options.length === 0 && <p className="text-[11px] text-muted-foreground">Aucun lit disponible dans ce service (tous occupés).</p>}
    </div>
  );
}
