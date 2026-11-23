import { SearchableSelect } from "@/components/SearchableSelect";
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUp, ArrowDown, BookOpenCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { applyCroTexts, canonicalCro, croReferenceOptions, filterCroReferences, normalizeCro } from '@/lib/cro-reference';

type Props = { diagnostic: string; exploration: string; gestes: string; onApply: (patch: { exploration: string; gestes: string }) => void };
export function CroReferenceSuggestions({ diagnostic, exploration, gestes, onApply }: Props) {
  const query = useQuery(croReferenceOptions);
  const { rows = [], aliases = [] } = query.data ?? {};
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [indications, setIndications] = useState<string[]>([]);
  const [selected, setSelected] = useState<{ key: string; field: 'exploration' | 'gestes'; text: string }[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [mode, setMode] = useState<'append' | 'replace'>('append');
  const valid = rows.filter(r => r.status === 'valide');
  const diagnosticRows = valid.filter(r => canonicalCro(r.diagnostic, 'diagnostic', aliases) === canonicalCro(diagnostic, 'diagnostic', aliases));
  const categories = [...new Set(diagnosticRows.map(r => r.category))].sort();
  const available = [...new Set(diagnosticRows.filter(r => !category || canonicalCro(r.category, 'category', aliases) === canonicalCro(category, 'category', aliases)).map(r => r.indication))].sort();
  const proposals = filterCroReferences(rows, aliases, { category, diagnostic, indications });
  const move = (index: number, delta: number) => setSelected(previous => {
    const next = [...previous]; const destination = index + delta;
    if (destination < 0 || destination >= next.length) return previous;
    [next[index], next[destination]] = [next[destination], next[index]]; return next;
  });
  return <section className="md:col-span-2 space-y-3 border-y border-border py-4">
    <h2 className="flex items-center gap-2 text-sm font-bold uppercase text-primary"><BookOpenCheck className="h-4 w-4" />Références CRO validées</h2>
    {query.isError ? <p role="alert" className="text-sm text-destructive">Référentiel indisponible. La saisie libre reste disponible.</p> : query.isPending ? <p className="text-sm text-muted-foreground">Chargement des références…</p> : <>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Catégorie<SearchableSelect aria-label="Catégorie des propositions" className="mt-1 w-full rounded-md border bg-background p-2" value={category} onChange={e => { setCategory(e.target.value); setIndications([]); setSelected([]); }}><option value="">Toutes les catégories correspondantes</option>{categories.map(c => <option key={c}>{c}</option>)}</SearchableSelect></label>
        <label className="text-sm">Rechercher une indication<input className="mt-1 w-full rounded-md border bg-background p-2" value={search} onChange={e => setSearch(e.target.value)} /></label>
      </div>
      {!diagnostic.trim() ? <p className="text-sm text-muted-foreground">Diagnostic préopératoire non renseigné.</p> : !diagnosticRows.length ? <p className="text-sm text-muted-foreground">Aucune référence validée pour ce diagnostic.</p> : <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">{available.filter(i => normalizeCro(search).split(' ').every(word => normalizeCro(i).includes(word))).map(i => <label key={i} className="flex items-center gap-2 rounded-md border bg-secondary/40 px-3 py-2 text-sm"><input type="checkbox" checked={indications.includes(i)} onChange={e => { setIndications(previous => e.target.checked ? [...previous, i] : previous.filter(x => x !== i)); setSelected([]); }} />{i}</label>)}</div>}
      <div className="grid gap-4 sm:grid-cols-2">{(['exploration', 'gestes'] as const).map(field => <div key={field}>
        <h3 className="mb-2 text-sm font-semibold">{field === 'exploration' ? 'Explorations proposées' : 'Gestes proposés'}</h3>
        <div className="max-h-72 space-y-2 overflow-y-auto">{proposals.filter(r => r[field].trim()).map(r => {
          const key = `${r.id}-${field}`;
          return <label key={key} className="block rounded-md border bg-muted/30 p-3 text-sm"><span className="flex items-center gap-2"><input type="checkbox" checked={selected.some(s => s.key === key)} onChange={e => setSelected(previous => e.target.checked ? [...previous, { key, field, text: r[field] }] : previous.filter(s => s.key !== key))} /><span className="font-semibold">{r.indication} · v{r.version}</span></span><span className="mt-2 block whitespace-pre-wrap break-words">{r[field]}</span></label>;
        })}{indications.length > 0 && !proposals.length && <p className="text-sm text-muted-foreground">Aucune proposition correspondant aux filtres.</p>}</div>
      </div>)}</div>
      {selected.length > 0 && <div className="space-y-2 border-t pt-3"><h3 className="text-sm font-semibold">Ordre des textes sélectionnés</h3>{selected.map((s, index) => <div key={s.key} className="flex items-center gap-2 text-sm"><span className="min-w-0 flex-1 truncate">{index + 1}. {s.field === 'gestes' ? 'Geste' : 'Exploration'} : {s.text}</span><Button variant="ghost" size="icon" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Monter le texte ${index + 1}`} title="Monter"><ArrowUp /></Button><Button variant="ghost" size="icon" disabled={index === selected.length - 1} onClick={() => move(index, 1)} aria-label={`Descendre le texte ${index + 1}`} title="Descendre"><ArrowDown /></Button></div>)}<Button type="button" variant="secondary" onClick={() => setConfirm(true)}>Vérifier et appliquer les textes sélectionnés</Button></div>}
    </>}
    <Dialog open={confirm} onOpenChange={setConfirm}><DialogContent className="max-h-[85dvh] overflow-y-auto"><DialogHeader><DialogTitle>Confirmer les constatations et gestes</DialogTitle><DialogDescription>Ces exemples ne constituent pas des faits observés chez ce patient. Ne confirmez que les textes réellement applicables ; adaptez-les ensuite dans le compte rendu.</DialogDescription></DialogHeader>{selected.map(s => <div key={s.key} className="whitespace-pre-wrap break-words border-b py-2 text-sm"><strong>{s.field === 'gestes' ? 'Geste' : 'Exploration'}</strong><p>{s.text}</p></div>)}<label className="text-sm">Insertion<SearchableSelect aria-label="Mode d’insertion" className="ml-2 rounded-md border bg-background p-2" value={mode} onChange={e => setMode(e.target.value === 'replace' ? 'replace' : 'append')}><option value="append">Ajouter après le texte existant</option><option value="replace">Remplacer les champs sélectionnés</option></SearchableSelect></label><DialogFooter><Button variant="outline" onClick={() => setConfirm(false)}>Annuler</Button><Button onClick={() => { onApply({ exploration: applyCroTexts(exploration, selected.filter(s => s.field === 'exploration').map(s => s.text), mode), gestes: applyCroTexts(gestes, selected.filter(s => s.field === 'gestes').map(s => s.text), mode) }); setConfirm(false); setSelected([]); }}>Je confirme et j’applique</Button></DialogFooter></DialogContent></Dialog>
  </section>;
}