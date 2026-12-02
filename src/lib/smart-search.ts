// Recherche intelligente centralisée : normalisation, matching, scoring, surlignage.
// Deux modes :
//   - "text" : accents/ponctuation insensibles, tokens AND, tolérance de frappe légère (≥4 car.).
//   - "identifier" : suite exacte continue, préserve les zéros, "/", "bis", etc.
// Le mode "auto" bascule automatiquement selon la présence de chiffres/"/" dans la saisie.

export type SearchMode = "text" | "identifier" | "auto";

export type FieldSpec<T> = {
  // Extracteur de valeur du champ pour un enregistrement.
  get: (row: T) => unknown;
  // Force le mode pour ce champ ; par défaut, "text".
  mode?: "text" | "identifier";
  // Poids optionnel (par défaut 1) ; sert pour prioriser un champ (ex : nom > adresse).
  weight?: number;
};

export function normalizeText(s: unknown): string {
  if (s === null || s === undefined) return "";
  return String(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9'\-\s/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeIdentifier(s: unknown): string {
  if (s === null || s === undefined) return "";
  // On garde tout sauf espaces multiples ; on minusculise pour bis/BIS.
  return String(s).toLowerCase().replace(/\s+/g, "").trim();
}

export function tokenize(q: string): string[] {
  return normalizeText(q).split(" ").filter(Boolean);
}

// Distance de Levenshtein bornée (retourne >bound si dépasse). Utilisée pour fuzzy léger.
function editDistanceBounded(a: string, b: string, bound: number): number {
  if (Math.abs(a.length - b.length) > bound) return bound + 1;
  const m = a.length; const n = b.length;
  const dp = new Array(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    let rowMin = dp[0];
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j - 1], dp[j]);
      prev = tmp;
      if (dp[j] < rowMin) rowMin = dp[j];
    }
    if (rowMin > bound) return bound + 1;
  }
  return dp[n];
}

// Détecte automatiquement si la requête ressemble à un identifiant.
function looksLikeIdentifier(raw: string): boolean {
  return /[0-9/]/.test(raw);
}

// Décompose la requête en partie "identifiant" (chiffres/slash) et partie "texte".
export function splitQuery(raw: string): { idPart: string; textPart: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { idPart: "", textPart: "" };
  // Extrait les blocs contigus contenant chiffres ou /
  const idBlocks: string[] = [];
  const textBlocks: string[] = [];
  for (const tok of trimmed.split(/\s+/)) {
    if (looksLikeIdentifier(tok)) idBlocks.push(tok);
    else textBlocks.push(tok);
  }
  return { idPart: idBlocks.join(" "), textPart: textBlocks.join(" ") };
}

// Score un unique token vs un champ texte (0 si aucun match).
function scoreTextFieldOneToken(norm: string, words: string[], t: string, fuzzy: Map<string, boolean>): number {
  if (!t) return 0;
  if (!norm) return 0;
  if (words.includes(t)) return 1000;
  if (words.some((w) => w.startsWith(t))) return 500;
  if (norm.includes(t)) return 250;
  if (t.length >= 4) {
    const bound = t.length >= 6 ? 2 : 1;
    const ok = words.find((w) => {
      if (Math.abs(w.length - t.length) > bound) return false;
      const key = `${t}\u0000${w}`;
      const cached = fuzzy.get(key);
      if (cached !== undefined) return cached;
      const match = editDistanceBounded(w, t, bound) <= bound;
      if (fuzzy.size < 20_000) fuzzy.set(key, match);
      return match;
    });
    if (ok) return 25;
  }
  return 0;
}

// Score un champ identifiant vs saisie brute (suite exacte continue).
function scoreIdentifierField(v: string, n: string): number {
  if (!v || !n) return 0;
  if (!n) return 0;
  if (v === n) return 2000;
  if (v.startsWith(n)) return 1200;
  if (v.includes(n)) return 600;
  return 0;
}

// Bonus lorsque les critères apparaissent dans l'ordre où ils ont été saisis
// (champs lus dans leur ordre de déclaration), et davantage s'ils se suivent.
export function orderBonus(texts: string[], tokens: string[]): number {
  if (tokens.length < 2) return 0;
  const words = texts.filter(Boolean).join(" ").split(" ").filter(Boolean);
  let pos = -1; let contiguous = true;
  for (const t of tokens) {
    let found = -1;
    for (let i = pos + 1; i < words.length; i++) if (words[i]!.startsWith(t)) { found = i; break; }
    if (found < 0) return 0;
    if (pos >= 0 && found !== pos + 1) contiguous = false;
    pos = found;
  }
  return tokens.length * (contiguous ? 600 : 300);
}

export type ScoredRow<T> = { row: T; score: number };

export function searchAndScore<T>(
  rows: T[],
  query: string,
  fields: FieldSpec<T>[],
  opts?: { mode?: SearchMode; minTextChars?: number },
): ScoredRow<T>[] {
  const raw = query.trim();
  if (!raw) return rows.map((row) => ({ row, score: 0 }));

  const mode: SearchMode = opts?.mode ?? "auto";

  let idPart = "";
  let textPart = "";
  if (mode === "auto") ({ idPart, textPart } = splitQuery(raw));
  else if (mode === "identifier") idPart = raw;
  else textPart = raw;

  const tokens = textPart ? tokenize(textPart) : [];
  const effectiveTokens = tokens;

  const idTerms = idPart.split(/[\s;]+/).filter(Boolean).map(normalizeIdentifier);
  const fuzzy = new Map<string, boolean>();

  const scored: ScoredRow<T>[] = [];
  for (const row of rows) {
    let score = 0;
    let idMatched = idPart.length === 0;
    // Extract once per field/row, not once for every search term. This keeps
    // large multicriteria searches responsive without changing their scoring.
    const prepared = fields.map((f) => {
      const value = f.get(row);
      const text = effectiveTokens.length > 0 && (f.mode ?? "text") === "text" ? normalizeText(value) : "";
      return { weight: f.weight ?? 1, mode: f.mode ?? "text", id: idPart ? normalizeIdentifier(value) : "", text, words: text ? text.split(" ") : [] };
    });

    // Identifiant : au moins un champ doit contenir la suite exacte saisie.
    if (idPart) {
      idMatched = idTerms.every((term) => prepared.some((f) => scoreIdentifierField(f.id, term) > 0));
      if (!idMatched) continue;
      for (const f of prepared) {
        const s = idTerms.reduce((sum, term) => sum + scoreIdentifierField(f.id, term), 0);
        if (s > 0) {
          const w = f.weight ?? 1;
          const fieldMode = f.mode ?? "text";
          score += s * w * (fieldMode === "identifier" ? 1.5 : 0.6);
        }
      }
    }

    // Texte : chaque token doit matcher au moins un champ texte (AND cross-fields).
    let textMatched = effectiveTokens.length === 0;
    if (effectiveTokens.length > 0) {
      let allFound = true;
      let sum = 0;
      for (const [ti, t] of effectiveTokens.entries()) {
        let best = 0;
        for (const f of prepared) {
          if (f.mode !== "text") continue;
          const s = scoreTextFieldOneToken(f.text, f.words, t, fuzzy);
          const weighted = s * (f.weight ?? 1);
          if (weighted > best) best = weighted;
        }
        if (best === 0) { allFound = false; break; }
        // Le premier critère saisi compte davantage que les suivants.
        sum += best * (1 + 0.15 * (effectiveTokens.length - 1 - ti));
      }
      if (allFound) {
        textMatched = true;
        score += sum + orderBonus(prepared.filter((f) => f.mode === "text").map((f) => f.text), effectiveTokens);
      }
    }

    if (idMatched && textMatched && score > 0) scored.push({ row, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored;
}

// Index de la ligne la plus pertinente (score strictement supérieur à tous les
// autres et > 0). Retourne -1 si la recherche est vide, sans résultat, ou en
// cas d'égalité : on ne met en évidence que lorsqu'un gagnant net existe.
export function bestScoreIndex<T>(scored: ScoredRow<T>[]): number {
  if (scored.length === 0) return -1;
  const top = scored[0].score;
  if (top <= 0) return -1;
  if (scored.length > 1 && scored[1].score === top) return -1;
  return 0;
}

// Classes communes pour mettre en évidence la ligne la plus pertinente d'une
// recherche : fond primaire doux, liseré à gauche et texte en gras.
export const BEST_MATCH_ROW_CLASS = "bg-primary/15 font-semibold shadow-[inset_3px_0_0_0_var(--primary)]";

// Retourne les segments à surligner : liste de sous-chaînes à mettre en évidence.
export function highlightPatterns(query: string, mode: SearchMode = "auto"): string[] {
  const raw = query.trim();
  if (!raw) return [];
  const patterns: string[] = [];
  let idPart = "";
  let textPart = "";
  if (mode === "auto") ({ idPart, textPart } = splitQuery(raw));
  else if (mode === "identifier") idPart = raw;
  else textPart = raw;
  if (idPart) patterns.push(...idPart.split(/\s+/).filter(Boolean));
  if (textPart) patterns.push(...tokenize(textPart));
  return Array.from(new Set(patterns.filter((p) => p.length >= 1)));
}
