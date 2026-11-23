import { findSimilar, normalizeLabel } from "@/lib/similarity";

export type SelectOption = { id: string; libelle: string; disabled?: boolean };
export function suggestSelectOptions(options: SelectOption[], query: string) {
  const terms = normalizeLabel(query).split(" ").filter(Boolean);
  if (!terms.length) return options;
  const matches = options.filter(o => terms.every(t => normalizeLabel(o.libelle).includes(t)));
  const similar = findSimilar(options.filter(o => !o.disabled), o => o.libelle, query);
  return similar && !matches.some(o => o.id === similar.item.id) ? [...matches, similar.item] : matches;
}

export function exactSelectOption(options: SelectOption[], query: string) {
  const normalized = normalizeLabel(query);
  return normalized ? options.find(o => !o.disabled && normalizeLabel(o.libelle) === normalized) : undefined;
}