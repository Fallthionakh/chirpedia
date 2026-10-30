import { describe, expect, it, vi } from "vitest";
vi.mock("../src/integrations/supabase/client", () => ({ supabase: {} }));
import { buildNormalizer } from "../src/lib/stats";

describe("référentiel actuel dans les statistiques", () => {
  it("un ancien libellé ne conserve pas le groupe d'avant le déplacement", () => {
    const n = buildNormalizer({
      pathologies: [{ id: "p", nom: "Fracture fémur", groupe_id: "new" }],
      groupes: [{ id: "old", nom: "Traumatismes" }, { id: "new", nom: "Fracture" }],
      synonymes: [{ id: "s", terme: "Ancien diagnostic", libelle_normalise: "Fracture fémur", groupe_id: "old", note: null }],
    });
    expect(n.groupOf("Ancien diagnostic")).toBe("Fracture");
    expect(n.groupOf("Fracture du fémur gauche")).toBe("Fracture");
  });
  it("les renommages successifs aboutissent au libellé et au groupe actuels", () => {
    const n = buildNormalizer({
      pathologies: [{ id: "p", nom: "Hernie ombilicale", groupe_id: "g" }],
      groupes: [{ id: "g", nom: "Hernies" }],
      synonymes: [
        { id: "s1", terme: "HO", libelle_normalise: "HO simple", groupe_id: null, note: null },
        { id: "s2", terme: "HO simple", libelle_normalise: "Hernie ombilicale", groupe_id: null, note: null },
      ],
    });
    expect(n.normalize("HO")).toBe("HERNIE OMBILICALE");
    expect(n.groupOf("HO")).toBe("Hernies");
  });
});