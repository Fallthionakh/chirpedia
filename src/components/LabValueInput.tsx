import { SearchableSelect } from "@/components/SearchableSelect";
import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { interpretLab, loadLabReferences, unitsFor, type LabReference } from "@/lib/lab-references";
import { cn } from "@/lib/utils";

export function useLabReferences() {
  const [refs, setRefs] = useState<LabReference[]>([]);
  useEffect(() => { void loadLabReferences().then(setRefs); }, []);
  return refs;
}

/** Champ de résultat biologique avec unité (référentiel) : rouge si hors normes, explication au survol. */
export function LabValueInput({ examen, value, onChange, disabled, className, refs, sexe, ageJours, unite, onUniteChange }: {
  examen: string; value: string; onChange: (v: string) => void; disabled?: boolean; className: string;
  refs: LabReference[]; sexe?: string | null; ageJours?: number | null;
  unite?: string | null; onUniteChange?: (u: string) => void;
}) {
  const units = unitsFor(refs, examen);
  const current = unite || units[0] || "";
  const it = interpretLab(refs, examen, value, { sexe, ageJours, unite: current || null });
  const abn = it && (it.level === "bas" || it.level === "haut" || it.level === "critique");
  const opts = current && !units.includes(current) ? [current, ...units] : units;
  return (
    <div title={it?.message}>
      <div className="flex gap-1">
        <div className="relative flex-1">
          <input disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} title={it?.message}
            className={cn(className, abn && "border-destructive bg-destructive/10 font-semibold text-destructive", it?.level === "critique" && "ring-2 ring-destructive")} />
          {abn && <AlertTriangle className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-destructive" />}
        </div>
        {onUniteChange && opts.length > 0 && (
          <SearchableSelect disabled={disabled} value={current} onChange={(e) => onUniteChange(e.target.value)} aria-label={`Unité ${examen}`}
            className="max-w-[90px] rounded-md border bg-background px-1 text-xs">
            {opts.map((u) => <option key={u} value={u}>{u}</option>)}
          </SearchableSelect>
        )}
      </div>
      {abn && <p className="mt-0.5 text-[11px] text-destructive">{it.level === "critique" ? "Critique" : it.level === "bas" ? "Bas" : "Élevé"}</p>}
    </div>
  );
}
