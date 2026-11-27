import { SearchableSelect } from "@/components/SearchableSelect";
import { createFileRoute } from '@tanstack/react-router';
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pencil, Plus, History, BookOpenCheck, Check, X, FileUp, Loader2 } from 'lucide-react';
import { useServerFn } from '@tanstack/react-start';
import { extraireModeleCro } from '@/lib/cro-model-import.functions';
import { docxToText } from '@/lib/docx-text';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { croReferenceOptions, canEditCro, canValidateCro, normalizeCro, type CroReference } from '@/lib/cro-reference';
import { useAuth, useRoles } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { ListPagination } from '@/components/ListPagination';
import { useListPagination } from '@/hooks/use-list-pagination';

export const Route = createFileRoute('/_authenticated/referentiel-cro')({
  head: () => ({ meta: [{ title: 'Référentiel CRO — CHIRPEDIA' }, { name: 'description', content: 'Révision, validation et historique des modèles de comptes rendus opératoires.' }, { property: 'og:title', content: 'Référentiel CRO — CHIRPEDIA' }, { property: 'og:description', content: 'Bibliothèque protégée des explorations et gestes opératoires validés.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(croReferenceOptions),
  component: ReferencePage,
});
const fields = [['category', 'Catégorie'], ['diagnostic', 'Diagnostic'], ['indication', 'Indication'], ['exploration', 'Exploration'], ['gestes', 'Geste opératoire'], ['abord', 'Abord']] as const;
type Draft = Pick<CroReference, 'category' | 'diagnostic' | 'indication' | 'exploration' | 'gestes' | 'abord'>;
const blank: Draft = { category: '', diagnostic: '', indication: '', exploration: '', gestes: '', abord: '' };
const input = 'min-w-0 w-full max-w-full rounded-md border bg-background px-3 py-2 text-sm';
function ReferencePage() {
  const { data } = useSuspenseQuery(croReferenceOptions);
  const client = useQueryClient();
  const { user } = useAuth(); const { roles, loading } = useRoles(user?.id); const manage = canEditCro(roles); const canValidate = canValidateCro(roles);
  const [q, setQ] = useState(''); const [category, setCategory] = useState(''); const [diagnostic, setDiagnostic] = useState(''); const [indication, setIndication] = useState(''); const [status, setStatus] = useState('');
  const [edit, setEdit] = useState<CroReference | 'new' | null>(null); const [draft, setDraft] = useState<Draft>(blank);
  const [busy, setBusy] = useState(false); const [validate, setValidate] = useState<CroReference | null>(null);
  const [history, setHistory] = useState<{ origin: string; versions: { version: number; changed_at: string; actor_id: string | null; snapshot: unknown }[] } | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const readModel = useServerFn(extraireModeleCro); const [reading, setReading] = useState(false);
  const importDocument = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast.error('Document trop volumineux (10 Mo maximum).');
    const name = file.name.toLowerCase();
    setReading(true);
    try {
      let payload: { filename: string; mime: string; text?: string; base64?: string };
      if (name.endsWith('.docx')) payload = { filename: file.name, mime: file.type, text: await docxToText(file) };
      else if (name.endsWith('.doc')) throw new Error('Ancien format Word (.doc) : enregistrez-le en .docx ou en PDF.');
      else if (file.type === 'application/pdf' || file.type.startsWith('image/')) {
        const buf = new Uint8Array(await file.arrayBuffer()); let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
        payload = { filename: file.name, mime: file.type, base64: btoa(bin) };
      } else throw new Error('Formats acceptés : Word (.docx), PDF ou photo.');
      const m = await readModel({ data: payload });
      setDraft(d => Object.fromEntries(fields.map(([k]) => [k, m[k] || d[k]])) as Draft);
      toast.success('Document lu : vérifiez et complétez le modèle avant d\'enregistrer.');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Lecture impossible'); } finally { setReading(false); }
  };
  const [aliasKind, setAliasKind] = useState('diagnostic'); const [alias, setAlias] = useState(''); const [canonical, setCanonical] = useState('');
  const [aliasHistory, setAliasHistory] = useState<{ changed_at: string; snapshot: unknown }[] | null>(null);
  const filtered = data.rows.filter(r => (!status || r.status === status) && (!category || r.category === category) && (!diagnostic || r.diagnostic === diagnostic) && (!indication || r.indication === indication) && normalizeCro(q).split(' ').every(word => normalizeCro([r.category, r.diagnostic, r.indication, r.exploration, r.gestes, r.abord].join(' ')).includes(word)));
  const pg = useListPagination(filtered, [q, category, diagnostic, indication, status].join('|'));
  const refresh = () => client.invalidateQueries({ queryKey: croReferenceOptions.queryKey });
  const startEdit = (r: CroReference | 'new') => { setEdit(r); setDraft(r === 'new' ? { ...blank } : Object.fromEntries(fields.map(([key]) => [key, r[key]])) as Draft); };
  const save = async () => {
    if (!edit || !manage) return;
    if (!draft.category.trim() || !draft.diagnostic.trim() || !draft.indication.trim()) return toast.error('Catégorie, diagnostic et indication sont obligatoires.');
    setBusy(true);
    try {
      const result = edit === 'new' ? await supabase.from('cro_references').insert({ ...draft, source_key: `manual-${crypto.randomUUID()}` }).select('id') : await supabase.from('cro_references').update(draft).eq('id', edit.id).eq('version', edit.version).select('id');
      if (result.error) throw result.error;
      if (!result.data?.length) throw new Error('La référence a été modifiée ailleurs. Rechargez-la avant de continuer.');
      setEdit(null); await refresh(); toast.success('Référence enregistrée — validation médicale requise');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Enregistrement impossible'); } finally { setBusy(false); }
  };
  const setReferenceStatus = async (r: CroReference, value: string) => {
    if (!canValidate) return;
    setBusy(true);
    try {
      const { data: changed, error } = await supabase.from('cro_references').update({ status: value }).eq('id', r.id).eq('version', r.version).select('id');
      if (error) throw error; if (!changed?.length) throw new Error('Référence modifiée ailleurs ou accès refusé.');
      setValidate(null); await refresh(); toast.success(value === 'valide' ? 'Référence validée' : 'Référence retirée des propositions');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Opération impossible'); } finally { setBusy(false); }
  };
  const openHistory = async (r: CroReference) => {
    setHistoryLoading(true);
    try {
      const [source, versions] = await Promise.all([supabase.from('cro_reference_sources').select('origin').eq('reference_id', r.id).maybeSingle(), supabase.from('cro_reference_versions').select('version,changed_at,actor_id,snapshot').eq('reference_id', r.id).order('version', { ascending: false })]);
      if (source.error || versions.error) throw source.error || versions.error;
      setHistory({ origin: source.data?.origin ?? 'Modèle ajouté manuellement', versions: versions.data ?? [] });
    } catch { toast.error('Historique indisponible'); } finally { setHistoryLoading(false); }
  };
  const saveAlias = async () => {
    if (!alias.trim() || !canonical.trim() || normalizeCro(alias) === normalizeCro(canonical)) return toast.error('Saisissez deux libellés distincts.');
    // Reject cycles before persisting; the database enforces the same invariant.
    setBusy(true);
    const { error } = await supabase.from('cro_reference_aliases').upsert({ kind: aliasKind, alias: alias.trim(), canonical: canonical.trim() }, { onConflict: 'kind,alias' });
    setBusy(false); if (error) return toast.error(error.message); setAlias(''); setCanonical(''); await refresh(); toast.success('Synonyme enregistré');
  };
  if (loading) return <p>Chargement des accès…</p>;
  return <div className="min-w-0 w-full max-w-full space-y-5 [&_label]:min-w-0">
    <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="flex items-center gap-2 text-2xl font-semibold uppercase"><BookOpenCheck />Référentiel CRO</h1>{manage && <Button onClick={() => startEdit('new')}><Plus />Ajouter un modèle</Button>}</div>
    <div role="note" className="rounded-md border border-primary/20 bg-primary/5 px-4 py-3 text-sm font-semibold">{data.rows.filter(r => r.status === 'a_verifier').length} références à vérifier · {data.rows.filter(r => r.status === 'valide').length} validées médicalement</div>
    <input aria-label="Rechercher dans le référentiel CRO" placeholder="Catégorie, diagnostic, indication, exploration, geste…" className={input} value={q} onChange={e => setQ(e.target.value)} />
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[['Catégorie', category, setCategory, 'category'], ['Diagnostic', diagnostic, setDiagnostic, 'diagnostic'], ['Indication', indication, setIndication, 'indication']] .map(([label, value, setter, key]) => <label key={String(key)} className="text-sm">{String(label)}<SearchableSelect className={input} value={String(value)} onChange={e => (setter as (s: string) => void)(e.target.value)}><option value="">Tous</option>{[...new Set(data.rows.map(r => r[key as 'category' | 'diagnostic' | 'indication']))].sort().map(v => <option key={v}>{v}</option>)}</SearchableSelect></label>)}<label className="text-sm">Statut<SearchableSelect className={input} value={status} onChange={e => setStatus(e.target.value)}><option value="">Tous</option><option value="a_verifier">À vérifier</option><option value="valide">Validé</option><option value="retire">Retiré</option></SearchableSelect></label></div>
    <div className="overflow-x-auto rounded-md border"><table className="w-full text-left text-sm"><thead className="bg-secondary/40"><tr>{['Catégorie', 'Diagnostic', 'Indication', 'Statut / version', 'Actions'].map(t => <th key={t} className="p-3 font-semibold">{t}</th>)}</tr></thead><tbody>{pg.rows.map(r => <tr key={r.id} className="border-t hover:bg-muted/30"><td className="max-w-48 break-words p-3">{r.category || '—'}</td><td className="max-w-56 break-words p-3">{r.diagnostic || '—'}</td><td className="max-w-64 break-words p-3">{r.indication || '—'}</td><td className="p-3"><span className="rounded-md bg-secondary px-2 py-1 font-semibold">{r.status === 'valide' ? 'Validé' : r.status === 'retire' ? 'Retiré' : 'À vérifier'} · v{r.version}</span></td><td className="p-3"><div className="flex gap-1">{manage && <><Button variant="ghost" size="icon" title="Modifier" aria-label="Modifier la référence" onClick={() => startEdit(r)}><Pencil /></Button><Button variant="ghost" size="icon" title="Historique" aria-label="Historique de la référence" disabled={historyLoading} onClick={() => openHistory(r)}><History /></Button>{canValidate && (r.status !== 'valide' ? <Button variant="ghost" size="icon" title="Valider médicalement" aria-label="Valider médicalement" onClick={() => setValidate(r)}><Check /></Button> : <Button variant="ghost" size="icon" title="Retirer des propositions" aria-label="Retirer des propositions" disabled={busy} onClick={() => setReferenceStatus(r, 'retire')}><X /></Button>)}</>}</div></td></tr>)}</tbody></table>{!filtered.length && <p className="p-4 text-sm text-muted-foreground">Aucune référence correspondante.</p>}<ListPagination {...pg} /></div>
    {manage && <section className="space-y-3 border-t pt-4"><h2 className="text-lg font-bold uppercase">Synonymes</h2><div className="grid gap-3 sm:grid-cols-3"><label className="text-sm">Rubrique<SearchableSelect className={input} value={aliasKind} onChange={e => setAliasKind(e.target.value)}><option value="diagnostic">Diagnostic</option><option value="indication">Indication</option><option value="category">Catégorie</option></SearchableSelect></label><label className="text-sm">Variante<input className={input} value={alias} onChange={e => setAlias(e.target.value)} /></label><label className="text-sm">Intitulé commun<input className={input} value={canonical} onChange={e => setCanonical(e.target.value)} /></label></div><Button variant="secondary" disabled={busy} onClick={saveAlias}><Check />Enregistrer le synonyme</Button><div className="max-h-56 overflow-y-auto">{data.aliases.map(a => <div key={a.id} className="flex flex-wrap items-center gap-2 border-b py-2 text-sm"><span className="flex-1">{a.kind} : {a.alias} → {a.canonical}</span><Button variant="ghost" size="icon" aria-label="Modifier le synonyme" title="Modifier" onClick={() => { setAliasKind(a.kind); setAlias(a.alias); setCanonical(a.canonical); }}><Pencil /></Button><Button variant="ghost" size="icon" aria-label="Historique du synonyme" title="Historique" onClick={async () => { const result = await supabase.from('cro_alias_versions').select('changed_at,snapshot').eq('alias_id', a.id).order('changed_at', { ascending: false }); if (result.error) toast.error('Historique indisponible'); else setAliasHistory(result.data); }}><History /></Button></div>)}</div></section>}
    <Dialog open={edit !== null} onOpenChange={o => !o && !busy && setEdit(null)}><DialogContent className="max-h-[85dvh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>{edit === 'new' ? 'Ajouter un modèle' : 'Corriger la référence'}</DialogTitle><DialogDescription>Toute modification du contenu retire la validation médicale. Les versions précédentes restent conservées.</DialogDescription></DialogHeader><label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed bg-muted/40 px-3 py-3 text-sm font-medium">{reading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}{reading ? 'Lecture du document…' : 'Importer un document (Word, PDF ou photo) pour remplir le modèle'}<input type="file" className="hidden" disabled={reading || busy} accept=".docx,application/pdf,image/*" onChange={e => { void importDocument(e.target.files?.[0]); e.target.value = ''; }} /></label>{fields.map(([key, label]) => <label key={key} className="text-sm font-medium">{label}{['exploration', 'gestes', 'abord'].includes(key) ? <textarea aria-label={label} className={input} rows={4} value={draft[key]} onChange={e => setDraft(d => ({ ...d, [key]: e.target.value }))} /> : <input aria-label={label} className={input} value={draft[key]} onChange={e => setDraft(d => ({ ...d, [key]: e.target.value }))} />}</label>)}<DialogFooter><Button variant="outline" disabled={busy} onClick={() => setEdit(null)}>Annuler</Button><Button disabled={busy || reading} onClick={save}>Enregistrer à vérifier</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={!!validate} onOpenChange={o => !o && !busy && setValidate(null)}><DialogContent className="max-h-[85dvh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>Validation médicale du modèle</DialogTitle><DialogDescription>Vérifiez les intitulés, l’anonymisation, les doses, la latéralité et l’absence de mélange de temps. Cette validation autorise la proposition du modèle, jamais son insertion automatique.</DialogDescription></DialogHeader>{validate && fields.map(([key, label]) => <div key={key} className="border-b py-2 text-sm"><strong>{label}</strong><p className="whitespace-pre-wrap break-words">{validate[key] || '—'}</p></div>)}<DialogFooter><Button variant="outline" disabled={busy} onClick={() => setValidate(null)}>Annuler</Button><Button disabled={busy} onClick={() => validate && setReferenceStatus(validate, 'valide')}>Je valide médicalement ce modèle</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={!!history} onOpenChange={o => !o && setHistory(null)}><DialogContent className="max-h-[85dvh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>Origine et versions</DialogTitle><DialogDescription className="break-words">{history?.origin}</DialogDescription></DialogHeader>{history?.versions.map(v => <details key={v.version} className="border-b py-2"><summary className="cursor-pointer text-sm font-semibold">Version {v.version} · {new Date(v.changed_at).toLocaleString('fr-FR')} · {v.actor_id ?? 'Import initial'}</summary><pre className="mt-2 whitespace-pre-wrap break-words text-xs">{JSON.stringify(v.snapshot, null, 2)}</pre></details>)}</DialogContent></Dialog>
    <Dialog open={aliasHistory !== null} onOpenChange={o => !o && setAliasHistory(null)}><DialogContent className="max-h-[85dvh] overflow-y-auto"><DialogHeader><DialogTitle>Historique du synonyme</DialogTitle><DialogDescription>Les précédents rattachements restent conservés.</DialogDescription></DialogHeader>{aliasHistory?.map((v, i) => <div key={i} className="border-b py-2 text-sm">{new Date(v.changed_at).toLocaleString('fr-FR')}<pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(v.snapshot, null, 2)}</pre></div>)}</DialogContent></Dialog>
  </div>;
}