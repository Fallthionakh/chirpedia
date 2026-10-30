import { describe, expect, it } from "vitest";
import { normalizeDiag, buildPathoGroupeIndex, resolvePathoGroupe } from "../src/lib/rapports";

describe("regroupement des diagnostics dans les rapports", () => {
  it("droit et gauche comptent comme la même pathologie", () => {
    expect(normalizeDiag("Contusion du coude droit")).toBe(normalizeDiag("Contusion coude gauche"));
  });
  it("fracture des 2 os de l'avant-bras : variantes fusionnées", () => {
    const k = normalizeDiag("Fracture des 2 os de l'avant bras gauche");
    expect(normalizeDiag("fx des 2 os de l'avant bras droit")).toBe(k);
    expect(normalizeDiag("Fracture des 02 os de l’avant bras droit")).toBe(k);
    expect(normalizeDiag("Fracture des 2 os de l’avant-bras gauche")).toBe(k);
    expect(normalizeDiag("Fracture des 2 bras de l'avant bras gauche")).toBe(k);
  });
  it("fémur et fémure sont identiques", () => {
    expect(normalizeDiag("FRACTURE DU FEMURE GAUCHE")).toBe(normalizeDiag("Fracture du fémur droit"));
  });
  it("une contusion n'est jamais classée dans les fractures", () => {
    const idx = buildPathoGroupeIndex(
      [{ nom: "Contusion coude droit", groupe_id: "g1" }],
      [{ id: "g1", nom: "Fracture" }],
    );
    expect(resolvePathoGroupe("Contusion du coude gauche", idx).groupe).toBe("Contusions");
  });
  it("les groupes Fracture / Fractures sont fusionnés", () => {
    const idx = buildPathoGroupeIndex(
      [{ nom: "Luxation hanche", groupe_id: "a" }, { nom: "Luxation epaule", groupe_id: "b" }],
      [{ id: "a", nom: "Traumatisme" }, { id: "b", nom: "Traumatismes" }],
    );
    expect(resolvePathoGroupe("Luxation hanche", idx).groupe).toBe(resolvePathoGroupe("Luxation épaule", idx).groupe);
  });
});

import { splitDiagnostics } from "../src/lib/rapports";
describe("diagnostics composés", () => {
  it("« + » sépare les pathologies", () => {
    expect(splitDiagnostics("HO + Hernie inguinale droite")).toEqual(["HO", "Hernie inguinale droite"]);
  });
  it("« et » sépare les pathologies", () => {
    expect(splitDiagnostics("Contusion genou droit et dermabrasion")).toEqual(["Contusion genou droit", "dermabrasion"]);
  });
  it("« 4 et 5 » n'est pas coupé", () => {
    expect(splitDiagnostics("Amputation traumatique des orteils 2, 3, 4 et 5")).toEqual(["Amputation traumatique des orteils 2, 3, 4 et 5"]);
  });
});

describe("renommage d'une pathologie", () => {
  it("l'ancien libellé saisi suit le nouveau nom et son groupe", () => {
    const idx = buildPathoGroupeIndex(
      [{ nom: "Hernie ombilicale", groupe_id: "g" }],
      [{ id: "g", nom: "Pathologies pariétales" }],
      [{ terme: "HO simple", libelle_normalise: "Hernie ombilicale" }],
    );
    expect(resolvePathoGroupe("HO simple", idx)).toEqual({ patho: normalizeDiag("Hernie ombilicale"), groupe: "Pathologies pariétales" });
  });
});
