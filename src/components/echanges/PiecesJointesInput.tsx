import { Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { ECHANGES_MAX_FICHIER, tailleLisible } from "@/lib/echanges";

/** Sélection de pièces jointes de tout type (50 Mo max chacune). */
export function PiecesJointesInput({ fichiers, onChange, disabled }: { fichiers: File[]; onChange: (f: File[]) => void; disabled?: boolean }) {
  const ajouter = (list: FileList | null) => {
    if (!list?.length) return;
    const ok: File[] = [];
    for (const f of Array.from(list)) {
      if (f.size > ECHANGES_MAX_FICHIER) toast.error(`« ${f.name} » dépasse 50 Mo`);
      else ok.push(f);
    }
    onChange([...fichiers, ...ok]);
  };
  return (
    <div className="space-y-2">
      <label className={`flex cursor-pointer items-center gap-2 rounded-md border border-dashed bg-background px-3 py-2.5 text-sm hover:bg-accent ${disabled ? "pointer-events-none opacity-60" : ""}`}>
        <Paperclip className="h-4 w-4" />
        <span className="text-muted-foreground">Joindre des documents (tout type, 50 Mo max chacun)</span>
        <input type="file" multiple className="hidden" onChange={(e) => { ajouter(e.target.files); e.currentTarget.value = ""; }} />
      </label>
      {fichiers.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {fichiers.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs">
              <span className="max-w-[14rem] truncate" title={f.name}>{f.name}</span>
              <span className="text-muted-foreground">{tailleLisible(f.size)}</span>
              {!disabled && <button type="button" aria-label={`Retirer ${f.name}`} onClick={() => onChange(fichiers.filter((_, j) => j !== i))}><X className="h-3 w-3" /></button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
