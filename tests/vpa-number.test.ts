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
  it("conserve le numéro saisi dans la programmation", () => {
    expect(resolve({ numero_vpa: 82 }, [], [source({ numero_vpa: 245 })]).numero_vpa).toBe(82);
  });
  it("reprend le programme du même jour sans lien explicite à l’intervention", () => {
    expect(resolve({}, [source({ date_prevue: "2026-12-02", numero_vpa_texte: "82/A" })]).numero_vpa_texte).toBe("82/A");
  });
  it("privilégie le programme lié à l’intervention", () => {
    expect(resolve({}, [source({ intervention_id: "operation", numero_vpa: 82 })], [source({ numero_vpa: 245 })]).numero_vpa).toBe(82);
  });
  it("ignore une VPA récente sans numéro pour retrouver le numéro existant", () => {
    expect(resolve({}, [], [source({}), source({ numero_vpa: 245, created_at: "2026-11-30T10:00:00Z" })]).numero_vpa).toBe(245);
  });
  it("n’emprunte ni le numéro d’un autre patient ni une VPA future", () => {
    expect(resolve({}, [], [source({ patient_id: "autre", numero_vpa: 245 }), source({ numero_vpa: 82, date_vpa: "2026-12-03" })]).numero_vpa).toBeNull();
  });
});