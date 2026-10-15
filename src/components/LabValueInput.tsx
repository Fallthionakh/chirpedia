import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { interpretLab, loadLabReferences, type LabReference } from "@/lib/lab-references";
import { cn } from "@/lib/utils";

export function useLabReferences() {
  const [refs, setRefs] = useState<LabReference[]>([]);
  useEffect(() => { void loadLabReferences().then(setRefs); }, []);
  return refs;
}

/** Champ de résultat biologique : rouge si hors normes, explication au survol. Ne modifie pas la valeur saisie. */
export function LabValueInput({ examen, value, onChange, disabled, className, refs, sexe, ageJours }: {
  examen: string; value: string; onChange: (v: string) => void; disabled?: boolean; className: string;
  refs: LabReference[]; sexe?: string | null; ageJours?: number | null;
}) {
  const it = interpretLab(refs, examen, value, { sexe, ageJours });
  const abn = it && (it.level === "bas" || it.level === "haut" || it.level === "critique");
  return (
    <div className="relative" title={it?.message}>
      <input disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} title={it?.message}
        className={cn(className, abn && "border-destructive bg-destructive/10 font-semibold text-destructive", it?.level === "critique" && "ring-2 ring-destructive")} />
      {abn && <AlertTriangle className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-destructive" />}
      {abn && <p className="mt-0.5 text-[11px] text-destructive">{it.level === "critique" ? "Critique" : it.level === "bas" ? "Bas" : "Élevé"}</p>}
    </div>
  );
}
