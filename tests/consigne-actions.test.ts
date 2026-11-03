import { describe, expect, it } from "vitest";
import { actionIsDone, consigneIsComplete, readConsigneActions, setConsigneCompletion, splitConsigneActions } from "../src/lib/consigne-actions";
const actor = { at: "2026-11-03T12:09:00Z", id: "staff-id", name: "Soignant" };
describe("consignes par ligne", () => {
  it("keeps one action per nonempty line, including repeated actions", () => {
    expect(splitConsigneActions("ASP debout\n\nSG5% + ions\r\nASP debout").map(a => a.text)).toEqual(["ASP debout", "SG5% + ions", "ASP debout"]);
  });
  it("completes only the chosen line and records its author and date", () => {
    const actions = setConsigneCompletion(splitConsigneActions("Bilan\nÀ jeun"), [1], true, actor);
    expect(actions[0].done_at).toBeNull();
    expect(actions[1]).toEqual({ text: "À jeun", done_at: actor.at, done_by: actor.id, done_nom: "Soignant" });
    expect(consigneIsComplete(actions)).toBe(false);
  });
  it("completes the group without overwriting previously completed lines", () => {
    const partial = setConsigneCompletion(splitConsigneActions("Bilan\nÀ jeun"), [0], true, actor);
    const all = setConsigneCompletion(partial, [0, 1], true, { ...actor, at: "2026-11-03T13:00:00Z" });
    expect(consigneIsComplete(all)).toBe(true);
    expect(all[0].done_at).toBe(actor.at);
    expect(all[1].done_at).toBe("2026-11-03T13:00:00Z");
  });
  it("reads historical multiline consignes without changing their completion", () => {
    const actions = readConsigneActions({ contenu: "Bilan\nÀ jeun", statut: "faite", done_at: actor.at, done_nom: actor.name });
    expect(actions).toHaveLength(2);
    expect(actions.every(actionIsDone)).toBe(true);
    expect(readConsigneActions({ contenu: "Bilan", statut: "a_faire" })[0].done_at).toBeNull();
  });
  it("reopens one action without reopening the others", () => {
    const all = setConsigneCompletion(splitConsigneActions("Bilan\nÀ jeun"), [0, 1], true, actor);
    const reopened = setConsigneCompletion(all, [1], false, actor);
    expect(reopened[0].done_at).toBe(actor.at);
    expect(reopened[1].done_at).toBeNull();
    expect(consigneIsComplete(reopened)).toBe(false);
  });
});