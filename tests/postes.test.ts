import { describe, expect, it } from "vitest";
import { canManagePasswordResets, validPoste } from "@/lib/postes";

describe("demandes de mot de passe", () => {
  it("administrateur autorisé", () => expect(canManagePasswordResets(["administrateur"], null)).toBe(true));
  it("chirurgien chef de service autorisé", () => expect(canManagePasswordResets(["chirurgien"], "chef_de_service")).toBe(true));
  it("chirurgien sans poste de chef refusé", () => expect(canManagePasswordResets(["chirurgien"], "chef_d_equipe")).toBe(false));
  it("infirmier chef de service refusé", () => expect(canManagePasswordResets(["infirmier"], "chef_de_service")).toBe(false));
});
describe("poste", () => {
  it("rejette un poste inconnu", () => expect(() => validPoste("directeur")).toThrow());
  it("vide = aucun poste", () => expect(validPoste("")).toBeNull());
});
