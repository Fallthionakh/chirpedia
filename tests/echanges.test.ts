import { describe, expect, it } from "vitest";
import {
  cheminPieceJointe, construireFils, destinatairesReponse, filtrerContacts, postesDisponibles, resoudreDestinataires,
  type Contact, type EchangeMessage,
} from "../src/lib/echanges";

const contacts: Contact[] = [
  { id: "moi", nom: "FALL", prenom: "Abdoulaye", is_active: true, poste_ids: ["chef"], postes: ["Chef de service"] },
  { id: "b", nom: "NDIONE", prenom: "Coudou", is_active: true, poste_ids: ["inf"], postes: ["Infirmier"] },
  { id: "c", nom: "DIOP", prenom: "Awa", is_active: true, poste_ids: ["inf", "maj"], postes: ["Infirmier", "Major"] },
  { id: "d", nom: "SARR", prenom: "Moussa", is_active: true, poste_ids: [], postes: [] },
  { id: "x", nom: "ANCIEN", prenom: "Compte", is_active: false, poste_ids: ["inf"], postes: ["Infirmier"] },
];

describe("destinataires des échanges", () => {
  it("« tous » vise chaque compte actif sauf l'expéditeur", () => {
    expect(resoudreDestinataires(contacts, { tous: true, posteIds: [], userIds: [] }, "moi").sort()).toEqual(["b", "c", "d"]);
  });
  it("combine postes et individus sans doublon ni compte inactif", () => {
    expect(resoudreDestinataires(contacts, { tous: false, posteIds: ["inf"], userIds: ["c", "d", "x"] }, "moi").sort()).toEqual(["b", "c", "d"]);
    expect(resoudreDestinataires(contacts, { tous: false, posteIds: [], userIds: ["moi"] }, "moi")).toEqual([]);
  });
  it("liste les postes avec leur effectif actif", () => {
    expect(postesDisponibles(contacts, "moi")).toEqual([
      { id: "inf", libelle: "Infirmier", effectif: 2 },
      { id: "maj", libelle: "Major", effectif: 1 },
    ]);
  });
  it("recherche par nom ou poste sans accent ni casse", () => {
    expect(filtrerContacts(contacts, "infirmier awa").map((c) => c.id)).toEqual(["c"]);
    expect(filtrerContacts(contacts, "COUDOU").map((c) => c.id)).toEqual(["b"]);
  });
});

describe("fils de discussion", () => {
  const msg = (id: string, auteur: string, at: string, parent: string | null = null): EchangeMessage =>
    ({ id, auteur_id: auteur, parent_id: parent, sujet: parent ? null : "Sujet", corps: "…", created_at: at });
  const messages = [
    msg("r1", "b", "2026-12-10T08:00:00Z"),
    msg("r1a", "moi", "2026-12-10T09:00:00Z", "r1"),
    msg("r1b", "c", "2026-12-11T09:00:00Z", "r1"),
    msg("r2", "moi", "2026-12-09T08:00:00Z"),
    msg("orphelin", "d", "2026-12-12T08:00:00Z", "inconnu"),
  ];
  const dest = [
    { message_id: "r1", user_id: "moi", lu_at: "2026-12-10T08:30:00Z" },
    { message_id: "r1", user_id: "c", lu_at: null },
    { message_id: "r1b", user_id: "moi", lu_at: null },
    { message_id: "r1b", user_id: "b", lu_at: null },
    { message_id: "r2", user_id: "d", lu_at: null },
  ];
  const fils = construireFils(messages, dest, [{ message_id: "r1b" }, { message_id: "r1b" }], "moi");

  it("regroupe racine et réponses, trie par dernière activité et ignore les réponses orphelines", () => {
    expect(fils.map((f) => f.rootId)).toEqual(["r1", "r2"]);
    expect(fils[0].messages.map((m) => m.id)).toEqual(["r1", "r1a", "r1b"]);
    expect(fils[0].derniereActivite).toBe("2026-12-11T09:00:00Z");
  });
  it("compte mes non-lus et classe reçus / envoyés", () => {
    expect(fils[0]).toMatchObject({ nonLus: 1, recu: true, envoye: true, nbPiecesJointes: 2 });
    expect(fils[1]).toMatchObject({ nonLus: 0, recu: false, envoye: true });
  });
  it("répond à l'auteur seul ou à tous les participants, jamais à soi", () => {
    expect(destinatairesReponse(fils[0], "c", "moi", false)).toEqual(["c"]);
    expect(destinatairesReponse(fils[0], "c", "moi", true).sort()).toEqual(["b", "c"]);
    expect(destinatairesReponse(fils[1], "moi", "moi", false)).toEqual([]);
  });
});

describe("pièces jointes", () => {
  it("range le fichier dans le dossier du message avec un nom sûr", () => {
    expect(cheminPieceJointe("m1", "Compte rendu été (v2).pdf", 5)).toBe("m1/5-Compte_rendu_ete__v2_.pdf");
  });
});
