import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { upperName } from "../src/lib/patient-name";

describe("patient names in upper case", () => {
  it("forces lower-case and accented input to upper case", () => {
    expect(upperName("mamadou")).toBe("MAMADOU");
    expect(upperName("Diarra Dramé")).toBe("DIARRA DRAMÉ");
    expect(upperName("NDIAYE")).toBe("NDIAYE");
  });
  it("is enforced by the database on every patient save", () => {
    const sql = readFileSync(new URL("../drizzle/migrations/0042_patients_noms_majuscules.sql", import.meta.url), "utf8");
    expect(sql).toMatch(/BEFORE INSERT OR UPDATE OF prenom, nom ON public\.patients/);
    expect(sql).toContain("NEW.prenom := upper(NEW.prenom)");
    expect(sql).toContain("NEW.nom := upper(NEW.nom)");
    const staff = readFileSync(new URL("../drizzle/migrations/0043_noms_majuscules_personnel_archives.sql", import.meta.url), "utf8");
    for (const table of ["profiles", "rh_agents", "archives_consultations"]) {
      expect(staff).toContain(`BEFORE INSERT OR UPDATE OF prenom, nom ON public.${table}`);
    }
  });
});
