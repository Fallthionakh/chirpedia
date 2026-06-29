// Normalise une chaîne pour la recherche : minuscules, accents retirés, espaces compactés.
export function normalize(s: unknown): string {
  if (s === null || s === undefined) return "";
  return String(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

// Découpe une requête en tokens normalisés (ordre indifférent).
export function tokenize(q: string): string[] {
  return normalize(q).split(" ").filter(Boolean);
}

// Vrai si tous les tokens sont présents dans au moins un des champs fournis.
export function matchesAllTokens(fields: Array<unknown>, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const hay = fields.map(normalize).filter(Boolean).join(" \u0001 ");
  return tokens.every((t) => hay.includes(t));
}
