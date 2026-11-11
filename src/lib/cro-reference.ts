import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetch-all-rows';
import { queryOptions } from '@tanstack/react-query';
import type { Database } from '@/integrations/supabase/types';

export type CroReference = Database['public']['Tables']['cro_references']['Row'];
export type CroAlias = Database['public']['Tables']['cro_reference_aliases']['Row'];
export const normalizeCro = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function canonicalCro(value: string, kind: CroAlias['kind'], aliases: readonly Pick<CroAlias, 'kind' | 'alias' | 'canonical'>[]) {
  let current = value;
  const visited = new Set<string>();
  while (!visited.has(normalizeCro(current))) {
    visited.add(normalizeCro(current));
    const next = aliases.find(a => a.kind === kind && normalizeCro(a.alias) === normalizeCro(current));
    if (!next) break;
    current = next.canonical;
  }
  return normalizeCro(current);
}
export function filterCroReferences(rows: readonly CroReference[], aliases: readonly CroAlias[], filters: { category: string; diagnostic: string; indications: string[] }) {
  if (!filters.diagnostic.trim() || !filters.indications.length) return [];
  return rows.filter(r => r.status === 'valide'
    && (!filters.category || canonicalCro(r.category, 'category', aliases) === canonicalCro(filters.category, 'category', aliases))
    && canonicalCro(r.diagnostic, 'diagnostic', aliases) === canonicalCro(filters.diagnostic, 'diagnostic', aliases)
    && filters.indications.some(i => canonicalCro(r.indication, 'indication', aliases) === canonicalCro(i, 'indication', aliases)));
}
export function applyCroTexts(current: string, selected: readonly string[], mode: 'append' | 'replace') {
  const text = selected.filter(s => s.trim()).join('\n\n');
  if (!text) return current;
  return mode === 'replace' || !current.trim() ? text : `${current}\n\n${text}`;
}
export function canValidateCro(roles: readonly string[]) { return roles.some(r => r === 'administrateur' || r === 'chirurgien'); }
export function canEditCro(roles: readonly string[]) { return canValidateCro(roles) || roles.includes('medecin_anesthesiste'); }
export const croReferenceOptions = queryOptions({
  queryKey: ['cro-reference-library'],
  queryFn: async () => {
    const [rows, aliases] = await Promise.all([
      fetchAllRows<CroReference>((from, to) => supabase.from('cro_references').select('*').order('updated_at', { ascending: false }).order('id').range(from, to)),
      fetchAllRows<CroAlias>((from, to) => supabase.from('cro_reference_aliases').select('*').order('id').range(from, to)),
    ]);
    if (rows.error || aliases.error) throw rows.error || aliases.error;
    return { rows: rows.data ?? [], aliases: aliases.data ?? [] };
  },
});