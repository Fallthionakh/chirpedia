-- Rubrique « Échanges » : messages internes entre utilisateurs, destinataires individuels, en masse ou par poste,
-- pièces jointes de tout type (50 Mo max), réponses en fil, lecture suivie par destinataire, retrait par l'auteur.
-- Additif : aucune table clinique n'est modifiée.

CREATE TABLE IF NOT EXISTS public.echange_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auteur_id uuid NOT NULL DEFAULT auth.uid(),
  parent_id uuid REFERENCES public.echange_messages(id) ON DELETE CASCADE,
  sujet text,
  corps text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT echange_messages_sujet_len CHECK (sujet IS NULL OR char_length(sujet) <= 200),
  CONSTRAINT echange_messages_corps_len CHECK (char_length(corps) <= 20000)
);
CREATE INDEX IF NOT EXISTS echange_messages_parent_idx ON public.echange_messages (parent_id);
CREATE INDEX IF NOT EXISTS echange_messages_auteur_idx ON public.echange_messages (auteur_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.echange_destinataires (
  message_id uuid NOT NULL REFERENCES public.echange_messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  lu_at timestamptz,
  PRIMARY KEY (message_id, user_id)
);
CREATE INDEX IF NOT EXISTS echange_destinataires_user_idx ON public.echange_destinataires (user_id, lu_at);

CREATE TABLE IF NOT EXISTS public.echange_pieces_jointes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.echange_messages(id) ON DELETE CASCADE,
  nom text NOT NULL,
  storage_path text NOT NULL UNIQUE,
  mime_type text,
  taille bigint,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS echange_pj_message_idx ON public.echange_pieces_jointes (message_id);

-- Aides de sécurité (SECURITY DEFINER pour éviter la récursion entre politiques)
CREATE OR REPLACE FUNCTION public.echange_est_auteur(_message_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.echange_messages m WHERE m.id = _message_id AND m.auteur_id = auth.uid() AND m.deleted_at IS NULL)
$$;

CREATE OR REPLACE FUNCTION public.echange_peut_lire(_message_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.echange_messages m
    LEFT JOIN public.echange_messages r ON r.id = m.parent_id
    WHERE m.id = _message_id
      AND m.deleted_at IS NULL
      AND (m.parent_id IS NULL OR r.deleted_at IS NULL)
      AND (m.auteur_id = auth.uid()
           OR EXISTS (SELECT 1 FROM public.echange_destinataires d WHERE d.message_id = m.id AND d.user_id = auth.uid()))
  )
$$;

-- Annuaire des comptes pour choisir les destinataires (nom, prénom, postes) — sans e-mail ni droits.
CREATE OR REPLACE FUNCTION public.echange_annuaire()
RETURNS TABLE(id uuid, nom text, prenom text, is_active boolean, poste_ids uuid[], postes text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT p.id, p.nom, p.prenom, p.is_active,
         COALESCE(array_agg(po.id ORDER BY po.ordre) FILTER (WHERE po.id IS NOT NULL), '{}'::uuid[]),
         COALESCE(array_agg(po.libelle ORDER BY po.ordre) FILTER (WHERE po.id IS NOT NULL), '{}'::text[])
  FROM public.profiles p
  LEFT JOIN public.user_postes up ON up.user_id = p.id
  LEFT JOIN public.postes po ON po.id = up.poste_id AND po.actif
  WHERE auth.uid() IS NOT NULL
  GROUP BY p.id, p.nom, p.prenom, p.is_active
$$;

-- Retrait d'un message par son auteur (le message et ses réponses disparaissent pour les destinataires).
CREATE OR REPLACE FUNCTION public.echange_retirer(_message_id uuid) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  UPDATE public.echange_messages SET deleted_at = now()
  WHERE id = _message_id AND auteur_id = auth.uid() AND deleted_at IS NULL;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.echange_est_auteur(uuid), public.echange_peut_lire(uuid), public.echange_annuaire(), public.echange_retirer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.echange_est_auteur(uuid), public.echange_peut_lire(uuid), public.echange_annuaire(), public.echange_retirer(uuid) TO authenticated, service_role;

-- Droits et politiques
GRANT SELECT, INSERT ON public.echange_messages TO authenticated;
GRANT SELECT, INSERT ON public.echange_destinataires TO authenticated;
GRANT UPDATE (lu_at) ON public.echange_destinataires TO authenticated;
GRANT SELECT, INSERT ON public.echange_pieces_jointes TO authenticated;
GRANT ALL ON public.echange_messages, public.echange_destinataires, public.echange_pieces_jointes TO service_role;

ALTER TABLE public.echange_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.echange_destinataires ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.echange_pieces_jointes ENABLE ROW LEVEL SECURITY;

-- Conditions écrites en ligne (et pas via echange_peut_lire) pour que INSERT … RETURNING voie la ligne créée.
CREATE POLICY "echange_messages_select" ON public.echange_messages FOR SELECT TO authenticated
  USING (deleted_at IS NULL
         AND (auteur_id = (select auth.uid())
              OR EXISTS (SELECT 1 FROM public.echange_destinataires d WHERE d.message_id = echange_messages.id AND d.user_id = (select auth.uid())))
         AND (parent_id IS NULL OR (select public.echange_peut_lire(parent_id))));
CREATE POLICY "echange_messages_insert" ON public.echange_messages FOR INSERT TO authenticated
  WITH CHECK (auteur_id = (select auth.uid()) AND deleted_at IS NULL AND (parent_id IS NULL OR (select public.echange_peut_lire(parent_id))));

CREATE POLICY "echange_dest_select" ON public.echange_destinataires FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select public.echange_peut_lire(message_id)));
CREATE POLICY "echange_dest_insert" ON public.echange_destinataires FOR INSERT TO authenticated
  WITH CHECK ((select public.echange_est_auteur(message_id)) AND user_id <> (select auth.uid()) AND lu_at IS NULL);
CREATE POLICY "echange_dest_lu" ON public.echange_destinataires FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

CREATE POLICY "echange_pj_select" ON public.echange_pieces_jointes FOR SELECT TO authenticated
  USING ((select public.echange_peut_lire(message_id)));
CREATE POLICY "echange_pj_insert" ON public.echange_pieces_jointes FOR INSERT TO authenticated
  WITH CHECK ((select public.echange_est_auteur(message_id)) AND storage_path LIKE message_id::text || '/%');

-- Stockage privé des pièces jointes : dossier = identifiant du message, 50 Mo par fichier.
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('echanges', 'echanges', false, 52428800)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 52428800;

CREATE POLICY "echanges_storage_select" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'echanges'
         AND (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
         AND public.echange_peut_lire(((storage.foldername(name))[1])::uuid));
CREATE POLICY "echanges_storage_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'echanges'
              AND (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
              AND public.echange_est_auteur(((storage.foldername(name))[1])::uuid));
CREATE POLICY "echanges_storage_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'echanges'
         AND (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
         AND EXISTS (SELECT 1 FROM public.echange_messages m
                     WHERE m.id = ((storage.foldername(name))[1])::uuid AND m.auteur_id = auth.uid()));
