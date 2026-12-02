import { describe, expect, it } from "vitest";
import { resolveVpaNumber, type VpaNumberSource } from "../src/lib/vpa-number";

const source = (extra: Partial<VpaNumberSource>): VpaNumberSource => ({ patient_id: "patient", created_at: "2026-12-01T10:00:00Z", ...extra });
const resolve = (current = {}, programmes: VpaNumberSource[] = [], vpas: VpaNumberSource[] = []) => resolveVpaNumber(current, "patient", "2026-12-02", "operation", programmes, vpas);
describe("numéro VPA attribué au patient", () => {
  it("affiche le numéro libre saisi en VPA même sans numéro automatique", () => {
    expect(resolve({}, [], [source({ numero_vpa_libre: "VPA-245" })]).numero_vpa_texte).toBe("VPA-245");
  });
  it("reprend le numéro automatique de la VPA", () => {
    expect(resolve({}, [], [source({ numero_vpa: 245 })]).numero_vpa).toBe(245);
  });
  it("remplace un ancien numéro de ligne par le dernier renseigné pour le patient", () => {
    expect(resolve({ numero_vpa: 82 }, [], [source({ numero_vpa: 245 })]).numero_vpa).toBe(245);
  });
  it("reprend le programme du même jour sans lien explicite à l’intervention", () => {
    expect(resolve({}, [source({ date_prevue: "2026-12-02", numero_vpa_texte: "82/A" })]).numero_vpa_texte).toBe("82/A");
  });
  it("reprend un programme d’une autre date s’il contient le dernier numéro", () => {
    expect(resolve({}, [source({ date_prevue: "2026-12-10", numero_vpa: 82, updated_at: "2026-12-01T11:00:00Z" })], [source({ numero_vpa: 245 })]).numero_vpa).toBe(82);
  });
  it("ignore une VPA récente sans numéro pour retrouver le numéro existant", () => {
    expect(resolve({}, [], [source({}), source({ numero_vpa: 245, created_at: "2026-11-30T10:00:00Z" })]).numero_vpa).toBe(245);
  });
  it("ignore toujours le numéro d’un autre patient", () => {
    expect(resolve({}, [], [source({ patient_id: "autre", numero_vpa: 245 })]).numero_vpa).toBeNull();
  });
  it("ne limite pas le dernier numéro à une VPA antérieure à l’intervention", () => {
    expect(resolve({}, [], [source({ numero_vpa: 82, date_vpa: "2026-12-03" })]).numero_vpa).toBe(82);
  });
  it("compare toutes les interfaces par date de modification, pas par valeur numérique", () => {
    expect(resolve({}, [source({ numero_vpa_texte: "12/A", updated_at: "2026-12-01T12:00:00Z" })], [source({ numero_vpa: 999, updated_at: "2026-12-01T11:00:00Z" })]).numero_vpa_texte).toBe("12/A");
  });
  it("conserve le numéro de la ligne si aucune autre source n’est disponible", () => {
    expect(resolve({ numero_vpa: 82 }).numero_vpa).toBe(82);
  });
});
import { vpaDisplay } from "../src/lib/vpa-number";
describe("affichage du numéro VPA d'une ligne", () => {
  const src = (extra: Partial<VpaNumberSource>): VpaNumberSource => ({ patient_id: "patient", created_at: "2026-12-01T10:00:00Z", ...extra });
  it("ne remplace jamais le numéro déjà saisi sur la ligne", () => {
    expect(vpaDisplay({ numero_vpa_texte: "P26/100" }, "patient", [], [src({ numero_vpa_libre: "P26/200" })]).primary.numero_vpa_texte).toBe("P26/100");
  });
  it("reprend le dernier numéro du patient quand la ligne n'en a pas", () => {
    expect(vpaDisplay({}, "patient", [], [src({ numero_vpa_libre: "P26/200" })]).primary.numero_vpa_texte).toBe("P26/200");
  });
  it("liste les autres numéros distincts du patient sans doublon", () => {
    const d = vpaDisplay({ numero_vpa_texte: "P26/100" }, "patient", [src({ numero_vpa_texte: "P26/100" }), src({ numero_vpa_texte: "p26/300" })], [src({ numero_vpa_libre: "P26/300" }), src({ patient_id: "autre", numero_vpa_libre: "X" })]);
    expect(d.others).toEqual(["p26/300"]);
  });
});
