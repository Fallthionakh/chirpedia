// Comparaison de libellés pour éviter les doublons d'écriture dans les listes de référence.
export function normalizeLabel(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prevRow = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const row = new Array<number>(n + 1);
    row[0] = i;
    for (let j = 1; j <= n; j++) {
      row[j] = a[i - 1] === b[j - 1] ? prevRow[j - 1] : 1 + Math.min(prevRow[j - 1], prevRow[j], row[j - 1]);
    }
    prevRow = row;
  }
  return prevRow[n];
}

// Tolérance : 1 différence jusqu'à 8 caractères, 2 au-delà.
export function similarityTolerance(length: number): number {
  return length <= 4 ? 0 : length <= 8 ? 1 : 2;
}

export type SimilarMatch<T> = { item: T; identical: boolean };

export function findSimilar<T>(items: T[], label: (item: T) => string, candidate: string): SimilarMatch<T> | null {
  const needle = normalizeLabel(candidate);
  if (!needle) return null;
  const tolerance = similarityTolerance(needle.length);
  let best: SimilarMatch<T> | null = null;
  for (const item of items) {
    const current = normalizeLabel(label(item));
    if (!current) continue;
    if (current === needle) return { item, identical: true };
    if (Math.abs(current.length - needle.length) > tolerance) continue;
    if (editDistance(current, needle) <= tolerance) best = best ?? { item, identical: false };
  }
  return best;
}
