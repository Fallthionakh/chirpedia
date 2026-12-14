import { useMemo, useState } from "react";
import { Users, UserRound, Briefcase, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { filtrerContacts, nomContact, postesDisponibles, resoudreDestinataires, type Contact } from "@/lib/echanges";

export type SelectionDestinataires = { tous: boolean; posteIds: string[]; userIds: string[] };
export const SELECTION_VIDE: SelectionDestinataires = { tous: false, posteIds: [], userIds: [] };

/** Choix des destinataires : tous les utilisateurs, par poste, ou individuellement (combinables). */
export function DestinatairesPicker({ contacts, moi, value, onChange }: {
  contacts: Contact[]; moi: string; value: SelectionDestinataires; onChange: (v: SelectionDestinataires) => void;
}) {
  const [recherche, setRecherche] = useState("");
  const actifs = useMemo(() => contacts.filter((c) => c.is_active && c.id !== moi)
    .sort((a, b) => nomContact(a).localeCompare(nomContact(b), "fr")), [contacts, moi]);
  const postes = useMemo(() => postesDisponibles(contacts, moi), [contacts, moi]);
  const visibles = useMemo(() => filtrerContacts(actifs, recherche), [actifs, recherche]);
  const total = resoudreDestinataires(contacts, value, moi).length;
  const parId = useMemo(() => new Map(actifs.map((c) => [c.id, c])), [actifs]);
  const posteParId = useMemo(() => new Map(postes.map((p) => [p.id, p])), [postes]);

  const basculer = (liste: string[], id: string, on: boolean) => (on ? [...new Set([...liste, id])] : liste.filter((x) => x !== id));

  return (
    <div className="space-y-3">
      <label className="flex cursor-pointer items-center gap-3 rounded-lg border bg-muted/40 px-3 py-2.5 text-sm font-medium">
        <Checkbox checked={value.tous} onCheckedChange={(v) => onChange({ ...value, tous: v === true })} />
        <Users className="h-4 w-4 text-primary" />
        Tous les utilisateurs ({actifs.length})
      </label>

      {!value.tous && (
        <>
          {postes.length > 0 && (
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground"><Briefcase className="h-3.5 w-3.5" />Par poste</p>
              <div className="flex flex-wrap gap-1.5">
                {postes.map((p) => {
                  const on = value.posteIds.includes(p.id);
                  return (
                    <button key={p.id} type="button" aria-pressed={on}
                      onClick={() => onChange({ ...value, posteIds: basculer(value.posteIds, p.id, !on) })}
                      className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 transition-colors ${on ? "bg-primary text-primary-foreground ring-primary" : "bg-card ring-border hover:bg-accent"}`}>
                      {p.libelle} · {p.effectif}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground"><UserRound className="h-3.5 w-3.5" />Individuellement</p>
            <Input placeholder="Rechercher un nom ou un poste…" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
            <div className="mt-2 max-h-52 overflow-y-auto rounded-lg border">
              {visibles.length === 0 ? <p className="p-3 text-sm text-muted-foreground">Aucun utilisateur trouvé.</p> : visibles.map((c) => {
                const viaPoste = c.poste_ids.some((p) => value.posteIds.includes(p));
                const on = viaPoste || value.userIds.includes(c.id);
                return (
                  <label key={c.id} className="flex cursor-pointer items-center gap-3 border-b px-3 py-2 text-sm last:border-0 hover:bg-accent/50">
                    <Checkbox checked={on} disabled={viaPoste} onCheckedChange={(v) => onChange({ ...value, userIds: basculer(value.userIds, c.id, v === true) })} />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{nomContact(c)}</span>
                      {c.postes.length > 0 && <span className="block truncate text-xs text-muted-foreground">{c.postes.join(", ")}</span>}
                    </span>
                    {viaPoste && <span className="text-[11px] text-muted-foreground">via poste</span>}
                  </label>
                );
              })}
            </div>
          </div>

          {(value.posteIds.length > 0 || value.userIds.length > 0) && (
            <div className="flex flex-wrap gap-1.5">
              {value.posteIds.map((id) => (
                <Badge key={id} variant="secondary" className="gap-1">{posteParId.get(id)?.libelle ?? "Poste"}
                  <button type="button" aria-label="Retirer" onClick={() => onChange({ ...value, posteIds: value.posteIds.filter((x) => x !== id) })}><X className="h-3 w-3" /></button>
                </Badge>
              ))}
              {value.userIds.map((id) => parId.get(id) && (
                <Badge key={id} variant="outline" className="gap-1">{nomContact(parId.get(id))}
                  <button type="button" aria-label="Retirer" onClick={() => onChange({ ...value, userIds: value.userIds.filter((x) => x !== id) })}><X className="h-3 w-3" /></button>
                </Badge>
              ))}
            </div>
          )}
        </>
      )}
      <p className="text-sm font-medium">{total === 0 ? "Aucun destinataire choisi" : `${total} destinataire${total > 1 ? "s" : ""}`}</p>
    </div>
  );
}
