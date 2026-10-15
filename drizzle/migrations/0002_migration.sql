CREATE TABLE public.lab_references (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  examen text NOT NULL,
  synonymes text[] NOT NULL DEFAULT '{}',
  unite text,
  sexe text NOT NULL DEFAULT 'tous' CHECK (sexe IN ('tous','M','F')),
  age_min_jours integer NOT NULL DEFAULT 0,
  age_max_jours integer NOT NULL DEFAULT 99999,
  borne_basse numeric,
  borne_haute numeric,
  critique_basse numeric,
  critique_haute numeric,
  explication_basse text,
  explication_haute text,
  actif boolean NOT NULL DEFAULT true,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.lab_references ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lab_references TO authenticated;
CREATE POLICY "lab_ref read" ON public.lab_references FOR SELECT TO authenticated USING (true);
CREATE POLICY "lab_ref insert" ON public.lab_references FOR INSERT TO authenticated
  WITH CHECK (has_any_role(auth.uid(), ARRAY['administrateur'::app_role,'chirurgien'::app_role,'medecin_anesthesiste'::app_role]));
CREATE POLICY "lab_ref update" ON public.lab_references FOR UPDATE TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['administrateur'::app_role,'chirurgien'::app_role,'medecin_anesthesiste'::app_role]))
  WITH CHECK (has_any_role(auth.uid(), ARRAY['administrateur'::app_role,'chirurgien'::app_role,'medecin_anesthesiste'::app_role]));
CREATE POLICY "lab_ref delete" ON public.lab_references FOR DELETE TO authenticated
  USING (has_any_role(auth.uid(), ARRAY['administrateur'::app_role,'chirurgien'::app_role,'medecin_anesthesiste'::app_role]));

INSERT INTO public.lab_references (examen, synonymes, unite, sexe, age_min_jours, age_max_jours, borne_basse, borne_haute, critique_basse, critique_haute, explication_basse, explication_haute) VALUES
('Hb','{hemoglobine}','g/dL','tous',0,28,14,22,10,NULL,'Anémie néonatale possible','Polyglobulie possible'),
('Hb','{hemoglobine}','g/dL','tous',29,730,10,13.5,7,NULL,'Anémie : rechercher carence martiale, hémolyse, saignement','Hémoconcentration possible'),
('Hb','{hemoglobine}','g/dL','tous',731,4380,11.5,15.5,7,NULL,'Anémie : risque transfusionnel périopératoire','Hémoconcentration / déshydratation possible'),
('Hb','{hemoglobine}','g/dL','M',4381,99999,13,17,7,NULL,'Anémie','Polyglobulie / déshydratation'),
('Hb','{hemoglobine}','g/dL','F',4381,99999,12,16,7,NULL,'Anémie','Polyglobulie / déshydratation'),
('Glycémie','{glucose}','g/L','tous',0,99999,0.7,1.1,0.4,2.5,'Hypoglycémie : risque neurologique','Hyperglycémie : rechercher diabète, stress'),
('Créatinine','{creat}','mg/L','tous',0,365,2,4,NULL,15,'Valeur basse sans signification pathologique habituelle','Insuffisance rénale possible : adapter les posologies'),
('Créatinine','{creat}','mg/L','tous',366,4380,3,7,NULL,20,'Valeur basse habituelle (masse musculaire)','Insuffisance rénale possible : adapter les posologies'),
('Créatinine','{creat}','mg/L','tous',4381,99999,6,12,NULL,30,'Valeur basse','Insuffisance rénale possible'),
('Urée','{uree}','g/L','tous',0,99999,0.1,0.4,NULL,1.5,'Apport protéique faible','Déshydratation ou insuffisance rénale possible'),
('Na⁺','{na,sodium,natremie}','mmol/L','tous',0,99999,135,145,125,155,'Hyponatrémie : risque convulsif','Hypernatrémie : déshydratation'),
('K⁺','{k,potassium,kaliemie}','mmol/L','tous',0,99999,3.5,5.5,2.5,6.5,'Hypokaliémie : risque de troubles du rythme','Hyperkaliémie : risque cardiaque, vérifier hémolyse'),
('Cl⁻','{cl,chlore}','mmol/L','tous',0,99999,98,107,NULL,NULL,'Hypochlorémie (vomissements, alcalose)','Hyperchlorémie (acidose)'),
('Plaquettes','{plt}','G/L','tous',0,99999,150,450,50,1000,'Thrombopénie : risque hémorragique','Thrombocytose'),
('GB','{leucocytes,globules blancs}','G/L','tous',0,28,9,30,NULL,NULL,'Leucopénie','Hyperleucocytose : infection ?'),
('GB','{leucocytes,globules blancs}','G/L','tous',29,99999,4,12,1,30,'Leucopénie : risque infectieux','Hyperleucocytose : infection / inflammation ?'),
('Hématocrite','{ht,hte}','%','tous',0,28,42,65,NULL,NULL,'Anémie','Polyglobulie'),
('Hématocrite','{ht,hte}','%','tous',29,99999,33,45,20,60,'Anémie','Hémoconcentration'),
('TP','{taux de prothrombine}','%','tous',0,99999,70,100,40,NULL,'Trouble de coagulation : risque hémorragique',NULL),
('Fibrinogène','{fibrinogene}','g/L','tous',0,99999,2,4,1,NULL,'Hypofibrinogénémie : risque hémorragique','Inflammation'),
('Protides','{proteines}','g/L','tous',0,99999,60,80,NULL,NULL,'Hypoprotidémie : dénutrition','Hyperprotidémie / déshydratation'),
('Albumine','{albuminemie}','g/L','tous',0,99999,35,50,20,NULL,'Hypoalbuminémie : dénutrition',NULL);