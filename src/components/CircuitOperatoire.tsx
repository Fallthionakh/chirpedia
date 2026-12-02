import { useEffect, useState } from "react";
import { CalendarCheck, ChevronRight, ClipboardList, HeartPulse, Stethoscope } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export type CircuitTab = "attente" | "programme" | "anesthesie" | "realisees";

const STEPS: { tab: CircuitTab; title: string; hint: string; icon: typeof ClipboardList }[] = [
  { tab: "attente", title: "À programmer", hint: "Consultés, hospitalisés ou en attente", icon: ClipboardList },
  { tab: "programme", title: "Programmés", hint: "Date, équipe et N° VPA", icon: CalendarCheck },
  { tab: "anesthesie", title: "Au bloc", hint: "Surveillance anesthésique en cours", icon: HeartPulse },
  { tab: "realisees", title: "Opérés", hint: "Intervention et CRO", icon: Stethoscope },
];

// Schéma du circuit opératoire affiché en haut des listes du bloc.
export function CircuitOperatoire({ active, onSelect, tabs, reload }: { active: string; onSelect: (t: CircuitTab) => void; tabs: CircuitTab[]; reload?: number }) {
  const [counts, setCounts] = useState<Partial<Record<CircuitTab, number>>>({});
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [a, p, s, r] = await Promise.all([
        supabase.from("attente_programmation").select("id", { count: "exact", head: true }).eq("statut", "en_attente"),
        supabase.from("programmation_interventions").select("id", { count: "exact", head: true }).is("deleted_at", null).in("statut", ["programme", "reporte"]),
        supabase.from("anesthetic_monitoring").select("id", { count: "exact", head: true }).eq("status", "en_cours"),
        supabase.from("interventions").select("id", { count: "exact", head: true }).is("deleted_at", null),
      ]);
      if (cancelled) return;
      setCounts({ attente: a.count ?? undefined, programme: p.count ?? undefined, anesthesie: s.count ?? undefined, realisees: r.count ?? undefined });
    })();
    return () => { cancelled = true; };
  }, [reload]);
  const steps = STEPS.filter((s) => tabs.includes(s.tab));
  return (
    <nav aria-label="Circuit opératoire" className="rounded-xl border bg-card p-2 shadow-xs">
      <ol className="grid grid-cols-2 gap-2 md:flex md:items-stretch">
        {steps.map((s, i) => {
          const Icon = s.icon; const on = active === s.tab;
          return (
            <li key={s.tab} className="flex min-w-0 items-center gap-2 md:flex-1">
              <button type="button" onClick={() => onSelect(s.tab)} aria-current={on ? "step" : undefined}
                className={`flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors ${on ? "bg-primary/10 ring-1 ring-primary/30" : "hover:bg-accent/60"}`}>
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${on ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}><Icon className="h-4 w-4" /></span>
                <span className="min-w-0">
                  <span className="flex items-baseline gap-2"><span className={`truncate text-sm font-semibold ${on ? "text-primary" : ""}`}>{i + 1}. {s.title}</span>{counts[s.tab] != null && <span className="text-xs font-medium text-muted-foreground">{counts[s.tab]}</span>}</span>
                  <span className="block truncate text-xs text-muted-foreground">{s.hint}</span>
                </span>
              </button>
              {i < steps.length - 1 && <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted-foreground md:block" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
