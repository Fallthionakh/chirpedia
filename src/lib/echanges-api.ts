// Accès aux données de la rubrique « Échanges » (tables echange_*, bucket privé « echanges »).
import { supabase } from "@/integrations/supabase/client";
import { echangesDb } from "@/lib/echanges-client";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import {
  ECHANGES_BUCKET, ECHANGES_MAX_FICHIER, cheminPieceJointe,
  type Contact, type EchangeDestinataire, type EchangeMessage, type EchangePieceJointe,
} from "@/lib/echanges";

export async function chargerAnnuaire(): Promise<Contact[]> {
  const { data, error } = await echangesDb.rpc("echange_annuaire");
  if (error) throw error;
  return ((data ?? []) as Contact[]).map((c) => ({ ...c, poste_ids: c.poste_ids ?? [], postes: c.postes ?? [] }));
}

export async function chargerBoite() {
  const [m, d, p] = await Promise.all([
    fetchAllRows<EchangeMessage>((from, to) => echangesDb.from("echange_messages")
      .select("id,auteur_id,parent_id,sujet,corps,created_at")
      .order("created_at", { ascending: false }).order("id").range(from, to)),
    fetchAllRows<EchangeDestinataire>((from, to) => echangesDb.from("echange_destinataires")
      .select("message_id,user_id,lu_at").order("message_id").order("user_id").range(from, to)),
    fetchAllRows<EchangePieceJointe>((from, to) => echangesDb.from("echange_pieces_jointes")
      .select("id,message_id,nom,storage_path,mime_type,taille")
      .order("created_at").order("id").range(from, to)),
  ]);
  const err = m.error ?? d.error ?? p.error;
  if (err) throw err;
  return { messages: (m.data ?? []) as EchangeMessage[], destinataires: (d.data ?? []) as EchangeDestinataire[], piecesJointes: (p.data ?? []) as EchangePieceJointe[] };
}

/** Nombre de messages reçus non lus (messages retirés exclus par les règles d'accès). */
export async function compterNonLus(userId: string): Promise<number> {
  const { data, error } = await echangesDb.from("echange_destinataires")
    .select("message_id, echange_messages!inner(id)")
    .eq("user_id", userId).is("lu_at", null).limit(1000);
  if (error) throw error;
  return (data ?? []).length;
}

export async function marquerLus(userId: string, messageIds: string[]) {
  if (!messageIds.length) return;
  const { error } = await echangesDb.from("echange_destinataires")
    .update({ lu_at: new Date().toISOString() })
    .eq("user_id", userId).is("lu_at", null).in("message_id", messageIds);
  if (error) throw error;
}

export function verifierFichiers(fichiers: File[]): string | null {
  const trop = fichiers.find((f) => f.size > ECHANGES_MAX_FICHIER);
  return trop ? `« ${trop.name} » dépasse 50 Mo` : null;
}

/**
 * Envoie un message : message, puis pièces jointes, puis destinataires (le message n'apparaît chez eux qu'à la fin).
 * En cas d'échec, le message déjà créé est retiré pour ne pas laisser d'envoi partiel.
 */
export async function envoyerMessage(args: {
  auteurId: string; destinataires: string[]; sujet: string | null; corps: string; parentId?: string | null; fichiers: File[];
  onProgress?: (texte: string) => void;
}): Promise<string> {
  const destinataires = [...new Set(args.destinataires)].filter((id) => id !== args.auteurId);
  if (!destinataires.length) throw new Error("Choisissez au moins un destinataire");
  if (!args.corps.trim() && !args.fichiers.length) throw new Error("Écrivez un message ou joignez un document");
  const tropLourd = verifierFichiers(args.fichiers);
  if (tropLourd) throw new Error(tropLourd);

  const { data: msg, error } = await echangesDb.from("echange_messages")
    .insert({ auteur_id: args.auteurId, parent_id: args.parentId ?? null, sujet: args.sujet?.trim() || null, corps: args.corps.trim() })
    .select("id").single();
  if (error || !msg) throw error ?? new Error("Message non créé");
  const id = msg.id as string;
  const deposes: string[] = [];
  try {
    for (const [i, f] of args.fichiers.entries()) {
      args.onProgress?.(`Envoi de « ${f.name} » (${i + 1}/${args.fichiers.length})…`);
      const path = cheminPieceJointe(id, f.name, Date.now() + i);
      const up = await supabase.storage.from(ECHANGES_BUCKET).upload(path, f, { contentType: f.type || undefined, upsert: false });
      if (up.error) throw new Error(`${f.name} : ${up.error.message}`);
      deposes.push(path);
      const pj = await echangesDb.from("echange_pieces_jointes")
        .insert({ message_id: id, nom: f.name, storage_path: path, mime_type: f.type || null, taille: f.size });
      if (pj.error) throw new Error(`${f.name} : ${pj.error.message}`);
    }
    args.onProgress?.("Distribution aux destinataires…");
    for (let i = 0; i < destinataires.length; i += 500) {
      const lot = destinataires.slice(i, i + 500).map((user_id) => ({ message_id: id, user_id }));
      const r = await echangesDb.from("echange_destinataires").insert(lot);
      if (r.error) throw r.error;
    }
    return id;
  } catch (e) {
    if (deposes.length) await supabase.storage.from(ECHANGES_BUCKET).remove(deposes);
    await echangesDb.rpc("echange_retirer", { _message_id: id });
    throw e;
  }
}

export async function retirerMessage(messageId: string, chemins: string[]) {
  // Fichiers d'abord : une fois le message retiré, son auteur ne le voit plus et ne pourrait plus les supprimer.
  if (chemins.length) await supabase.storage.from(ECHANGES_BUCKET).remove(chemins); // meilleur effort
  const { data, error } = await echangesDb.rpc("echange_retirer", { _message_id: messageId });
  if (error) throw error;
  if (!data) throw new Error("Seul l'auteur peut retirer ce message");
}

export async function ouvrirPieceJointe(pj: Pick<EchangePieceJointe, "storage_path" | "nom">, telecharger: boolean) {
  const { data, error } = await supabase.storage.from(ECHANGES_BUCKET)
    .createSignedUrl(pj.storage_path, 300, telecharger ? { download: pj.nom } : undefined);
  if (error || !data) throw error ?? new Error("Fichier inaccessible");
  window.open(data.signedUrl, "_blank", "noopener");
}
