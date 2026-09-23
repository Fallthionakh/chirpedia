import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { normalizeDiag } from "@/lib/rapports";

/** Barre de recherche multicritère partagée par tous les rapports. */
export function RapportFiltres({
  value,
  onChange,
  placeholder = "Rechercher une affection, un groupe, un acte…",
  resultats,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  resultats?: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card/60 p-2">
      <div className="relative min-w-[240px] flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="h-9 pl-8"
        />
      </div>
      {resultats !== undefined && (
        <span className="text-xs text-muted-foreground">{resultats} ligne(s)</span>
      )}
      {value && (
        <Button variant="ghost" size="sm" onClick={() => onChange("")}>
          <X className="mr-1 h-4 w-4" /> Effacer
        </Button>
      )}
    </div>
  );
}

/** Vrai si le libellé correspond à la recherche (accents et latéralité ignorés). */
export function matchRapport(label: string | null | undefined, q: string): boolean {
  const query = normalizeDiag(q);
  if (!q.trim()) return true;
  return normalizeDiag(label).includes(query);
}

/** Filtre une hiérarchie Groupe → Détails : garde le groupe si lui ou un enfant correspond. */
export function filterGroups<C extends { diag?: string; label?: string }, G extends { name: string; children: C[] }>(
  groups: G[],
  q: string,
): G[] {
  if (!q.trim()) return groups;
  const out: G[] = [];
  for (const g of groups) {
    if (matchRapport(g.name, q)) { out.push(g); continue; }
    const children = g.children.filter((c) => matchRapport(c.diag ?? c.label ?? "", q));
    if (children.length) out.push({ ...g, children });
  }
  return out;
}
