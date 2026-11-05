import { describe, it, expect } from "vitest";
import { findCroTemplate } from "@/lib/cro-templates";
describe("findCroTemplate", () => {
  it.each([
    ["Appendicectomie sous coelioscopie", "Appendicectomie sous coelioscopie"],
    ["Appendicectomie", "Appendicectomie"],
    ["Circoncision", "Circoncision"],
    ["Cure HID sous coelio", "Cure de hernie inguinale sous coelioscopie"],
    ["Cure de hernie inguinale gauche", "Cure de hernie inguinale"],
    ["Cure HO", "Cure de hernie ombilicale"],
    ["Hydrocèle droite", "Cure de hydrocèle"],
    ["ECMES à foyer ouvert", "ECMES à foyer ouvert"],
    ["ECMES", "ECMES à foyer fermé"],
    ["Néphrectomie", "Néphro-urétérectomie totale élargie (néphroblastome)"],
  ])("%s", (input, nom) => expect(findCroTemplate(input)?.nom).toBe(nom));
});
