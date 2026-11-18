import { describe, expect, it } from "vitest";
import { buildGuidedSchedule, guidedRhythmLabel, guidedRhythmSchema, periodEnd, presentationLabel } from "../src/lib/guided-rhythm";
import { ordonnanceLine, type TreatmentRow } from "../src/lib/ordonnance-sortie-pdf";

describe("guided prescription rhythm", () => {
  const start = "2026-11-18T08:00:00Z";
  it("plans molecule A three times per one day for two days", () => {
    const rows = buildGuidedSchedule(start, { doses: 3, interval: 1, intervalUnit: "jour", duration: 2, durationUnit: "jour" });
    expect(rows).toHaveLength(6);
    expect(rows[1]).toBe("2026-11-18T16:00:00.000Z");
    expect(rows[5]).toBe("2026-11-20T00:00:00.000Z");
  });
  it("plans molecule B once per three hours for five days", () => {
    const rows = buildGuidedSchedule(start, { doses: 1, interval: 3, intervalUnit: "heure", duration: 5, durationUnit: "jour" });
    expect(rows).toHaveLength(40);
    expect(rows[1]).toBe("2026-11-18T11:00:00.000Z");
    expect(rows[39]).toBe("2026-11-23T05:00:00.000Z");
  });
  it("supports minutes and respects the requested number of doses per interval", () => {
    expect(buildGuidedSchedule(start, { doses: 2, interval: 60, intervalUnit: "minute", duration: 2, durationUnit: "heure" })).toHaveLength(4);
  });
  it("uses calendar months, including short months", () => {
    expect(new Date(periodEnd(new Date("2026-01-31T08:00:00Z"), 1, "mois")).toISOString()).toBe("2026-02-28T08:00:00.000Z");
    expect(buildGuidedSchedule(start, { doses: 1, interval: 1, intervalUnit: "mois", duration: 2, durationUnit: "mois" })).toHaveLength(2);
  });
  it("rejects invalid and excessive values", () => {
    const r = { doses: 1, interval: 3, intervalUnit: "heure", duration: 5, durationUnit: "jour" };
    for (const patch of [{ doses: 0 }, { doses: 1.5 }, { interval: Infinity }, { intervalUnit: "an" }, { duration: -1 }]) expect(guidedRhythmSchema.safeParse({ ...r, ...patch }).success).toBe(false);
    expect(buildGuidedSchedule(start, { ...r, duration: 366 })).toEqual([]);
  });
});

describe("ordonnance line", () => {
  const base: TreatmentRow = {
    id: "t1", type: "medicament", medicament: "Amoxicilline", posologie: null, instructions: null,
    debut_at: "2026-11-18T08:00:00Z", duree_jours: 3, nombre_prises: 1, frequence_valeur: 3, frequence_unite: "jour",
    dosage_valeur: 500, dosage_unite: "mg", poids_prescription: null, dose_par_kg: null,
    perfusion_volume_ml: null, perfusion_duree_minutes: null, perfusion_debit_gouttes_min: null, perfusion_ajouts: null,
    relais_oral: null, relais_statut: null, suspended_at: null, suspension_reason: null,
    created_at: "2026-11-18T08:00:00Z", prescripteur_nom: null, forme: { libelle: "comprimé" }, voie: null, acte: null,
    rythme_prescription: { doses: 3, interval: 1, intervalUnit: "jour", duration: 3, durationUnit: "jour" },
    presentation: "boîte", quantite_achat: 3,
  };
  it("renders the requested ordonnance wording", () => {
    expect(ordonnanceLine(base)).toBe("Amoxicilline 500 mg, 1 comprimé, 3 fois par jour, 3 boîtes, pendant 3 jours");
  });
  it("omits the packaging when not provided", () => {
    expect(ordonnanceLine({ ...base, presentation: null, quantite_achat: null })).toBe("Amoxicilline 500 mg, 1 comprimé, 3 fois par jour, pendant 3 jours");
  });
  it("pluralizes the packaging label", () => {
    expect(presentationLabel(3, "boîte")).toBe("3 boîtes");
    expect(presentationLabel(1, "flacon")).toBe("1 flacon");
    expect(presentationLabel(2, "cachet")).toBe("2 cachets");
    expect(presentationLabel(null, "boîte")).toBe("boîte");
  });
  it("keeps the guided rhythm wording unchanged", () => {
    expect(guidedRhythmLabel({ doses: 3, interval: 1, intervalUnit: "jour", duration: 3, durationUnit: "jour" })).toBe("3 fois par jour pendant 3 jours");
    expect(guidedRhythmLabel({ doses: 1, interval: 3, intervalUnit: "heure", duration: 5, durationUnit: "jour" })).toBe("1 fois par 3 heures pendant 5 jours");
  });
});