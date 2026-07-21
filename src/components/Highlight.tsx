import { Fragment } from "react";
import { highlightPatterns, type SearchMode, normalizeText } from "@/lib/smart-search";

// Surligne dans `text` toutes les occurrences de chaque motif (insensible aux
// accents/casse pour les motifs texte ; sensibles au chiffre/slash pour les
// motifs identifiant).
export function Highlight({
  text,
  query,
  mode = "auto",
  className = "bg-primary/20 text-foreground rounded px-0.5",
}: {
  text: string | null | undefined;
  query: string;
  mode?: SearchMode;
  className?: string;
}) {
  const value = text ?? "";
  const patterns = highlightPatterns(query, mode);
  if (!value || patterns.length === 0) return <>{value}</>;

  // On travaille sur la version normalisée pour repérer, mais on rend le texte original.
  const norm = normalizeText(value);
  // Table de correspondance index normalisé -> index original.
  // Simplification : on utilise indexOf sur `value.toLowerCase()` sans NFD pour ne pas casser les positions.
  const lower = value.toLowerCase();

  type Range = { start: number; end: number };
  const ranges: Range[] = [];

  for (const p of patterns) {
    const needleLower = p.toLowerCase();
    const needleNorm = normalizeText(p);
    // Tentative 1 : match direct sur lowercase.
    let from = 0;
    while (true) {
      const idx = lower.indexOf(needleLower, from);
      if (idx === -1) break;
      ranges.push({ start: idx, end: idx + needleLower.length });
      from = idx + needleLower.length;
    }
    // Tentative 2 : si aucun résultat via lowercase, on match via NFD sur norm.
    if (!ranges.some((r) => lower.slice(r.start, r.end).includes(needleLower)) && needleNorm) {
      let f = 0;
      while (true) {
        const idx = norm.indexOf(needleNorm, f);
        if (idx === -1) break;
        // Comme norm supprime seulement les diacritiques, la longueur ≈ celle des mots ; on reporte 1:1.
        const start = Math.min(idx, value.length);
        const end = Math.min(idx + needleNorm.length, value.length);
        ranges.push({ start, end });
        f = idx + needleNorm.length;
      }
    }
  }

  if (ranges.length === 0) return <>{value}</>;
  ranges.sort((a, b) => a.start - b.start);
  const merged: Range[] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end) last.end = Math.max(last.end, r.end);
    else merged.push({ ...r });
  }

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  merged.forEach((r, i) => {
    if (cursor < r.start) parts.push(<Fragment key={`t-${i}`}>{value.slice(cursor, r.start)}</Fragment>);
    parts.push(<mark key={`h-${i}`} className={className}>{value.slice(r.start, r.end)}</mark>);
    cursor = r.end;
  });
  if (cursor < value.length) parts.push(<Fragment key="t-end">{value.slice(cursor)}</Fragment>);
  return <>{parts}</>;
}
