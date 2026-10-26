import { AlertTriangle, Droplet } from "lucide-react";
import { NFS_GROUPS, nfsUnit, type NfsData, type NfsValue } from "@/lib/nfs";
import { cn } from "@/lib/utils";

export function NfsFields({ value, onChange, disabled }: { value: NfsData; onChange: (v: NfsData) => void; disabled?: boolean }) {
  const set = (key: string, patch: NfsValue) => onChange({ ...value, [key]: { ...value[key], ...patch } });
  const nbCrit = Object.values(value).filter((x) => x?.critique && x.valeur).length;
  return (
    <div className="mb-4 rounded-lg border bg-card">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <h4 className="flex items-center gap-2 text-sm font-semibold"><Droplet className="h-4 w-4 text-destructive" />NFS — Hémogramme</h4>
        {nbCrit > 0 && <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-xs font-medium text-destructive">{nbCrit} critique(s)</span>}
      </div>
      <div className="grid gap-4 p-3 lg:grid-cols-3">
        {NFS_GROUPS.map((g) => (
          <div key={g.title}>
            <div className="mb-1 text-xs font-semibold uppercase text-muted-foreground">{g.title}</div>
            <div className="space-y-1">
              {g.fields.map((fd) => {
                const v = value[fd.key] ?? {};
                const crit = !!v.critique;
                return (
                  <div key={fd.key} className={cn("grid grid-cols-[1fr_5rem_5.5rem_auto] items-center gap-1 rounded px-1 py-0.5", crit && "bg-destructive/10")}>
                    <div className="min-w-0 text-xs leading-tight"><span className="font-medium">{fd.abbr}</span> <span className="text-muted-foreground">{fd.label}</span>{fd.ref && <div className="text-[10px] text-muted-foreground">Réf. {fd.ref}</div>}</div>
                    <input inputMode="decimal" disabled={disabled} value={v.valeur ?? ""} onChange={(e) => set(fd.key, { valeur: e.target.value })}
                      className={cn("h-8 w-full rounded-md border bg-background px-2 text-sm", crit && "border-destructive font-semibold text-destructive")} />
                    <select disabled={disabled} value={nfsUnit(fd, v)} onChange={(e) => set(fd.key, { unite: e.target.value })} className="h-8 w-full rounded-md border bg-background px-1 text-xs">
                      {fd.unites.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                    <button type="button" disabled={disabled} title={crit ? "Retirer le marquage critique" : "Marquer comme critique"} onClick={() => set(fd.key, { critique: !crit })}
                      className={cn("flex h-8 w-8 items-center justify-center rounded-md border", crit ? "border-destructive bg-destructive text-destructive-foreground" : "text-muted-foreground hover:bg-accent")}>
                      <AlertTriangle className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="border-t px-3 py-1.5 text-[11px] text-muted-foreground">Cliquez sur ⚠ pour marquer vous-même un résultat critique : il sera surligné en rouge à l'écran et dans le PDF.</p>
    </div>
  );
}
