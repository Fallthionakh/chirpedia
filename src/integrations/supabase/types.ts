export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      actes_infirmiers: {
        Row: {
          created_at: string
          id: string
          libelle: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          libelle: string
        }
        Update: {
          created_at?: string
          id?: string
          libelle?: string
        }
        Relationships: []
      }
      anesthetic_monitoring: {
        Row: {
          created_at: string
          created_by: string
          data: NonNullable<Json>
          id: string
          intervention_id: string | null
          patient_id: string
          programmation_id: string | null
          status: string
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          data?: NonNullable<Json>
          id?: string
          intervention_id?: string | null
          patient_id: string
          programmation_id?: string | null
          status?: string
          updated_at?: string
          updated_by?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          data?: NonNullable<Json>
          id?: string
          intervention_id?: string | null
          patient_id?: string
          programmation_id?: string | null
          status?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "anesthetic_monitoring_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: true
            referencedRelation: "interventions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "anesthetic_monitoring_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "anesthetic_monitoring_programmation_id_fkey"
            columns: ["programmation_id"]
            isOneToOne: true
            referencedRelation: "programmation_interventions"
            referencedColumns: ["id"]
          },
        ]
      }
      archives_consultations: {
        Row: {
          adresse: string | null
          age_mois: number | null
          age_texte: string | null
          age_unite: string | null
          annee: number | null
          created_at: string
          diagnostic: string | null
          frequence: string | null
          id: string
          mois: number | null
          mois_cs: string | null
          nom: string | null
          numero_dossier: string | null
          prenom: string | null
          revoyez_vous: string | null
          sexe: string | null
          telephone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adresse?: string | null
          age_mois?: number | null
          age_texte?: string | null
          age_unite?: string | null
          annee?: number | null
          created_at?: string
          diagnostic?: string | null
          frequence?: string | null
          id?: string
          mois?: number | null
          mois_cs?: string | null
          nom?: string | null
          numero_dossier?: string | null
          prenom?: string | null
          revoyez_vous?: string | null
          sexe?: string | null
          telephone?: string | null
          updated_at?: string
        }
        Update: {
          adresse?: string | null
          age_mois?: number | null
          age_texte?: string | null
          age_unite?: string | null
          annee?: number | null
          created_at?: string
          diagnostic?: string | null
          frequence?: string | null
          id?: string
          mois?: number | null
          mois_cs?: string | null
          nom?: string | null
          numero_dossier?: string | null
          prenom?: string | null
          revoyez_vous?: string | null
          sexe?: string | null
          telephone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      attente_programmation: {
        Row: {
          created_at: string
          created_by: string | null
          diagnostic: string | null
          id: string
          indication: string | null
          note: string | null
          patient_id: string
          programmation_id: string | null
          statut: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          diagnostic?: string | null
          id?: string
          indication?: string | null
          note?: string | null
          patient_id: string
          programmation_id?: string | null
          statut?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          diagnostic?: string | null
          id?: string
          indication?: string | null
          note?: string | null
          patient_id?: string
          programmation_id?: string | null
          statut?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "attente_programmation_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attente_programmation_programmation_id_fkey"
            columns: ["programmation_id"]
            isOneToOne: false
            referencedRelation: "programmation_interventions"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          id: string
          row_id: string | null
          table_name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          id?: string
          row_id?: string | null
          table_name: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          id?: string
          row_id?: string | null
          table_name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      beds: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          label: string
          notes: string | null
          room: string | null
          service: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          label: string
          notes?: string | null
          room?: string | null
          service: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          notes?: string | null
          room?: string | null
          service?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      catalogue_examens: {
        Row: {
          actif: boolean
          categorie: string
          created_at: string
          id: string
          nom: string
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          categorie: string
          created_at?: string
          id?: string
          nom: string
        }
        Update: {
          actif?: boolean
          categorie?: string
          created_at?: string
          id?: string
          nom?: string
        }
        Relationships: []
      }
      consultation_diagnostics: {
        Row: {
          consultation_id: string
          created_at: string
          diagnostic_libre: string | null
          id: string
          pathologie_id: string | null
          type: Database["public"]["Enums"]["diagnostic_type"]
        }
        ComputedFields: never
        Insert: {
          consultation_id: string
          created_at?: string
          diagnostic_libre?: string | null
          id?: string
          pathologie_id?: string | null
          type?: Database["public"]["Enums"]["diagnostic_type"]
        }
        Update: {
          consultation_id?: string
          created_at?: string
          diagnostic_libre?: string | null
          id?: string
          pathologie_id?: string | null
          type?: Database["public"]["Enums"]["diagnostic_type"]
        }
        Relationships: [
          {
            foreignKeyName: "consultation_diagnostics_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultation_diagnostics_pathologie_id_fkey"
            columns: ["pathologie_id"]
            isOneToOne: false
            referencedRelation: "pathologies"
            referencedColumns: ["id"]
          },
        ]
      }
      consultations: {
        Row: {
          conduite_a_tenir: string | null
          created_at: string
          created_by: string | null
          date_consultation: string
          date_deces: string | null
          date_premier_soin: string | null
          date_premiere_consultation: string | null
          date_survenue: string | null
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          diagnostic_principal: string | null
          diagnostic_principal_pathologie_id: string | null
          examen_clinique: string | null
          groupe_diagnostique_id: string | null
          heure_deces: string | null
          id: string
          modifie_le: string | null
          modifie_par: string | null
          motif: string | null
          motif_deces: string | null
          motif_modification: string | null
          patient_id: string
          plaintes: string | null
          poids: number | null
          statut: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conduite_a_tenir?: string | null
          created_at?: string
          created_by?: string | null
          date_consultation?: string
          date_deces?: string | null
          date_premier_soin?: string | null
          date_premiere_consultation?: string | null
          date_survenue?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          diagnostic_principal?: string | null
          diagnostic_principal_pathologie_id?: string | null
          examen_clinique?: string | null
          groupe_diagnostique_id?: string | null
          heure_deces?: string | null
          id?: string
          modifie_le?: string | null
          modifie_par?: string | null
          motif?: string | null
          motif_deces?: string | null
          motif_modification?: string | null
          patient_id: string
          plaintes?: string | null
          poids?: number | null
          statut?: string
          updated_at?: string
        }
        Update: {
          conduite_a_tenir?: string | null
          created_at?: string
          created_by?: string | null
          date_consultation?: string
          date_deces?: string | null
          date_premier_soin?: string | null
          date_premiere_consultation?: string | null
          date_survenue?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          diagnostic_principal?: string | null
          diagnostic_principal_pathologie_id?: string | null
          examen_clinique?: string | null
          groupe_diagnostique_id?: string | null
          heure_deces?: string | null
          id?: string
          modifie_le?: string | null
          modifie_par?: string | null
          motif?: string | null
          motif_deces?: string | null
          motif_modification?: string | null
          patient_id?: string
          plaintes?: string | null
          poids?: number | null
          statut?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultations_diagnostic_principal_pathologie_id_fkey"
            columns: ["diagnostic_principal_pathologie_id"]
            isOneToOne: false
            referencedRelation: "pathologies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultations_groupe_diagnostique_id_fkey"
            columns: ["groupe_diagnostique_id"]
            isOneToOne: false
            referencedRelation: "groupes_diagnostiques"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consultations_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      cro_alias_versions: {
        Row: {
          actor_id: string | null
          alias_id: string
          changed_at: string
          id: string
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          alias_id: string
          changed_at?: string
          id?: string
          snapshot: NonNullable<Json>
        }
        Update: {
          actor_id?: string | null
          alias_id?: string
          changed_at?: string
          id?: string
          snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "cro_alias_versions_alias_id_fkey"
            columns: ["alias_id"]
            isOneToOne: false
            referencedRelation: "cro_reference_aliases"
            referencedColumns: ["id"]
          },
        ]
      }
      cro_reference_aliases: {
        Row: {
          alias: string
          canonical: string
          id: string
          kind: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          alias: string
          canonical: string
          id?: string
          kind: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          alias?: string
          canonical?: string
          id?: string
          kind?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      cro_reference_sources: {
        Row: {
          imported_at: string
          origin: string
          original_data: NonNullable<Json>
          reference_id: string
        }
        ComputedFields: never
        Insert: {
          imported_at?: string
          origin: string
          original_data: NonNullable<Json>
          reference_id: string
        }
        Update: {
          imported_at?: string
          origin?: string
          original_data?: NonNullable<Json>
          reference_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cro_reference_sources_reference_id_fkey"
            columns: ["reference_id"]
            isOneToOne: true
            referencedRelation: "cro_references"
            referencedColumns: ["id"]
          },
        ]
      }
      cro_reference_versions: {
        Row: {
          actor_id: string | null
          changed_at: string
          id: string
          reference_id: string
          snapshot: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          changed_at?: string
          id?: string
          reference_id: string
          snapshot: NonNullable<Json>
          version: number
        }
        Update: {
          actor_id?: string | null
          changed_at?: string
          id?: string
          reference_id?: string
          snapshot?: NonNullable<Json>
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "cro_reference_versions_reference_id_fkey"
            columns: ["reference_id"]
            isOneToOne: false
            referencedRelation: "cro_references"
            referencedColumns: ["id"]
          },
        ]
      }
      cro_references: {
        Row: {
          abord: string
          category: string
          created_at: string
          diagnostic: string
          exploration: string
          extraction_quality: string
          gestes: string
          id: string
          indication: string
          source_key: string
          status: string
          updated_at: string
          validated_at: string | null
          validated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          abord?: string
          category?: string
          created_at?: string
          diagnostic?: string
          exploration?: string
          extraction_quality?: string
          gestes?: string
          id?: string
          indication?: string
          source_key: string
          status?: string
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
          version?: number
        }
        Update: {
          abord?: string
          category?: string
          created_at?: string
          diagnostic?: string
          exploration?: string
          extraction_quality?: string
          gestes?: string
          id?: string
          indication?: string
          source_key?: string
          status?: string
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
          version?: number
        }
        Relationships: []
      }
      diagnostic_synonymes: {
        Row: {
          created_at: string
          created_by: string | null
          groupe_id: string | null
          id: string
          libelle_normalise: string
          note: string | null
          terme: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          groupe_id?: string | null
          id?: string
          libelle_normalise: string
          note?: string | null
          terme: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          groupe_id?: string | null
          id?: string
          libelle_normalise?: string
          note?: string | null
          terme?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnostic_synonymes_groupe_id_fkey"
            columns: ["groupe_id"]
            isOneToOne: false
            referencedRelation: "groupes_diagnostiques"
            referencedColumns: ["id"]
          },
        ]
      }
      dropdown_labels: {
        Row: {
          created_at: string
          created_by: string
          id: string
          label: string
          normalized_label: string
          scope: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string
          id?: string
          label: string
          normalized_label: string
          scope: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          label?: string
          normalized_label?: string
          scope?: string
        }
        Relationships: []
      }
      echange_destinataires: {
        Row: {
          lu_at: string | null
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          lu_at?: string | null
          message_id: string
          user_id: string
        }
        Update: {
          lu_at?: string | null
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "echange_destinataires_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "echange_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      echange_messages: {
        Row: {
          auteur_id: string
          corps: string
          created_at: string
          deleted_at: string | null
          id: string
          parent_id: string | null
          sujet: string | null
        }
        ComputedFields: never
        Insert: {
          auteur_id?: string
          corps?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          parent_id?: string | null
          sujet?: string | null
        }
        Update: {
          auteur_id?: string
          corps?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          parent_id?: string | null
          sujet?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "echange_messages_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "echange_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      echange_pieces_jointes: {
        Row: {
          created_at: string
          id: string
          message_id: string
          mime_type: string | null
          nom: string
          storage_path: string
          taille: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message_id: string
          mime_type?: string | null
          nom: string
          storage_path: string
          taille?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          message_id?: string
          mime_type?: string | null
          nom?: string
          storage_path?: string
          taille?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "echange_pieces_jointes_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "echange_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_files: {
        Row: {
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          exam_id: string
          file_name: string
          file_path: string
          file_type: string | null
          id: string
          patient_id: string
          uploaded_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          exam_id: string
          file_name: string
          file_path: string
          file_type?: string | null
          id?: string
          patient_id: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          exam_id?: string
          file_name?: string
          file_path?: string
          file_type?: string | null
          id?: string
          patient_id?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_files_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "examens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_files_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      examens: {
        Row: {
          created_at: string
          created_by: string | null
          date_examen: string
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          description: string | null
          fichier_mime: string | null
          fichier_nom: string | null
          fichier_path: string | null
          id: string
          patient_id: string
          titre: string
          type: Database["public"]["Enums"]["examen_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          date_examen?: string
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          description?: string | null
          fichier_mime?: string | null
          fichier_nom?: string | null
          fichier_path?: string | null
          id?: string
          patient_id: string
          titre: string
          type?: Database["public"]["Enums"]["examen_type"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          date_examen?: string
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          description?: string | null
          fichier_mime?: string | null
          fichier_nom?: string | null
          fichier_path?: string | null
          id?: string
          patient_id?: string
          titre?: string
          type?: Database["public"]["Enums"]["examen_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "examens_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      formes_pharmaceutiques: {
        Row: {
          created_at: string
          id: string
          libelle: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          libelle: string
        }
        Update: {
          created_at?: string
          id?: string
          libelle?: string
        }
        Relationships: []
      }
      groupes_diagnostiques: {
        Row: {
          created_at: string
          description: string | null
          id: string
          nom: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          nom: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          nom?: string
        }
        Relationships: []
      }
      hospital_surveillance: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          diastolic_bp: number | null
          hospitalisation_id: string
          id: string
          observation_date: string
          observations: string | null
          poids: number | null
          pulse: number | null
          respiratory_rate: number | null
          systolic_bp: number | null
          temperature: number | null
          urine_output: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          diastolic_bp?: number | null
          hospitalisation_id: string
          id?: string
          observation_date?: string
          observations?: string | null
          poids?: number | null
          pulse?: number | null
          respiratory_rate?: number | null
          systolic_bp?: number | null
          temperature?: number | null
          urine_output?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          diastolic_bp?: number | null
          hospitalisation_id?: string
          id?: string
          observation_date?: string
          observations?: string | null
          poids?: number | null
          pulse?: number | null
          respiratory_rate?: number | null
          systolic_bp?: number | null
          temperature?: number | null
          urine_output?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hospital_surveillance_hospitalisation_id_fkey"
            columns: ["hospitalisation_id"]
            isOneToOne: false
            referencedRelation: "hospitalisations"
            referencedColumns: ["id"]
          },
        ]
      }
      hospitalisations: {
        Row: {
          closed_at: string | null
          created_at: string
          created_by: string | null
          date_entree: string
          date_sortie: string | null
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          devenir: Database["public"]["Enums"]["devenir_patient"] | null
          devenir_commentaire: string | null
          diagnostic_entree: string | null
          diagnostic_sortie: string | null
          discharge_date: string | null
          discharge_reason: string | null
          discharge_summary: string | null
          discharge_time: string | null
          discharge_treatment: string | null
          hospitalization_status: string
          id: string
          lit: string | null
          modifie_le: string | null
          modifie_par: string | null
          motif: string | null
          motif_modification: string | null
          numero_dossier_hospitalisation: string | null
          observations: string | null
          patient_id: string
          pending_admission: boolean
          service: string | null
          type_sejour: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          date_entree: string
          date_sortie?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          devenir?: Database["public"]["Enums"]["devenir_patient"] | null
          devenir_commentaire?: string | null
          diagnostic_entree?: string | null
          diagnostic_sortie?: string | null
          discharge_date?: string | null
          discharge_reason?: string | null
          discharge_summary?: string | null
          discharge_time?: string | null
          discharge_treatment?: string | null
          hospitalization_status?: string
          id?: string
          lit?: string | null
          modifie_le?: string | null
          modifie_par?: string | null
          motif?: string | null
          motif_modification?: string | null
          numero_dossier_hospitalisation?: string | null
          observations?: string | null
          patient_id: string
          pending_admission?: boolean
          service?: string | null
          type_sejour?: string
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          date_entree?: string
          date_sortie?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          devenir?: Database["public"]["Enums"]["devenir_patient"] | null
          devenir_commentaire?: string | null
          diagnostic_entree?: string | null
          diagnostic_sortie?: string | null
          discharge_date?: string | null
          discharge_reason?: string | null
          discharge_summary?: string | null
          discharge_time?: string | null
          discharge_treatment?: string | null
          hospitalization_status?: string
          id?: string
          lit?: string | null
          modifie_le?: string | null
          modifie_par?: string | null
          motif?: string | null
          motif_modification?: string | null
          numero_dossier_hospitalisation?: string | null
          observations?: string | null
          patient_id?: string
          pending_admission?: boolean
          service?: string | null
          type_sejour?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hospitalisations_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      intervention_files: {
        Row: {
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          file_name: string
          file_path: string
          file_type: string | null
          id: string
          intervention_id: string
          patient_id: string
          uploaded_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          file_name: string
          file_path: string
          file_type?: string | null
          id?: string
          intervention_id: string
          patient_id: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          file_name?: string
          file_path?: string
          file_type?: string | null
          id?: string
          intervention_id?: string
          patient_id?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "intervention_files_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intervention_files_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      interventions: {
        Row: {
          aide_operatoire: string | null
          anesthesiste: string | null
          chirurgien: string | null
          complications: string | null
          compte_rendu: string | null
          created_at: string
          created_by: string | null
          date_operatoire: string
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          diagnostic_postop: string | null
          diagnostic_preop: string | null
          evolution: Database["public"]["Enums"]["evolution_postop"] | null
          hospitalisation_id: string | null
          id: string
          observation_postop: string | null
          patient_id: string
          temps_groupe_id: string | null
          temps_numero: number
          type_anesthesie: string | null
          type_intervention: string | null
          updated_at: string
          urgence: boolean
        }
        ComputedFields: never
        Insert: {
          aide_operatoire?: string | null
          anesthesiste?: string | null
          chirurgien?: string | null
          complications?: string | null
          compte_rendu?: string | null
          created_at?: string
          created_by?: string | null
          date_operatoire: string
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          diagnostic_postop?: string | null
          diagnostic_preop?: string | null
          evolution?: Database["public"]["Enums"]["evolution_postop"] | null
          hospitalisation_id?: string | null
          id?: string
          observation_postop?: string | null
          patient_id: string
          temps_groupe_id?: string | null
          temps_numero?: number
          type_anesthesie?: string | null
          type_intervention?: string | null
          updated_at?: string
          urgence?: boolean
        }
        Update: {
          aide_operatoire?: string | null
          anesthesiste?: string | null
          chirurgien?: string | null
          complications?: string | null
          compte_rendu?: string | null
          created_at?: string
          created_by?: string | null
          date_operatoire?: string
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          diagnostic_postop?: string | null
          diagnostic_preop?: string | null
          evolution?: Database["public"]["Enums"]["evolution_postop"] | null
          hospitalisation_id?: string | null
          id?: string
          observation_postop?: string | null
          patient_id?: string
          temps_groupe_id?: string | null
          temps_numero?: number
          type_anesthesie?: string | null
          type_intervention?: string | null
          updated_at?: string
          urgence?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "interventions_hospitalisation_id_fkey"
            columns: ["hospitalisation_id"]
            isOneToOne: false
            referencedRelation: "hospitalisations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interventions_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      lab_references: {
        Row: {
          actif: boolean
          age_max_jours: number
          age_min_jours: number
          borne_basse: number | null
          borne_haute: number | null
          created_at: string
          critique_basse: number | null
          critique_haute: number | null
          examen: string
          explication_basse: string | null
          explication_haute: string | null
          id: string
          sexe: string
          synonymes: string[]
          unite: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          age_max_jours?: number
          age_min_jours?: number
          borne_basse?: number | null
          borne_haute?: number | null
          created_at?: string
          critique_basse?: number | null
          critique_haute?: number | null
          examen: string
          explication_basse?: string | null
          explication_haute?: string | null
          id?: string
          sexe?: string
          synonymes?: string[]
          unite?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          actif?: boolean
          age_max_jours?: number
          age_min_jours?: number
          borne_basse?: number | null
          borne_haute?: number | null
          created_at?: string
          critique_basse?: number | null
          critique_haute?: number | null
          examen?: string
          explication_basse?: string | null
          explication_haute?: string | null
          id?: string
          sexe?: string
          synonymes?: string[]
          unite?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      medicaments_catalogue: {
        Row: {
          created_at: string
          created_by: string | null
          dose_max: number | null
          dose_min: number | null
          dose_norme: number | null
          id: string
          nom: string
          prestation: string | null
          prises_par_jour: number
          unite: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          dose_max?: number | null
          dose_min?: number | null
          dose_norme?: number | null
          id?: string
          nom: string
          prestation?: string | null
          prises_par_jour?: number
          unite?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          dose_max?: number | null
          dose_min?: number | null
          dose_norme?: number | null
          id?: string
          nom?: string
          prestation?: string | null
          prises_par_jour?: number
          unite?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      noms_avant_majuscules: {
        Row: {
          nom: string | null
          prenom: string | null
          row_id: string
          saved_at: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          nom?: string | null
          prenom?: string | null
          row_id: string
          saved_at?: string
          table_name: string
        }
        Update: {
          nom?: string | null
          prenom?: string | null
          row_id?: string
          saved_at?: string
          table_name?: string
        }
        Relationships: []
      }
      operative_reports: {
        Row: {
          abord: string | null
          anesthetist: string | null
          assistants: string | null
          complications: string | null
          conclusion: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          drains: string | null
          exploration: string | null
          gestes: string | null
          id: string
          incidents: string | null
          indication: string | null
          installation: string | null
          intervention_id: string
          operative_description: string | null
          patient_id: string
          postoperative_diagnosis: string | null
          postoperative_instructions: string | null
          prelevement_anapath: boolean
          prelevement_anapath_details: string | null
          prelevement_bacterio: boolean
          prelevement_bacterio_details: string | null
          preoperative_diagnosis: string | null
          procedure_type: string | null
          report_date: string
          signature: string | null
          specimens: string | null
          spo: string | null
          surgeon: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          abord?: string | null
          anesthetist?: string | null
          assistants?: string | null
          complications?: string | null
          conclusion?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          drains?: string | null
          exploration?: string | null
          gestes?: string | null
          id?: string
          incidents?: string | null
          indication?: string | null
          installation?: string | null
          intervention_id: string
          operative_description?: string | null
          patient_id: string
          postoperative_diagnosis?: string | null
          postoperative_instructions?: string | null
          prelevement_anapath?: boolean
          prelevement_anapath_details?: string | null
          prelevement_bacterio?: boolean
          prelevement_bacterio_details?: string | null
          preoperative_diagnosis?: string | null
          procedure_type?: string | null
          report_date?: string
          signature?: string | null
          specimens?: string | null
          spo?: string | null
          surgeon?: string | null
          updated_at?: string
        }
        Update: {
          abord?: string | null
          anesthetist?: string | null
          assistants?: string | null
          complications?: string | null
          conclusion?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          drains?: string | null
          exploration?: string | null
          gestes?: string | null
          id?: string
          incidents?: string | null
          indication?: string | null
          installation?: string | null
          intervention_id?: string
          operative_description?: string | null
          patient_id?: string
          postoperative_diagnosis?: string | null
          postoperative_instructions?: string | null
          prelevement_anapath?: boolean
          prelevement_anapath_details?: string | null
          prelevement_bacterio?: boolean
          prelevement_bacterio_details?: string | null
          preoperative_diagnosis?: string | null
          procedure_type?: string | null
          report_date?: string
          signature?: string | null
          specimens?: string | null
          spo?: string | null
          surgeon?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "operative_reports_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operative_reports_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      password_change_notices: {
        Row: {
          changed_at: string
          email: string | null
          id: string
          seen_at: string | null
          seen_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          email?: string | null
          id?: string
          seen_at?: string | null
          seen_by?: string | null
          user_id: string
        }
        Update: {
          changed_at?: string
          email?: string | null
          id?: string
          seen_at?: string | null
          seen_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      password_reset_requests: {
        Row: {
          created_at: string
          email: string
          id: string
          proposed_secret: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          proposed_secret?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          proposed_secret?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      pathologies: {
        Row: {
          created_at: string
          description: string | null
          groupe_id: string | null
          id: string
          nom: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          groupe_id?: string | null
          id?: string
          nom: string
        }
        Update: {
          created_at?: string
          description?: string | null
          groupe_id?: string | null
          id?: string
          nom?: string
        }
        Relationships: [
          {
            foreignKeyName: "pathologies_groupe_id_fkey"
            columns: ["groupe_id"]
            isOneToOne: false
            referencedRelation: "groupes_diagnostiques"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_consignes: {
        Row: {
          actions: Json | null
          auteur_nom: string | null
          contenu: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          done_at: string | null
          done_by: string | null
          done_nom: string | null
          echeance: string | null
          hospitalisation_id: string | null
          id: string
          lit: string | null
          patient_id: string
          priorite: string
          service: string | null
          statut: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actions?: Json | null
          auteur_nom?: string | null
          contenu: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          done_at?: string | null
          done_by?: string | null
          done_nom?: string | null
          echeance?: string | null
          hospitalisation_id?: string | null
          id?: string
          lit?: string | null
          patient_id: string
          priorite?: string
          service?: string | null
          statut?: string
          type?: string
          updated_at?: string
        }
        Update: {
          actions?: Json | null
          auteur_nom?: string | null
          contenu?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          done_at?: string | null
          done_by?: string | null
          done_nom?: string | null
          echeance?: string | null
          hospitalisation_id?: string | null
          id?: string
          lit?: string | null
          patient_id?: string
          priorite?: string
          service?: string | null
          statut?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_consignes_hospitalisation_id_fkey"
            columns: ["hospitalisation_id"]
            isOneToOne: false
            referencedRelation: "hospitalisations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "patient_consignes_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patient_document_types: {
        Row: {
          categorie: string
          created_at: string
          id: string
          libelle: string
        }
        ComputedFields: never
        Insert: {
          categorie: string
          created_at?: string
          id?: string
          libelle: string
        }
        Update: {
          categorie?: string
          created_at?: string
          id?: string
          libelle?: string
        }
        Relationships: []
      }
      patient_documents: {
        Row: {
          categorie: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          description: string | null
          id: string
          mime_type: string | null
          patient_id: string
          storage_path: string
          taille: number | null
          titre: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          categorie: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          description?: string | null
          id?: string
          mime_type?: string | null
          patient_id: string
          storage_path: string
          taille?: number | null
          titre?: string | null
          type: string
        }
        Update: {
          categorie?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          description?: string | null
          id?: string
          mime_type?: string | null
          patient_id?: string
          storage_path?: string
          taille?: number | null
          titre?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "patient_documents_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      patients: {
        Row: {
          adresse: string | null
          ancien_numero_dossier: string | null
          atcd_allergiques: string | null
          atcd_chirurgicaux: string | null
          atcd_familiaux_autres: string | null
          atcd_familiaux_hereditaires: string | null
          atcd_familiaux_malformations: string | null
          atcd_medicamenteux: string | null
          atcd_medicaux: string | null
          couverture_medicale: string | null
          created_at: string
          created_by: string | null
          date_enregistrement: string
          date_naissance: string | null
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          devenir: Database["public"]["Enums"]["devenir_patient"] | null
          devenir_commentaire: string | null
          devenir_date: string | null
          id: string
          nom: string
          numero_dossier: string
          personne_a_contacter: string | null
          prenom: string
          resume_medical: string | null
          resume_medical_maj_le: string | null
          resume_medical_par: string | null
          sexe: Database["public"]["Enums"]["sexe_type"]
          structure_adresse: string | null
          structure_nom: string | null
          structure_reference:
            | Database["public"]["Enums"]["structure_reference"]
            | null
          structure_telephone: string | null
          telephone_parent: string | null
          telephone_urgence: string | null
          tranche_age: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adresse?: string | null
          ancien_numero_dossier?: string | null
          atcd_allergiques?: string | null
          atcd_chirurgicaux?: string | null
          atcd_familiaux_autres?: string | null
          atcd_familiaux_hereditaires?: string | null
          atcd_familiaux_malformations?: string | null
          atcd_medicamenteux?: string | null
          atcd_medicaux?: string | null
          couverture_medicale?: string | null
          created_at?: string
          created_by?: string | null
          date_enregistrement?: string
          date_naissance?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          devenir?: Database["public"]["Enums"]["devenir_patient"] | null
          devenir_commentaire?: string | null
          devenir_date?: string | null
          id?: string
          nom: string
          numero_dossier?: string
          personne_a_contacter?: string | null
          prenom: string
          resume_medical?: string | null
          resume_medical_maj_le?: string | null
          resume_medical_par?: string | null
          sexe: Database["public"]["Enums"]["sexe_type"]
          structure_adresse?: string | null
          structure_nom?: string | null
          structure_reference?:
            | Database["public"]["Enums"]["structure_reference"]
            | null
          structure_telephone?: string | null
          telephone_parent?: string | null
          telephone_urgence?: string | null
          tranche_age?: string | null
          updated_at?: string
        }
        Update: {
          adresse?: string | null
          ancien_numero_dossier?: string | null
          atcd_allergiques?: string | null
          atcd_chirurgicaux?: string | null
          atcd_familiaux_autres?: string | null
          atcd_familiaux_hereditaires?: string | null
          atcd_familiaux_malformations?: string | null
          atcd_medicamenteux?: string | null
          atcd_medicaux?: string | null
          couverture_medicale?: string | null
          created_at?: string
          created_by?: string | null
          date_enregistrement?: string
          date_naissance?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          devenir?: Database["public"]["Enums"]["devenir_patient"] | null
          devenir_commentaire?: string | null
          devenir_date?: string | null
          id?: string
          nom?: string
          numero_dossier?: string
          personne_a_contacter?: string | null
          prenom?: string
          resume_medical?: string | null
          resume_medical_maj_le?: string | null
          resume_medical_par?: string | null
          sexe?: Database["public"]["Enums"]["sexe_type"]
          structure_adresse?: string | null
          structure_nom?: string | null
          structure_reference?:
            | Database["public"]["Enums"]["structure_reference"]
            | null
          structure_telephone?: string | null
          telephone_parent?: string | null
          telephone_urgence?: string | null
          tranche_age?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      patients_noms_avant_majuscules: {
        Row: {
          nom: string | null
          patient_id: string
          prenom: string | null
          saved_at: string
        }
        ComputedFields: never
        Insert: {
          nom?: string | null
          patient_id: string
          prenom?: string | null
          saved_at?: string
        }
        Update: {
          nom?: string | null
          patient_id?: string
          prenom?: string | null
          saved_at?: string
        }
        Relationships: []
      }
      permission_templates: {
        Row: {
          id: string
          kind: string
          permissions: NonNullable<Json>
          template_key: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind: string
          permissions?: NonNullable<Json>
          template_key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: string
          kind?: string
          permissions?: NonNullable<Json>
          template_key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      postes: {
        Row: {
          actif: boolean
          code: string
          created_at: string
          description: string | null
          gere_calendrier: boolean
          gere_fiches_rh: boolean
          gere_mots_de_passe: boolean
          id: string
          libelle: string
          ordre: number
          permissions: NonNullable<Json>
          roles: Database["public"]["Enums"]["app_role"][]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          code: string
          created_at?: string
          description?: string | null
          gere_calendrier?: boolean
          gere_fiches_rh?: boolean
          gere_mots_de_passe?: boolean
          id?: string
          libelle: string
          ordre?: number
          permissions?: NonNullable<Json>
          roles?: Database["public"]["Enums"]["app_role"][]
          updated_at?: string
        }
        Update: {
          actif?: boolean
          code?: string
          created_at?: string
          description?: string | null
          gere_calendrier?: boolean
          gere_fiches_rh?: boolean
          gere_mots_de_passe?: boolean
          id?: string
          libelle?: string
          ordre?: number
          permissions?: NonNullable<Json>
          roles?: Database["public"]["Enums"]["app_role"][]
          updated_at?: string
        }
        Relationships: []
      }
      prescriptions: {
        Row: {
          anesthesiste_vpa: string | null
          consultation_id: string | null
          created_at: string
          created_by: string | null
          date_prescription: string
          date_vpa: string | null
          decision_vpa: string | null
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          diagnostic_principal: string | null
          examens: string[]
          hospitalisation_id: string | null
          id: string
          notes: string | null
          numero_vpa: string | null
          patient_id: string
          prescripteur_nom: string | null
          type: string
          updated_at: string
          vpa_id: string | null
        }
        ComputedFields: never
        Insert: {
          anesthesiste_vpa?: string | null
          consultation_id?: string | null
          created_at?: string
          created_by?: string | null
          date_prescription?: string
          date_vpa?: string | null
          decision_vpa?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          diagnostic_principal?: string | null
          examens?: string[]
          hospitalisation_id?: string | null
          id?: string
          notes?: string | null
          numero_vpa?: string | null
          patient_id: string
          prescripteur_nom?: string | null
          type: string
          updated_at?: string
          vpa_id?: string | null
        }
        Update: {
          anesthesiste_vpa?: string | null
          consultation_id?: string | null
          created_at?: string
          created_by?: string | null
          date_prescription?: string
          date_vpa?: string | null
          decision_vpa?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          diagnostic_principal?: string | null
          examens?: string[]
          hospitalisation_id?: string | null
          id?: string
          notes?: string | null
          numero_vpa?: string | null
          patient_id?: string
          prescripteur_nom?: string | null
          type?: string
          updated_at?: string
          vpa_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "prescriptions_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescriptions_hospitalisation_id_fkey"
            columns: ["hospitalisation_id"]
            isOneToOne: false
            referencedRelation: "hospitalisations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescriptions_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prescriptions_vpa_id_fkey"
            columns: ["vpa_id"]
            isOneToOne: false
            referencedRelation: "vpa_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          deactivated_at: string | null
          email: string | null
          id: string
          is_active: boolean
          last_login_at: string | null
          last_session_seconds: number | null
          nom: string | null
          poste: string | null
          prenom: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deactivated_at?: string | null
          email?: string | null
          id: string
          is_active?: boolean
          last_login_at?: string | null
          last_session_seconds?: number | null
          nom?: string | null
          poste?: string | null
          prenom?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          deactivated_at?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          last_session_seconds?: number | null
          nom?: string | null
          poste?: string | null
          prenom?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      programmation_interventions: {
        Row: {
          chirurgien: string | null
          commentaire: string | null
          created_at: string
          created_by: string | null
          date_prevue: string
          date_vpa: string | null
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          diagnostic: string | null
          express: boolean
          heure_prevue: string | null
          id: string
          indication: string | null
          intervention_id: string | null
          note: string | null
          numero_vpa: number | null
          numero_vpa_texte: string | null
          patient_id: string
          responsable_vpa: string | null
          salle: string | null
          statut: Database["public"]["Enums"]["prog_statut"]
          type_intervention: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chirurgien?: string | null
          commentaire?: string | null
          created_at?: string
          created_by?: string | null
          date_prevue: string
          date_vpa?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          diagnostic?: string | null
          express?: boolean
          heure_prevue?: string | null
          id?: string
          indication?: string | null
          intervention_id?: string | null
          note?: string | null
          numero_vpa?: number | null
          numero_vpa_texte?: string | null
          patient_id: string
          responsable_vpa?: string | null
          salle?: string | null
          statut?: Database["public"]["Enums"]["prog_statut"]
          type_intervention: string
          updated_at?: string
        }
        Update: {
          chirurgien?: string | null
          commentaire?: string | null
          created_at?: string
          created_by?: string | null
          date_prevue?: string
          date_vpa?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          diagnostic?: string | null
          express?: boolean
          heure_prevue?: string | null
          id?: string
          indication?: string | null
          intervention_id?: string | null
          note?: string | null
          numero_vpa?: number | null
          numero_vpa_texte?: string | null
          patient_id?: string
          responsable_vpa?: string | null
          salle?: string | null
          statut?: Database["public"]["Enums"]["prog_statut"]
          type_intervention?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "programmation_interventions_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "programmation_interventions_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      regions_anatomiques: {
        Row: {
          created_at: string
          id: string
          nom: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nom: string
        }
        Update: {
          created_at?: string
          id?: string
          nom?: string
        }
        Relationships: []
      }
      rendez_vous: {
        Row: {
          commentaire: string | null
          created_at: string
          created_by: string | null
          date_rdv: string
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          heure_rdv: string | null
          id: string
          motif: string | null
          patient_id: string
          sous_motif: string | null
          statut: Database["public"]["Enums"]["rdv_statut"]
          type: Database["public"]["Enums"]["rdv_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commentaire?: string | null
          created_at?: string
          created_by?: string | null
          date_rdv: string
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          heure_rdv?: string | null
          id?: string
          motif?: string | null
          patient_id: string
          sous_motif?: string | null
          statut?: Database["public"]["Enums"]["rdv_statut"]
          type?: Database["public"]["Enums"]["rdv_type"]
          updated_at?: string
        }
        Update: {
          commentaire?: string | null
          created_at?: string
          created_by?: string | null
          date_rdv?: string
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          heure_rdv?: string | null
          id?: string
          motif?: string | null
          patient_id?: string
          sous_motif?: string | null
          statut?: Database["public"]["Enums"]["rdv_statut"]
          type?: Database["public"]["Enums"]["rdv_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rendez_vous_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_absences: {
        Row: {
          agent_id: string
          created_at: string
          created_by: string | null
          date_debut: string
          date_fin: string
          duree_minutes: number | null
          id: string
          motif: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          created_at?: string
          created_by?: string | null
          date_debut: string
          date_fin: string
          duree_minutes?: number | null
          id?: string
          motif?: string | null
          type: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          created_by?: string | null
          date_debut?: string
          date_fin?: string
          duree_minutes?: number | null
          id?: string
          motif?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_absences_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "rh_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_agents: {
        Row: {
          actif: boolean
          created_at: string
          created_by: string | null
          fonction: string
          id: string
          nom: string
          poste: string
          prenom: string
          sexe: string | null
          telephone: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          actif?: boolean
          created_at?: string
          created_by?: string | null
          fonction?: string
          id?: string
          nom: string
          poste?: string
          prenom: string
          sexe?: string | null
          telephone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          actif?: boolean
          created_at?: string
          created_by?: string | null
          fonction?: string
          id?: string
          nom?: string
          poste?: string
          prenom?: string
          sexe?: string | null
          telephone?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      rh_documents: {
        Row: {
          agent_id: string
          created_at: string
          created_by: string | null
          id: string
          mime_type: string | null
          storage_path: string
          titre: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          mime_type?: string | null
          storage_path: string
          titre: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          mime_type?: string | null
          storage_path?: string
          titre?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_documents_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "rh_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_garde_archives: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          libelle: string
          mois: string
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          libelle?: string
          mois: string
          snapshot: NonNullable<Json>
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          libelle?: string
          mois?: string
          snapshot?: NonNullable<Json>
        }
        Relationships: []
      }
      rh_gardes: {
        Row: {
          agent_id: string
          created_at: string
          created_by: string | null
          creneau: string
          date_garde: string
          id: string
          motif: string | null
          statut: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          created_at?: string
          created_by?: string | null
          creneau: string
          date_garde: string
          id?: string
          motif?: string | null
          statut?: string
        }
        Update: {
          agent_id?: string
          created_at?: string
          created_by?: string | null
          creneau?: string
          date_garde?: string
          id?: string
          motif?: string | null
          statut?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_gardes_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "rh_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_jours_speciaux: {
        Row: {
          created_at: string
          created_by: string | null
          date_jour: string
          id: string
          libelle: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          date_jour: string
          id?: string
          libelle?: string
          type: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          date_jour?: string
          id?: string
          libelle?: string
          type?: string
        }
        Relationships: []
      }
      rh_mouvements: {
        Row: {
          agent_id: string
          ancien_poste: string | null
          created_at: string
          created_by: string | null
          date_effet: string
          id: string
          motif: string | null
          nouveau_poste: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          ancien_poste?: string | null
          created_at?: string
          created_by?: string | null
          date_effet?: string
          id?: string
          motif?: string | null
          nouveau_poste: string
        }
        Update: {
          agent_id?: string
          ancien_poste?: string | null
          created_at?: string
          created_by?: string | null
          date_effet?: string
          id?: string
          motif?: string | null
          nouveau_poste?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_mouvements_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "rh_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      rh_notations: {
        Row: {
          agent_id: string
          appreciation: string | null
          created_at: string
          created_by: string | null
          id: string
          note: number
          periode: string
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          appreciation?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          note: number
          periode: string
        }
        Update: {
          agent_id?: string
          appreciation?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          note?: number
          periode?: string
        }
        Relationships: [
          {
            foreignKeyName: "rh_notations_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "rh_agents"
            referencedColumns: ["id"]
          },
        ]
      }
      specialty_prescriptions: {
        Row: {
          consultation_id: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          details: NonNullable<Json>
          diagnostic: string | null
          frequency: string | null
          hospitalisation_id: string | null
          id: string
          indication: string | null
          instructions: string | null
          intervention_type: string | null
          kind: string
          observations: string | null
          patient_id: string
          prescribing_doctor: string | null
          prescription_date: string
          realization_date: string | null
          segment: string | null
          sessions_count: number | null
          site: string | null
          type_prescription: string | null
          updated_at: string
          vpa_id: string | null
        }
        ComputedFields: never
        Insert: {
          consultation_id?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          details?: NonNullable<Json>
          diagnostic?: string | null
          frequency?: string | null
          hospitalisation_id?: string | null
          id?: string
          indication?: string | null
          instructions?: string | null
          intervention_type?: string | null
          kind: string
          observations?: string | null
          patient_id: string
          prescribing_doctor?: string | null
          prescription_date?: string
          realization_date?: string | null
          segment?: string | null
          sessions_count?: number | null
          site?: string | null
          type_prescription?: string | null
          updated_at?: string
          vpa_id?: string | null
        }
        Update: {
          consultation_id?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          details?: NonNullable<Json>
          diagnostic?: string | null
          frequency?: string | null
          hospitalisation_id?: string | null
          id?: string
          indication?: string | null
          instructions?: string | null
          intervention_type?: string | null
          kind?: string
          observations?: string | null
          patient_id?: string
          prescribing_doctor?: string | null
          prescription_date?: string
          realization_date?: string | null
          segment?: string | null
          sessions_count?: number | null
          site?: string | null
          type_prescription?: string | null
          updated_at?: string
          vpa_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "specialty_prescriptions_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "specialty_prescriptions_hospitalisation_id_fkey"
            columns: ["hospitalisation_id"]
            isOneToOne: false
            referencedRelation: "hospitalisations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "specialty_prescriptions_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "specialty_prescriptions_vpa_id_fkey"
            columns: ["vpa_id"]
            isOneToOne: false
            referencedRelation: "vpa_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      traitement_executions: {
        Row: {
          created_at: string
          done_at: string | null
          done_by: string | null
          executant_nom: string | null
          id: string
          motif_retard: string | null
          observation: string | null
          rattrapage_de: string | null
          regularise_le: string | null
          regularise_par: string | null
          scheduled_at: string
          statut: string
          traitement_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done_at?: string | null
          done_by?: string | null
          executant_nom?: string | null
          id?: string
          motif_retard?: string | null
          observation?: string | null
          rattrapage_de?: string | null
          regularise_le?: string | null
          regularise_par?: string | null
          scheduled_at: string
          statut?: string
          traitement_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          done_at?: string | null
          done_by?: string | null
          executant_nom?: string | null
          id?: string
          motif_retard?: string | null
          observation?: string | null
          rattrapage_de?: string | null
          regularise_le?: string | null
          regularise_par?: string | null
          scheduled_at?: string
          statut?: string
          traitement_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "traitement_executions_traitement_id_fkey"
            columns: ["traitement_id"]
            isOneToOne: false
            referencedRelation: "traitements"
            referencedColumns: ["id"]
          },
        ]
      }
      traitements: {
        Row: {
          acte_id: string | null
          consultation_id: string | null
          created_at: string
          cree_par: string | null
          debut_at: string
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          dosage_unite: string | null
          dosage_valeur: number | null
          dose_calculee: number | null
          dose_par_kg: number | null
          duree_jours: number | null
          forme_id: string | null
          frequence_heures: number | null
          frequence_unite: string | null
          frequence_valeur: number | null
          hospitalisation_id: string | null
          id: string
          instructions: string | null
          medicament: string | null
          nombre_prises: number | null
          ordonnance_id: string | null
          patient_id: string
          perfusion_ajouts: NonNullable<Json>
          perfusion_debit_gouttes_min: number | null
          perfusion_duree_minutes: number | null
          perfusion_volume_ml: number | null
          poids_prescription: number | null
          posologie: string | null
          prescripteur_nom: string | null
          prescription_lines: Json | null
          presentation: string | null
          quantite_achat: number | null
          relais_oral: Json | null
          relais_statut: string
          retard_unite: string
          retard_valeur: number
          rythme_prescription: Json | null
          suspended_at: string | null
          suspended_by: string | null
          suspension_reason: string | null
          traitement_parent_id: string | null
          type: string
          updated_at: string
          voie_id: string | null
          vpa_id: string | null
        }
        ComputedFields: never
        Insert: {
          acte_id?: string | null
          consultation_id?: string | null
          created_at?: string
          cree_par?: string | null
          debut_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          dosage_unite?: string | null
          dosage_valeur?: number | null
          dose_calculee?: number | null
          dose_par_kg?: number | null
          duree_jours?: number | null
          forme_id?: string | null
          frequence_heures?: number | null
          frequence_unite?: string | null
          frequence_valeur?: number | null
          hospitalisation_id?: string | null
          id?: string
          instructions?: string | null
          medicament?: string | null
          nombre_prises?: number | null
          ordonnance_id?: string | null
          patient_id: string
          perfusion_ajouts?: NonNullable<Json>
          perfusion_debit_gouttes_min?: number | null
          perfusion_duree_minutes?: number | null
          perfusion_volume_ml?: number | null
          poids_prescription?: number | null
          posologie?: string | null
          prescripteur_nom?: string | null
          prescription_lines?: Json | null
          presentation?: string | null
          quantite_achat?: number | null
          relais_oral?: Json | null
          relais_statut?: string
          retard_unite?: string
          retard_valeur?: number
          rythme_prescription?: Json | null
          suspended_at?: string | null
          suspended_by?: string | null
          suspension_reason?: string | null
          traitement_parent_id?: string | null
          type: string
          updated_at?: string
          voie_id?: string | null
          vpa_id?: string | null
        }
        Update: {
          acte_id?: string | null
          consultation_id?: string | null
          created_at?: string
          cree_par?: string | null
          debut_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          dosage_unite?: string | null
          dosage_valeur?: number | null
          dose_calculee?: number | null
          dose_par_kg?: number | null
          duree_jours?: number | null
          forme_id?: string | null
          frequence_heures?: number | null
          frequence_unite?: string | null
          frequence_valeur?: number | null
          hospitalisation_id?: string | null
          id?: string
          instructions?: string | null
          medicament?: string | null
          nombre_prises?: number | null
          ordonnance_id?: string | null
          patient_id?: string
          perfusion_ajouts?: NonNullable<Json>
          perfusion_debit_gouttes_min?: number | null
          perfusion_duree_minutes?: number | null
          perfusion_volume_ml?: number | null
          poids_prescription?: number | null
          posologie?: string | null
          prescripteur_nom?: string | null
          prescription_lines?: Json | null
          presentation?: string | null
          quantite_achat?: number | null
          relais_oral?: Json | null
          relais_statut?: string
          retard_unite?: string
          retard_valeur?: number
          rythme_prescription?: Json | null
          suspended_at?: string | null
          suspended_by?: string | null
          suspension_reason?: string | null
          traitement_parent_id?: string | null
          type?: string
          updated_at?: string
          voie_id?: string | null
          vpa_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "traitements_acte_id_fkey"
            columns: ["acte_id"]
            isOneToOne: false
            referencedRelation: "actes_infirmiers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "traitements_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "traitements_forme_id_fkey"
            columns: ["forme_id"]
            isOneToOne: false
            referencedRelation: "formes_pharmaceutiques"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "traitements_hospitalisation_id_fkey"
            columns: ["hospitalisation_id"]
            isOneToOne: false
            referencedRelation: "hospitalisations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "traitements_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "traitements_traitement_parent_id_fkey"
            columns: ["traitement_parent_id"]
            isOneToOne: false
            referencedRelation: "traitements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "traitements_voie_id_fkey"
            columns: ["voie_id"]
            isOneToOne: false
            referencedRelation: "voies_administration"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "traitements_vpa_id_fkey"
            columns: ["vpa_id"]
            isOneToOne: false
            referencedRelation: "vpa_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      types_interventions: {
        Row: {
          created_at: string
          id: string
          nom: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nom: string
        }
        Update: {
          created_at?: string
          id?: string
          nom?: string
        }
        Relationships: []
      }
      user_feature_permissions: {
        Row: {
          access: string
          feature_key: string
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access: string
          feature_key: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          access?: string
          feature_key?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_postes: {
        Row: {
          created_at: string
          poste_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          poste_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          poste_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_postes_poste_id_fkey"
            columns: ["poste_id"]
            isOneToOne: false
            referencedRelation: "postes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_postes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_sessions: {
        Row: {
          created_at: string
          duration_seconds: number | null
          id: string
          last_seen_at: string
          login_at: string
          logout_at: string | null
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_seconds?: number | null
          id?: string
          last_seen_at?: string
          login_at?: string
          logout_at?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          duration_seconds?: number | null
          id?: string
          last_seen_at?: string
          login_at?: string
          logout_at?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      voies_administration: {
        Row: {
          created_at: string
          id: string
          libelle: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          libelle: string
        }
        Update: {
          created_at?: string
          id?: string
          libelle?: string
        }
        Relationships: []
      }
      vpa_exam_items: {
        Row: {
          code: string
          created_at: string
          date_realisation: string | null
          demande: boolean
          fichier_url: string | null
          id: string
          libelle: string
          observation: string | null
          resultat_disponible: boolean
          updated_at: string
          vpa_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          date_realisation?: string | null
          demande?: boolean
          fichier_url?: string | null
          id?: string
          libelle: string
          observation?: string | null
          resultat_disponible?: boolean
          updated_at?: string
          vpa_id: string
        }
        Update: {
          code?: string
          created_at?: string
          date_realisation?: string | null
          demande?: boolean
          fichier_url?: string | null
          id?: string
          libelle?: string
          observation?: string | null
          resultat_disponible?: boolean
          updated_at?: string
          vpa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vpa_exam_items_vpa_id_fkey"
            columns: ["vpa_id"]
            isOneToOne: false
            referencedRelation: "vpa_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      vpa_history: {
        Row: {
          acteur_id: string | null
          action: string
          created_at: string
          details: Json | null
          id: string
          vpa_id: string
        }
        ComputedFields: never
        Insert: {
          acteur_id?: string | null
          action: string
          created_at?: string
          details?: Json | null
          id?: string
          vpa_id: string
        }
        Update: {
          acteur_id?: string | null
          action?: string
          created_at?: string
          details?: Json | null
          id?: string
          vpa_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vpa_history_vpa_id_fkey"
            columns: ["vpa_id"]
            isOneToOne: false
            referencedRelation: "vpa_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      vpa_motif_categories: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          label: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          label: string
          updated_at?: string
          value: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          label?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      vpa_plan_generale_options: {
        Row: {
          created_at: string
          label: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          label: string
          value: string
        }
        Update: {
          created_at?: string
          label?: string
          value?: string
        }
        Relationships: []
      }
      vpa_plan_locoregionale_options: {
        Row: {
          created_at: string
          label: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          label: string
          value: string
        }
        Update: {
          created_at?: string
          label?: string
          value?: string
        }
        Relationships: []
      }
      vpa_requests: {
        Row: {
          admission_soins_intensifs: boolean | null
          allergies: string | null
          allergies_precision: string | null
          anesthesiste_id: string | null
          anesthesiste_nom: string | null
          antibioprophylaxie: string | null
          antibiotherapie: string | null
          appareil_circulatoire: string | null
          appareil_digestif: string | null
          appareil_respiratoire: string | null
          appareil_urinaire: string | null
          asa: string | null
          asthme: boolean | null
          atcd_affection_renale: string | null
          atcd_anesthesiques: string | null
          atcd_autres: string | null
          atcd_chimiotherapie: string | null
          atcd_chirurgicaux: string | null
          atcd_grossesse: string | null
          atcd_medicaux: string | null
          atcd_phlebite: string | null
          atcd_transfusion: string | null
          autres_pathologies: string | null
          besoin_produits_sanguins: boolean | null
          besoin_reanimation_postop: boolean | null
          bouche: string | null
          cardiopathie: boolean | null
          chirurgien_id: string | null
          colonne_vertebrale: string | null
          consultation_id: string | null
          consulte_par_chirurgien_le: string | null
          created_at: string
          created_by: string | null
          date_demande_examens: string | null
          date_entree_hospitalisation: string | null
          date_fiche: string | null
          date_intervention_souhaitee: string | null
          date_realisation_vpa: string | null
          date_resultats_examens: string | null
          date_validation_vpa: string | null
          decision: string | null
          deleted_at: string | null
          deleted_by: string | null
          deletion_reason: string | null
          dentition: string | null
          dents: string | null
          diabete: boolean | null
          diagnostic: string | null
          diagnostic_intervention: string | null
          drepanocytose: boolean | null
          endocrines: string | null
          epilepsie: boolean | null
          etat_general: string | null
          etat_general_tags: string[] | null
          exam_cardio: string | null
          exam_neuro: string | null
          exam_respi: string | null
          frequence_cardiaque: number | null
          frequence_respiratoire: number | null
          groupe_sanguin: string | null
          heure_dernier_liquide: string | null
          heure_dernier_solide: string | null
          id: string
          intervention_prevue: string | null
          intubation_difficile: boolean | null
          jeune_conforme: boolean | null
          lab_albumine: string | null
          lab_autres: NonNullable<Json>
          lab_cl: string | null
          lab_creatinine: string | null
          lab_fibrinogene: string | null
          lab_gb: string | null
          lab_glycemie: string | null
          lab_gr: string | null
          lab_hb: string | null
          lab_hematocrite: string | null
          lab_k: string | null
          lab_na: string | null
          lab_nfs: NonNullable<Json>
          lab_plaquettes: string | null
          lab_protides: string | null
          lab_rx_poumons: string | null
          lab_scanner: string | null
          lab_sucre: string | null
          lab_tck: string | null
          lab_test_emmel: string | null
          lab_tp: string | null
          lab_unites: NonNullable<Json>
          lab_uree: string | null
          lab_urine: string | null
          lab_vgm: string | null
          mallampati: number | null
          malle_observation: string | null
          mobilite_cervicale: string | null
          monitoring: string | null
          monitoring_prevu: string | null
          motif: string | null
          motif_categorie: string | null
          muqueuses: string | null
          niveau_urgence: string | null
          nouvelle_date_proposee: string | null
          numero_vpa: number | null
          numero_vpa_libre: string | null
          observations_chirurgien: string | null
          observations_cliniques: string | null
          ouverture_buccale: string | null
          patient_id: string
          plan_generale_details: string[] | null
          plan_locoregionale_details: string[] | null
          plan_types: string[] | null
          poids: number | null
          poids_demande: number | null
          pouls: number | null
          premedication: string | null
          prescription_id: string | null
          profession: string | null
          prothese: string | null
          psychisme: string | null
          rdv_consignes: string | null
          rdv_date: string | null
          rdv_heure: string | null
          rdv_lieu: string | null
          rdv_statut: string
          reanimation_postop: boolean | null
          recommandations: string | null
          risque_anesthesique: string | null
          service: string | null
          spo2: number | null
          statut: string
          systeme_nerveux: string | null
          ta_diastolique: number | null
          ta_systolique: number | null
          taille: number | null
          technique_ventilation: string | null
          temperature: number | null
          traitements_en_cours: string | null
          type_anesthesie: string[] | null
          updated_at: string
          urgence: boolean | null
          veines: string | null
          voies_aeriennes_observation: string | null
        }
        ComputedFields: never
        Insert: {
          admission_soins_intensifs?: boolean | null
          allergies?: string | null
          allergies_precision?: string | null
          anesthesiste_id?: string | null
          anesthesiste_nom?: string | null
          antibioprophylaxie?: string | null
          antibiotherapie?: string | null
          appareil_circulatoire?: string | null
          appareil_digestif?: string | null
          appareil_respiratoire?: string | null
          appareil_urinaire?: string | null
          asa?: string | null
          asthme?: boolean | null
          atcd_affection_renale?: string | null
          atcd_anesthesiques?: string | null
          atcd_autres?: string | null
          atcd_chimiotherapie?: string | null
          atcd_chirurgicaux?: string | null
          atcd_grossesse?: string | null
          atcd_medicaux?: string | null
          atcd_phlebite?: string | null
          atcd_transfusion?: string | null
          autres_pathologies?: string | null
          besoin_produits_sanguins?: boolean | null
          besoin_reanimation_postop?: boolean | null
          bouche?: string | null
          cardiopathie?: boolean | null
          chirurgien_id?: string | null
          colonne_vertebrale?: string | null
          consultation_id?: string | null
          consulte_par_chirurgien_le?: string | null
          created_at?: string
          created_by?: string | null
          date_demande_examens?: string | null
          date_entree_hospitalisation?: string | null
          date_fiche?: string | null
          date_intervention_souhaitee?: string | null
          date_realisation_vpa?: string | null
          date_resultats_examens?: string | null
          date_validation_vpa?: string | null
          decision?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          dentition?: string | null
          dents?: string | null
          diabete?: boolean | null
          diagnostic?: string | null
          diagnostic_intervention?: string | null
          drepanocytose?: boolean | null
          endocrines?: string | null
          epilepsie?: boolean | null
          etat_general?: string | null
          etat_general_tags?: string[] | null
          exam_cardio?: string | null
          exam_neuro?: string | null
          exam_respi?: string | null
          frequence_cardiaque?: number | null
          frequence_respiratoire?: number | null
          groupe_sanguin?: string | null
          heure_dernier_liquide?: string | null
          heure_dernier_solide?: string | null
          id?: string
          intervention_prevue?: string | null
          intubation_difficile?: boolean | null
          jeune_conforme?: boolean | null
          lab_albumine?: string | null
          lab_autres?: NonNullable<Json>
          lab_cl?: string | null
          lab_creatinine?: string | null
          lab_fibrinogene?: string | null
          lab_gb?: string | null
          lab_glycemie?: string | null
          lab_gr?: string | null
          lab_hb?: string | null
          lab_hematocrite?: string | null
          lab_k?: string | null
          lab_na?: string | null
          lab_nfs?: NonNullable<Json>
          lab_plaquettes?: string | null
          lab_protides?: string | null
          lab_rx_poumons?: string | null
          lab_scanner?: string | null
          lab_sucre?: string | null
          lab_tck?: string | null
          lab_test_emmel?: string | null
          lab_tp?: string | null
          lab_unites?: NonNullable<Json>
          lab_uree?: string | null
          lab_urine?: string | null
          lab_vgm?: string | null
          mallampati?: number | null
          malle_observation?: string | null
          mobilite_cervicale?: string | null
          monitoring?: string | null
          monitoring_prevu?: string | null
          motif?: string | null
          motif_categorie?: string | null
          muqueuses?: string | null
          niveau_urgence?: string | null
          nouvelle_date_proposee?: string | null
          numero_vpa?: number | null
          numero_vpa_libre?: string | null
          observations_chirurgien?: string | null
          observations_cliniques?: string | null
          ouverture_buccale?: string | null
          patient_id: string
          plan_generale_details?: string[] | null
          plan_locoregionale_details?: string[] | null
          plan_types?: string[] | null
          poids?: number | null
          poids_demande?: number | null
          pouls?: number | null
          premedication?: string | null
          prescription_id?: string | null
          profession?: string | null
          prothese?: string | null
          psychisme?: string | null
          rdv_consignes?: string | null
          rdv_date?: string | null
          rdv_heure?: string | null
          rdv_lieu?: string | null
          rdv_statut?: string
          reanimation_postop?: boolean | null
          recommandations?: string | null
          risque_anesthesique?: string | null
          service?: string | null
          spo2?: number | null
          statut?: string
          systeme_nerveux?: string | null
          ta_diastolique?: number | null
          ta_systolique?: number | null
          taille?: number | null
          technique_ventilation?: string | null
          temperature?: number | null
          traitements_en_cours?: string | null
          type_anesthesie?: string[] | null
          updated_at?: string
          urgence?: boolean | null
          veines?: string | null
          voies_aeriennes_observation?: string | null
        }
        Update: {
          admission_soins_intensifs?: boolean | null
          allergies?: string | null
          allergies_precision?: string | null
          anesthesiste_id?: string | null
          anesthesiste_nom?: string | null
          antibioprophylaxie?: string | null
          antibiotherapie?: string | null
          appareil_circulatoire?: string | null
          appareil_digestif?: string | null
          appareil_respiratoire?: string | null
          appareil_urinaire?: string | null
          asa?: string | null
          asthme?: boolean | null
          atcd_affection_renale?: string | null
          atcd_anesthesiques?: string | null
          atcd_autres?: string | null
          atcd_chimiotherapie?: string | null
          atcd_chirurgicaux?: string | null
          atcd_grossesse?: string | null
          atcd_medicaux?: string | null
          atcd_phlebite?: string | null
          atcd_transfusion?: string | null
          autres_pathologies?: string | null
          besoin_produits_sanguins?: boolean | null
          besoin_reanimation_postop?: boolean | null
          bouche?: string | null
          cardiopathie?: boolean | null
          chirurgien_id?: string | null
          colonne_vertebrale?: string | null
          consultation_id?: string | null
          consulte_par_chirurgien_le?: string | null
          created_at?: string
          created_by?: string | null
          date_demande_examens?: string | null
          date_entree_hospitalisation?: string | null
          date_fiche?: string | null
          date_intervention_souhaitee?: string | null
          date_realisation_vpa?: string | null
          date_resultats_examens?: string | null
          date_validation_vpa?: string | null
          decision?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          deletion_reason?: string | null
          dentition?: string | null
          dents?: string | null
          diabete?: boolean | null
          diagnostic?: string | null
          diagnostic_intervention?: string | null
          drepanocytose?: boolean | null
          endocrines?: string | null
          epilepsie?: boolean | null
          etat_general?: string | null
          etat_general_tags?: string[] | null
          exam_cardio?: string | null
          exam_neuro?: string | null
          exam_respi?: string | null
          frequence_cardiaque?: number | null
          frequence_respiratoire?: number | null
          groupe_sanguin?: string | null
          heure_dernier_liquide?: string | null
          heure_dernier_solide?: string | null
          id?: string
          intervention_prevue?: string | null
          intubation_difficile?: boolean | null
          jeune_conforme?: boolean | null
          lab_albumine?: string | null
          lab_autres?: NonNullable<Json>
          lab_cl?: string | null
          lab_creatinine?: string | null
          lab_fibrinogene?: string | null
          lab_gb?: string | null
          lab_glycemie?: string | null
          lab_gr?: string | null
          lab_hb?: string | null
          lab_hematocrite?: string | null
          lab_k?: string | null
          lab_na?: string | null
          lab_nfs?: NonNullable<Json>
          lab_plaquettes?: string | null
          lab_protides?: string | null
          lab_rx_poumons?: string | null
          lab_scanner?: string | null
          lab_sucre?: string | null
          lab_tck?: string | null
          lab_test_emmel?: string | null
          lab_tp?: string | null
          lab_unites?: NonNullable<Json>
          lab_uree?: string | null
          lab_urine?: string | null
          lab_vgm?: string | null
          mallampati?: number | null
          malle_observation?: string | null
          mobilite_cervicale?: string | null
          monitoring?: string | null
          monitoring_prevu?: string | null
          motif?: string | null
          motif_categorie?: string | null
          muqueuses?: string | null
          niveau_urgence?: string | null
          nouvelle_date_proposee?: string | null
          numero_vpa?: number | null
          numero_vpa_libre?: string | null
          observations_chirurgien?: string | null
          observations_cliniques?: string | null
          ouverture_buccale?: string | null
          patient_id?: string
          plan_generale_details?: string[] | null
          plan_locoregionale_details?: string[] | null
          plan_types?: string[] | null
          poids?: number | null
          poids_demande?: number | null
          pouls?: number | null
          premedication?: string | null
          prescription_id?: string | null
          profession?: string | null
          prothese?: string | null
          psychisme?: string | null
          rdv_consignes?: string | null
          rdv_date?: string | null
          rdv_heure?: string | null
          rdv_lieu?: string | null
          rdv_statut?: string
          reanimation_postop?: boolean | null
          recommandations?: string | null
          risque_anesthesique?: string | null
          service?: string | null
          spo2?: number | null
          statut?: string
          systeme_nerveux?: string | null
          ta_diastolique?: number | null
          ta_systolique?: number | null
          taille?: number | null
          technique_ventilation?: string | null
          temperature?: number | null
          traitements_en_cours?: string | null
          type_anesthesie?: string[] | null
          updated_at?: string
          urgence?: boolean | null
          veines?: string | null
          voies_aeriennes_observation?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "vpa_requests_consultation_id_fkey"
            columns: ["consultation_id"]
            isOneToOne: false
            referencedRelation: "consultations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vpa_requests_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "patients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vpa_requests_prescription_id_fkey"
            columns: ["prescription_id"]
            isOneToOne: false
            referencedRelation: "prescriptions"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_manage_beds: { Args: Record<PropertyKey, never>; Returns: boolean }
      can_manage_password_resets: {
        Args: { _user_id: string }
        Returns: boolean
      }
      echange_annuaire: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          is_active: boolean
          nom: string
          poste_ids: string[]
          postes: string[]
          prenom: string
        }[]
      }
      echange_est_auteur: { Args: { _message_id: string }; Returns: boolean }
      echange_peut_lire: { Args: { _message_id: string }; Returns: boolean }
      echange_retirer: { Args: { _message_id: string }; Returns: boolean }
      has_any_role: {
        Args: {
          _roles: Database["public"]["Enums"]["app_role"][]
          _user_id: string
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      import_cro_references: { Args: { _rows: Json }; Returns: number }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      log_audit: {
        Args: {
          _action: string
          _details?: Json
          _module: string
          _row_id?: string
        }
        Returns: string
      }
      merge_patient_duplicates: {
        Args: Record<PropertyKey, never>
        Returns: {
          fusionnes: number
          groupe: number
          survivant: string
        }[]
      }
      my_effective_roles: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"][]
      }
      rapport_consultations: {
        Args: { _from: string; _to: string }
        Returns: {
          date_consultation: string
          date_naissance: string
          diagnostic_principal: string
          is_new: boolean
          nom: string
          numero_dossier: string
          patient_id: string
          prenom: string
          sexe: Database["public"]["Enums"]["sexe_type"]
          statut: string
          tranche_age: string
        }[]
      }
      rh_account_choices: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          nom: string
          prenom: string
        }[]
      }
      rh_calendar_roster: {
        Args: Record<PropertyKey, never>
        Returns: {
          actif: boolean
          id: string
          nom: string
          prenom: string
        }[]
      }
      rh_calendar_unavailability: {
        Args: Record<PropertyKey, never>
        Returns: {
          agent_id: string
          date_debut: string
          date_fin: string
          type: string
        }[]
      }
      rh_is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      rh_manage_agents: { Args: Record<PropertyKey, never>; Returns: boolean }
      rh_manage_calendar: { Args: Record<PropertyKey, never>; Returns: boolean }
      rh_read_agent: { Args: { _agent: string }; Returns: boolean }
      staff_names: {
        Args: { _ids: string[] }
        Returns: {
          id: string
          nom: string
          prenom: string
        }[]
      }
      user_has_care_relation: {
        Args: { _patient: string; _user: string }
        Returns: boolean
      }
      user_poste_flag: {
        Args: { _flag: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role:
        | "administrateur"
        | "chirurgien"
        | "infirmier"
        | "secretaire"
        | "medecin_anesthesiste"
        | "technicien_radiologie"
        | "archiviste"
        | "ssi"
      devenir_patient:
        | "gueri"
        | "ameliore"
        | "stable"
        | "refere"
        | "transfere"
        | "decede"
        | "perdu_de_vue"
        | "rdv_suivi"
        | "etat_stable"
        | "hospitalise"
      diagnostic_type: "principal" | "secondaire"
      evolution_postop: "favorable" | "defavorable"
      examen_type:
        | "radiographie"
        | "scanner"
        | "irm"
        | "echographie"
        | "laboratoire"
        | "ecg"
        | "autre"
      prog_statut: "programme" | "annule" | "reporte" | "realise" | "refuse"
      rdv_statut: "prevu" | "annule" | "reporte" | "honore"
      rdv_type: "consultation" | "hospitalisation" | "intervention" | "autre"
      sexe_type: "M" | "F" | "I"
      structure_reference:
        | "poste_sante"
        | "centre_sante"
        | "hopital"
        | "lui_meme"
        | "sau"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "administrateur",
        "chirurgien",
        "infirmier",
        "secretaire",
        "medecin_anesthesiste",
        "technicien_radiologie",
        "archiviste",
        "ssi",
      ],
      devenir_patient: [
        "gueri",
        "ameliore",
        "stable",
        "refere",
        "transfere",
        "decede",
        "perdu_de_vue",
        "rdv_suivi",
        "etat_stable",
        "hospitalise",
      ],
      diagnostic_type: ["principal", "secondaire"],
      evolution_postop: ["favorable", "defavorable"],
      examen_type: [
        "radiographie",
        "scanner",
        "irm",
        "echographie",
        "laboratoire",
        "ecg",
        "autre",
      ],
      prog_statut: ["programme", "annule", "reporte", "realise", "refuse"],
      rdv_statut: ["prevu", "annule", "reporte", "honore"],
      rdv_type: ["consultation", "hospitalisation", "intervention", "autre"],
      sexe_type: ["M", "F", "I"],
      structure_reference: [
        "poste_sante",
        "centre_sante",
        "hopital",
        "lui_meme",
        "sau",
      ],
    },
  },
} as const
