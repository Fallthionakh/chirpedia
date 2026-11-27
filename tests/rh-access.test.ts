import { describe, expect, it } from "vitest";
import { rhAccess, canReadRhAgent } from "../src/lib/rh-access";
import { posteFlags, effectiveRoles } from "../src/lib/postes";

const p = (o: Partial<{ roles: string[]; actif: boolean; gere_fiches_rh: boolean; gere_calendrier: boolean; gere_mots_de_passe: boolean }>) =>
  ({ roles: [], actif: true, gere_fiches_rh: false, gere_calendrier: false, gere_mots_de_passe: false, ...o });
const chef = p({ gere_fiches_rh: true, gere_mots_de_passe: true });
const major = p({ gere_calendrier: true });

describe("Droits RH par poste", () => {
  it("le poste qui gère les fiches crée et modifie les fiches", () => {
    expect(rhAccess(posteFlags([chef]), true).canManageAgents).toBe(true);
    expect(rhAccess(posteFlags([major]), true).canManageAgents).toBe(false);
  });
  it("le poste qui gère le calendrier modifie les gardes", () => {
    expect(rhAccess(posteFlags([major]), true).canManageCalendar).toBe(true);
    expect(rhAccess(posteFlags([chef]), true).canManageCalendar).toBe(false);
  });
  it("un agent cumulant deux postes cumule leurs responsabilités", () => {
    expect(rhAccess(posteFlags([chef, major]), true)).toEqual({ canRead: true, canManageAgents: true, canManageCalendar: true });
  });
  it("un poste désactivé ne confère rien", () => {
    expect(posteFlags([{ ...chef, actif: false }])).toEqual({ fiches: false, calendrier: false, motsDePasse: false });
  });
  it("l'agent ne voit que sa fiche liée", () => {
    expect(canReadRhAgent("agent-1", "agent-1", false)).toBe(true);
    expect(canReadRhAgent("agent-1", "agent-2", false)).toBe(false);
    expect(canReadRhAgent("agent-1", null, false)).toBe(false);
    expect(canReadRhAgent("chef", "agent-2", true)).toBe(true);
  });
  it("sans poste, consultation seule ; hors personnel, rien", () => {
    expect(rhAccess(posteFlags([]), true)).toEqual({ canRead: true, canManageAgents: false, canManageCalendar: false });
    expect(rhAccess(posteFlags([chef]), false)).toEqual({ canRead: false, canManageAgents: false, canManageCalendar: false });
  });
});

describe("Rôles conférés par les postes", () => {
  it("cumule rôles directs et rôles de chaque poste", () => {
    expect(effectiveRoles(["secretaire"], [p({ roles: ["infirmier"] }), p({ roles: ["chirurgien", "infirmier"] })]).sort())
      .toEqual(["chirurgien", "infirmier", "secretaire"]);
  });
  it("retirer un poste retire ses rôles, garde les rôles directs", () => {
    expect(effectiveRoles(["secretaire"], [])).toEqual(["secretaire"]);
  });
  it("poste désactivé : rôles non conférés", () => {
    expect(effectiveRoles([], [p({ roles: ["chirurgien"], actif: false })])).toEqual([]);
  });
});
