// Rubrique « Échanges » : logique pure (fils de discussion, destinataires, non-lus), testée dans tests/echanges.test.ts.
import { normalizeText } from "@/lib/smart-search";

export const ECHANGES_BUCKET = "echanges";
export const ECHANGES_MAX_FICHIER = 50 * 1024 * 1024; // 50 Mo par pièce jointe (aligné sur le bucket)

export type Contact = { id: string; nom: string | null; prenom: string | null; is_active: boolean; poste_ids: string[]; postes: string[] };
export type EchangeMessage = { id: string; auteur_id: string; parent_id: string | null; sujet: string | null; corps: string; created_at: string };
export type EchangeDestinataire = { message_id: string; user_id: string; lu_at: string | null };
export type EchangePieceJointe = { id: string; message_id: string; nom: string; storage_path: string; mime_type: string | null; taille: number | null };

export type Fil = {
  rootId: string;
  root: EchangeMessage;
  messages: EchangeMessage[]; // ordre chronologique, racine en premier
  derniereActivite: string;
  nonLus: number;
  recu: boolean; // l'utilisateur figure parmi les destinataires d'au moins un message du fil
  envoye: boolean; // l'utilisateur a écrit au moins un message du fil
  participants: string[]; // auteurs et destinataires de tout le fil
  nbPiecesJointes: number;
};

export function nomContact(c: Pick<Contact, "nom" | "prenom"> | undefined | null, repli = "Utilisateur"): string {
  if (!c) return repli;
  const s = [c.prenom, c.nom].filter((x) => x && String(x).trim()).join(" ").trim();
  return s || repli;
}

/** Regroupe les messages lisibles en fils (racine + réponses) ; les réponses dont la racine n'est pas lisible sont ignorées. */
export function construireFils(
  messages: EchangeMessage[],
  destinataires: EchangeDestinataire[],
  piecesJointes: Pick<EchangePieceJointe, "message_id">[],
  moi: string,
): Fil[] {
  const parId = new Map(messages.map((m) => [m.id, m]));
  const groupes = new Map<string, EchangeMessage[]>();
  for (const m of messages) {
    const rootId = m.parent_id ?? m.id;
    if (!parId.has(rootId)) continue;
    const g = groupes.get(rootId) ?? [];
    g.push(m);
    groupes.set(rootId, g);
  }
  const destParMessage = new Map<string, EchangeDestinataire[]>();
  for (const d of destinataires) {
    const l = destParMessage.get(d.message_id) ?? [];
    l.push(d);
    destParMessage.set(d.message_id, l);
  }
  const pjParMessage = new Map<string, number>();
  for (const p of piecesJointes) pjParMessage.set(p.message_id, (pjParMessage.get(p.message_id) ?? 0) + 1);

  const fils: Fil[] = [];
  for (const [rootId, liste] of groupes) {
    const tri = [...liste].sort((a, b) => (a.id === rootId ? -1 : b.id === rootId ? 1 : a.created_at.localeCompare(b.created_at)));
    const participants = new Set<string>();
    let nonLus = 0;
    let recu = false;
    let envoye = false;
    let nbPiecesJointes = 0;
    for (const m of tri) {
      participants.add(m.auteur_id);
      if (m.auteur_id === moi) envoye = true;
      nbPiecesJointes += pjParMessage.get(m.id) ?? 0;
      for (const d of destParMessage.get(m.id) ?? []) {
        participants.add(d.user_id);
        if (d.user_id === moi) {
          recu = true;
          if (!d.lu_at) nonLus++;
        }
      }
    }
    const derniereActivite = tri.reduce((max, m) => (m.created_at > max ? m.created_at : max), tri[0].created_at);
    fils.push({ rootId, root: tri[0], messages: tri, derniereActivite, nonLus, recu, envoye, participants: [...participants], nbPiecesJointes });
  }
  return fils.sort((a, b) => b.derniereActivite.localeCompare(a.derniereActivite));
}

/** Destinataires d'une réponse : l'auteur du message répondu seul, ou tous les participants du fil ; jamais soi-même. */
export function destinatairesReponse(fil: Pick<Fil, "participants">, auteurRepondu: string, moi: string, tous: boolean): string[] {
  const ids = tous ? fil.participants : [auteurRepondu];
  return [...new Set(ids)].filter((id) => id && id !== moi);
}

/** Résout la sélection (tous / postes / individus) en liste unique de comptes actifs, sans l'expéditeur. */
export function resoudreDestinataires(
  contacts: Contact[],
  sel: { tous: boolean; posteIds: string[]; userIds: string[] },
  moi: string,
): string[] {
  const actifs = contacts.filter((c) => c.is_active && c.id !== moi);
  if (sel.tous) return actifs.map((c) => c.id);
  const postes = new Set(sel.posteIds);
  const individus = new Set(sel.userIds);
  return actifs.filter((c) => individus.has(c.id) || c.poste_ids.some((p) => postes.has(p))).map((c) => c.id);
}

/** Postes présents dans l'annuaire (comptes actifs), avec leur effectif, triés par libellé. */
export function postesDisponibles(contacts: Contact[], moi: string): { id: string; libelle: string; effectif: number }[] {
  const m = new Map<string, { id: string; libelle: string; effectif: number }>();
  for (const c of contacts) {
    if (!c.is_active || c.id === moi) continue;
    c.poste_ids.forEach((id, i) => {
      const e = m.get(id) ?? { id, libelle: c.postes[i] ?? "Poste", effectif: 0 };
      e.effectif++;
      m.set(id, e);
    });
  }
  return [...m.values()].sort((a, b) => a.libelle.localeCompare(b.libelle, "fr"));
}

export function filtrerContacts(contacts: Contact[], recherche: string): Contact[] {
  const q = normalizeText(recherche).trim();
  if (!q) return contacts;
  const mots = q.split(/\s+/);
  return contacts.filter((c) => {
    const t = normalizeText(`${c.prenom ?? ""} ${c.nom ?? ""} ${c.postes.join(" ")}`);
    return mots.every((m) => t.includes(m));
  });
}

export function cheminPieceJointe(messageId: string, nomFichier: string, horodatage = Date.now()): string {
  const propre = nomFichier.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "fichier";
  return `${messageId}/${horodatage}-${propre}`;
}

export function tailleLisible(octets: number | null | undefined): string {
  if (!octets && octets !== 0) return "";
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${Math.round(octets / 1024)} Ko`;
  return `${(octets / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}
