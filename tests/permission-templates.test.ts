import { describe, expect, it } from "vitest";
import { applyTemplates, fonctionKey, parseTemplate } from "@/lib/permission-templates";

describe("modèles de permissions", () => {
  it("le modèle élève l'accès sans jamais le réduire", () => {
    const r = applyTemplates({ a: "write", b: "none" }, { a: "read", b: "read" });
    expect(r).toEqual({ a: "write", b: "read" });
  });
  it("poste et fonction se combinent : l'accès le plus élevé l'emporte", () => {
    expect(applyTemplates({}, { x: "read" }, { x: "write" })["x"]).toBe("write");
  });
  it("ignore les valeurs invalides", () => {
    expect(parseTemplate({ a: "write", b: "admin", c: 3 })).toEqual({ a: "write" });
  });
  it("normalise les fonctions", () => {
    expect(fonctionKey("  Infirmière  Diplômée ")).toBe("infirmiere diplomee");
  });
});
