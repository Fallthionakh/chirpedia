import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDate } from "@/lib/medical";
import { vpaLabel, type VpaNumber } from "@/lib/vpa-number";

// Pastille du N° VPA : numéro principal, et puce discrète « +N » qui révèle
// les autres numéros enregistrés pour le même patient.
export function VpaBadge({ value, others = [], onEdit, emptyLabel = "Sans VPA" }: { value: VpaNumber; others?: string[]; onEdit?: () => void; emptyLabel?: string }) {
  const label = vpaLabel(value);
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      {label ? (
        <button type="button" onClick={onEdit} disabled={!onEdit} title={onEdit ? "Modifier le N° VPA" : undefined} className="rounded-full bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary enabled:hover:bg-primary/20">
          {label}{value.date_vpa && <span className="ml-1 font-sans font-normal text-muted-foreground">· {formatDate(value.date_vpa)}</span>}
        </button>
      ) : onEdit ? (
        <button type="button" onClick={onEdit} title="Aucun numéro VPA enregistré : cliquer pour le saisir" className="rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning-foreground hover:bg-warning/25">+ Saisir N° VPA</button>
      ) : (
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{emptyLabel}</span>
      )}
      {others.length > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" aria-label={`${others.length} autre(s) numéro(s) VPA`} title="Autres numéros VPA enregistrés pour ce patient" className="rounded-full border border-dashed px-1.5 text-[10px] font-semibold text-muted-foreground hover:bg-accent">+{others.length}</button>
          </PopoverTrigger>
          <PopoverContent className="w-56 p-3 text-xs">
            <p className="mb-1 font-medium">Autres numéros VPA du patient</p>
            <ul className="space-y-0.5 font-mono">{others.map((o) => <li key={o}>{o}</li>)}</ul>
            <p className="mt-2 text-muted-foreground">Le numéro de la ligne est conservé ; vérifiez s'il s'agit d'une saisie en double.</p>
          </PopoverContent>
        </Popover>
      )}
    </span>
  );
}
