import { createFileRoute, Link } from "@tanstack/react-router";
import { AlertTriangle, BedDouble, CheckCircle2, RefreshCw } from "lucide-react";
import { useTraitementsEnRetard, type TraitementEnRetard } from "@/hooks/use-traitements-en-retard";

export const Route = createFileRoute("/_authenticated/suivi-traitements")({
  head: () => ({ meta: [{ title: "Traitements en retard — CHIRPED" }] }),
  component: SuiviTraitements,
});

function retard(min: number) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  if (h < 24) return `${h} h${m ? ` ${m}` : ""}`;
  return `${Math.floor(h / 24)} j ${h % 24} h`;
}

function SuiviTraitements() {
  const { items, count, charge, recharger } = useTraitementsEnRetard(true);
  const parSejour = new Map<string, TraitementEnRetard[]>();
  for (const it of items) parSejour.set(it.hospitalisation_id, [...(parSejour.get(it.hospitalisation_id) ?? []), it]);
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 p-3 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">Traitements non faits en retard</h1>
          <p className="text-sm text-muted-foreground">Patients actuellement hospitalisés · actualisé chaque minute</p>
        </div>
        <button onClick={() => void recharger()} className="inline-flex h-10 items-center gap-2 rounded-md border bg-card px-3 text-sm hover:bg-accent"><RefreshCw className="h-4 w-4" />Actualiser</button>
      </div>

      {charge && count === 0 && (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="h-6 w-6 shrink-0" /><span className="font-medium">Aucun traitement en retard. Bravo !</span>
        </div>
      )}
      {count > 0 && (
        <div role="alert" className="flex items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-destructive">
          <AlertTriangle className="h-6 w-6 shrink-0" />
          <span><b>{count}</b> prise{count > 1 ? "s" : ""} ou acte{count > 1 ? "s" : ""} en retard chez <b>{parSejour.size}</b> patient{parSejour.size > 1 ? "s" : ""}. Ouvrez la fiche pour marquer Fait ou Non fait (motif).</span>
        </div>
      )}

      <ul className="space-y-3">
        {[...parSejour.entries()].map(([sejour, lignes]) => (
          <li key={sejour} className="overflow-hidden rounded-xl border bg-card shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-secondary/40 px-4 py-3">
              <div className="min-w-0">
                <div className="truncate font-semibold">{lignes[0].prenom} {lignes[0].nom}</div>
                <div className="font-mono text-xs text-muted-foreground">{lignes[0].numero_dossier}</div>
              </div>
              <Link to="/hospitalisations/$id" params={{ id: sejour }} className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                <BedDouble className="h-4 w-4" />Ouvrir la fiche
              </Link>
            </div>
            <ul className="divide-y">
              {lignes.map((l) => (
                <li key={l.execution_id} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
                  <div className="min-w-0">
                    <div className="break-words font-medium">{l.libelle}</div>
                    <div className="text-xs text-muted-foreground">Prévu le {new Date(l.scheduled_at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}{l.type === "acte" ? " · acte infirmier" : ""}</div>
                  </div>
                  <span className="shrink-0 rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-semibold text-destructive">+{retard(l.retard_minutes)}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
