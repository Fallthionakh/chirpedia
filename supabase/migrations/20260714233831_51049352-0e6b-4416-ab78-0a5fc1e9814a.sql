
-- 1) patients: restrict SELECT to known app roles
DROP POLICY IF EXISTS "Patients lisibles par connectés" ON public.patients;
CREATE POLICY "Patients lisibles par roles"
  ON public.patients FOR SELECT
  TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['administrateur'::app_role,'chirurgien'::app_role,'medecin_anesthesiste'::app_role,'infirmier'::app_role,'technicien_radiologie'::app_role,'secretaire'::app_role,'archiviste'::app_role]));

-- 2) catalogue_examens: restrict INSERT to admin + clinical roles
DROP POLICY IF EXISTS "auth insert catalogue" ON public.catalogue_examens;
CREATE POLICY "catalogue_insert_clinical"
  ON public.catalogue_examens FOR INSERT
  TO authenticated
  WITH CHECK (has_any_role(auth.uid(), ARRAY['administrateur'::app_role,'chirurgien'::app_role,'medecin_anesthesiste'::app_role,'infirmier'::app_role,'technicien_radiologie'::app_role]));

-- 3) reference tables: restrict inserts to admin + clinical roles
DROP POLICY IF EXISTS "Ajout regions authentifies" ON public.regions_anatomiques;
CREATE POLICY "regions_insert_clinical"
  ON public.regions_anatomiques FOR INSERT
  TO authenticated
  WITH CHECK (has_any_role(auth.uid(), ARRAY['administrateur'::app_role,'chirurgien'::app_role,'medecin_anesthesiste'::app_role,'infirmier'::app_role,'technicien_radiologie'::app_role]));

DROP POLICY IF EXISTS "auth insert groupes_diagnostiques" ON public.groupes_diagnostiques;
CREATE POLICY "groupes_diagnostiques_insert_clinical"
  ON public.groupes_diagnostiques FOR INSERT
  TO authenticated
  WITH CHECK (has_any_role(auth.uid(), ARRAY['administrateur'::app_role,'chirurgien'::app_role,'medecin_anesthesiste'::app_role,'infirmier'::app_role]));

DROP POLICY IF EXISTS "Authenticated can insert vpa motif categories" ON public.vpa_motif_categories;
CREATE POLICY "vpa_motif_categories_insert_clinical"
  ON public.vpa_motif_categories FOR INSERT
  TO authenticated
  WITH CHECK (has_any_role(auth.uid(), ARRAY['administrateur'::app_role,'chirurgien'::app_role,'medecin_anesthesiste'::app_role,'infirmier'::app_role]));
