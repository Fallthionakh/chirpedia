import { expect, it } from "vitest";
import { programmeVpaFields } from "../src/lib/programme-vpa";
it("conserve un numéro libre sans le transformer en nombre invalide", () => {
  expect(programmeVpaFields(" VPA-245 ")).toEqual({ numero_vpa: null, numero_vpa_texte: "VPA-245" });
});
it("conserve le numéro numérique attribué au patient", () => {
  expect(programmeVpaFields("245")).toEqual({ numero_vpa: 245, numero_vpa_texte: "245" });
});
it("laisse un numéro absent vide", () => {
  expect(programmeVpaFields(" ")).toEqual({ numero_vpa: null, numero_vpa_texte: null });
});