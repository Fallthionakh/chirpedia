import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { Contact, EchangeDestinataire, EchangeMessage, EchangePieceJointe } from "@/lib/echanges";

type MessageRow = EchangeMessage & { deleted_at: string | null };
type PieceJointeRow = EchangePieceJointe & { created_at: string };

type EchangesTables = Database["public"]["Tables"] & {
  echange_messages: {
    Row: MessageRow;
    Insert: {
      id?: string;
      auteur_id?: string;
      parent_id?: string | null;
      sujet?: string | null;
      corps?: string;
      created_at?: string;
      deleted_at?: string | null;
    };
    Update: {
      id?: string;
      auteur_id?: string;
      parent_id?: string | null;
      sujet?: string | null;
      corps?: string;
      created_at?: string;
      deleted_at?: string | null;
    };
    Relationships: [
      {
        foreignKeyName: "echange_messages_parent_id_fkey";
        columns: ["parent_id"];
        isOneToOne: false;
        referencedRelation: "echange_messages";
        referencedColumns: ["id"];
      },
    ];
  };
  echange_destinataires: {
    Row: EchangeDestinataire;
    Insert: { message_id: string; user_id: string; lu_at?: string | null };
    Update: { message_id?: string; user_id?: string; lu_at?: string | null };
    Relationships: [
      {
        foreignKeyName: "echange_destinataires_message_id_fkey";
        columns: ["message_id"];
        isOneToOne: false;
        referencedRelation: "echange_messages";
        referencedColumns: ["id"];
      },
    ];
  };
  echange_pieces_jointes: {
    Row: PieceJointeRow;
    Insert: {
      id?: string;
      message_id: string;
      nom: string;
      storage_path: string;
      mime_type?: string | null;
      taille?: number | null;
      created_at?: string;
    };
    Update: {
      id?: string;
      message_id?: string;
      nom?: string;
      storage_path?: string;
      mime_type?: string | null;
      taille?: number | null;
      created_at?: string;
    };
    Relationships: [
      {
        foreignKeyName: "echange_pieces_jointes_message_id_fkey";
        columns: ["message_id"];
        isOneToOne: false;
        referencedRelation: "echange_messages";
        referencedColumns: ["id"];
      },
    ];
  };
};

type EchangesFunctions = Database["public"]["Functions"] & {
  echange_annuaire: { Args: Record<PropertyKey, never>; Returns: Contact[] };
  echange_est_auteur: { Args: { _message_id: string }; Returns: boolean };
  echange_peut_lire: { Args: { _message_id: string }; Returns: boolean };
  echange_retirer: { Args: { _message_id: string }; Returns: boolean };
};

type EchangesDatabase = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Tables" | "Functions"> & {
    Tables: EchangesTables;
    Functions: EchangesFunctions;
  };
};

/** Client typé pour les objets ajoutés par 0046_echanges.sql, en attendant leur régénération. */
export const echangesDb = supabase as unknown as SupabaseClient<EchangesDatabase>;
