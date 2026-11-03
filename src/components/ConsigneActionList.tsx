import { Button } from "@/components/ui/button";
import { Check, Undo2 } from "lucide-react";
import { actionIsDone, type ConsigneAction } from "@/lib/consigne-actions";

export function ConsigneActionList({ actions, disabled, onToggle }: {
  actions: ConsigneAction[];
  disabled?: boolean;
  onToggle: (index: number, done: boolean) => void;
}) {
  return <ul className="mt-2 divide-y divide-border/60">
    {actions.map((action, index) => {
      const done = actionIsDone(action);
      return <li key={index} className="flex items-start gap-2 py-2">
        <Button variant="outline" size="icon" className={`h-7 w-7 shrink-0 ${done ? "border-success/40 bg-success/15 text-success" : "border-warning/50 bg-background"}`}
          disabled={disabled} aria-label={`${done ? "Rouvrir" : "Marquer faite"} : ${action.text}`} aria-pressed={done}
          title={done ? "Rouvrir cette action" : "Marquer cette action comme faite"}
          onClick={() => onToggle(index, !done)}>
          {done ? <Check /> : <span className="h-3 w-3 rounded-sm border border-muted-foreground" />}
        </Button>
        <div className="min-w-0 flex-1">
          <p className={`break-words text-sm ${done ? "text-muted-foreground line-through" : "text-foreground"}`}>{action.text}</p>
          {done && <p className="mt-0.5 text-[11px] text-success">Effectué{action.done_at ? ` · ${new Date(action.done_at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : ""}{action.done_nom ? ` · ${action.done_nom}` : ""}</p>}
        </div>
        {done && <Undo2 className="mt-1 h-3 w-3 text-muted-foreground" />}
      </li>;
    })}
  </ul>;
}