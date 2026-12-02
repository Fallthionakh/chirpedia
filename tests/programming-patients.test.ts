import { describe, expect, it } from "vitest";
import { programmingPatientIds } from "../src/lib/programming-patients";

describe("patients consultés non encore programmés", () => {
  it("propose uniquement les patients consultés, sans doublon", () => {
    expect([...programmingPatientIds([{ patient_id: "consulte" }, { patient_id: "consulte" }, { patient_id: "supprime", deleted_at: "2026-12-01" }], [])]).toEqual(["consulte"]);
  });
  it("exclut les programmes actifs et reportés", () => {
    expect([...programmingPatientIds([{ patient_id: "actif" }, { patient_id: "reporte" }], [{ patient_id: "actif", statut: "programme" }, { patient_id: "reporte", statut: "reporte" }])]).toEqual([]);
  });
  it("permet une nouvelle programmation après annulation, réalisation, refus ou suppression", () => {
    for (const programme of [{ statut: "annule" }, { statut: "realise" }, { statut: "refuse" }, { statut: "programme", deleted_at: "2026-12-01" }]) {
      expect([...programmingPatientIds([{ patient_id: "patient" }], [{ patient_id: "patient", ...programme }])]).toEqual(["patient"]);
    }
  });
});
describe("sources à programmer", () => {
  it("accepte les patients hospitalisés ou en attente même sans consultation", () => {
    expect([...programmingPatientIds([], [], [{ patient_id: "hospi" }, { patient_id: "attente" }])].sort()).toEqual(["attente", "hospi"]);
  });
  it("exclut un patient hospitalisé déjà programmé", () => {
    expect([...programmingPatientIds([], [{ patient_id: "hospi", statut: "programme" }], [{ patient_id: "hospi" }])]).toEqual([]);
  });
});
