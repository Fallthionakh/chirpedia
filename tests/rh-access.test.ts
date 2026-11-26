import { describe, expect, it } from "vitest";
import { rhAccess, canReadRhAgent } from "../src/lib/rh-access";

describe("Droits RH par poste", () => {
  it("seul le chef crée et modifie les fiches", () => {
    expect(rhAccess("chef_de_service", true).canManageAgents).toBe(true);
    for (const poste of ["major_de_service", "surveillant_de_service", "agent_de_service", null]) {
      expect(rhAccess(poste, true).canManageAgents).toBe(false);
    }
  });
  it("seuls major et surveillant modifient les gardes", () => {
    expect(rhAccess("major_de_service", true).canManageCalendar).toBe(true);
    expect(rhAccess("surveillant_de_service", true).canManageCalendar).toBe(true);
    expect(rhAccess("chef_de_service", true).canManageCalendar).toBe(false);
    expect(rhAccess("agent_de_service", true).canManageCalendar).toBe(false);
  });
  it("l'agent ne voit que sa fiche liée", () => {
    expect(canReadRhAgent("agent-1", "agent-1", false)).toBe(true);
    expect(canReadRhAgent("agent-1", "agent-2", false)).toBe(false);
    expect(canReadRhAgent("agent-1", null, false)).toBe(false);
    expect(canReadRhAgent("chef", "agent-2", true)).toBe(true);
  });
  it("les autres consultent et téléchargent sans écrire", () => {
    expect(rhAccess(null, true)).toEqual({ canRead: true, canManageAgents: false, canManageCalendar: false });
    expect(rhAccess("chef_de_service", false)).toEqual({ canRead: false, canManageAgents: false, canManageCalendar: false });
  });
});