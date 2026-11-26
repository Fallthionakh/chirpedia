import type { FeatureAccess } from "@/lib/features-catalog";

export type TemplateKind = "poste" | "fonction";
export type TemplateMap = Record<string, FeatureAccess>;

const ACCESS = new Set<FeatureAccess>(["none", "read", "write"]);

/** Nettoie un objet JSON venu de la base en carte de permissions valide. */
export function parseTemplate(raw: unknown): TemplateMap {
  const out: TemplateMap = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "string" && ACCESS.has(v as FeatureAccess)) out[k] = v as FeatureAccess;
  }
  return out;
}

/** Superpose un ou plusieurs modèles sur les permissions de base : l'accès le plus élevé l'emporte. */
export function applyTemplates(base: TemplateMap, ...templates: (TemplateMap | null | undefined)[]): TemplateMap {
  const rank: Record<FeatureAccess, number> = { none: 0, read: 1, write: 2 };
  const out = { ...base };
  for (const t of templates) {
    if (!t) continue;
    for (const [k, v] of Object.entries(t)) {
      const cur = out[k] ?? "none";
      if (rank[v] > rank[cur]) out[k] = v;
    }
  }
  return out;
}

/** Clé normalisée d'une fonction RH (casse et accents ignorés). */
export function fonctionKey(label: string): string {
  return label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " ");
}
