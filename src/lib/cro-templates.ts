// Modèles de comptes rendus opératoires issus des CRO Word du service (modifiables à la saisie).
export type CroTemplate = {
  nom: string;
  keys: RegExp;
  indication?: string;
  installation: string;
  abord: string;
  exploration: string;
  gestes: string;
  spo: string;
  anapath?: boolean;
};

const INST = "DD/TO, AG + IOT, Asepsie et pose de champs stériles";
const COELIO_ABORD = "Open-coelio trans-ombilicale et introduction d'un trocart opérateur trans-ombilical 10 mm ballonné. Insufflation pneumopéritoine à 10 mmHg, débit à 1,7. Introduction optique 30°.";

export const CRO_TEMPLATES: CroTemplate[] = [
  {
    nom: "Appendicectomie sous coelioscopie",
    keys: /append.*(coelio|c[oœ]lio|laparo)|(coelio|c[oœ]lio).*append/i,
    indication: "Appendicectomie sous coelio",
    installation: INST,
    abord: COELIO_ABORD,
    exploration: "Cavité abdominale propre. Caecum fixé / Non. Appendice en position … d'aspect … Pas de diverticule de Meckel.",
    gestes: "Appendicectomie antérograde / Rétrograde. Exsufflation après sortie optique et trocarts. Fermeture des orifices et Pansement.",
    spo: "Hospitalisation en service, surveillance ; Besoins de base ; Antalgique ; Antibiothérapie ; Pièce en anatomopathologie ; Pansement à J5.",
    anapath: true,
  },
  {
    nom: "Appendicectomie",
    keys: /append/i,
    installation: INST,
    abord: "Incision d'environ … cm au pli abdominal moyen droit. Dissection hémostase du tissu cellulaire sous-cutané au bistouri électrique. Ouverture musculo-aponévrotique et coeliotomie.",
    exploration: "Cavité abdominale propre. Caecum fixé / Non. Appendice en position … d'aspect … Pas de diverticule de Meckel.",
    gestes: "Appendicectomie antérograde / Rétrograde. Fermeture plan par plan et Pansement.",
    spo: "Hospitalisation en service, surveillance ; Besoins de base ; Antalgique ; Antibiothérapie ; Pièce en anatomopathologie ; Pansement à J5.",
    anapath: true,
  },
  {
    nom: "Circoncision",
    keys: /circonci/i,
    installation: INST,
    abord: "Décalottage + section du frein.",
    exploration: "",
    gestes: "Mise en place de 2 pinces de Kelly parallèles sur les bords latéraux du prépuce, enfouissement du gland dans le fourreau pénien au moyen d'une pince Kocher, section du prépuce à quelques mm au-dessus du sillon balano-préputial, hémostase, recoupe de la muqueuse, suture cutanéo-muqueuse au Vicryl 4/0 par des points séparés.",
    spo: "ATG, Exéat, Application L-Mesitran ×2/j, RDV à J10.",
  },
  {
    nom: "Cure de hernie inguinale sous coelioscopie",
    keys: /(hernie inguinale|\bhi[dg]?\b).*(coelio|c[oœ]lio|laparo)|(coelio|c[oœ]lio).*(hernie inguinale|\bhi[dg]?\b)/i,
    indication: "Cure sous coelio",
    installation: "DD/TO, AG + IOT, Asepsie et MEP de champs stériles",
    abord: COELIO_ABORD,
    exploration: "MEE d'une hernie inguinale … avec collet d'environ … cm ; testicule visualisé.",
    gestes: "Introduction percutanée de l'aiguille opératrice 18 G + fil monocryl sous contrôle vidéo. Prise du fascia et extériorisation de la boucle. Introduction du Reverdin + prise de la boucle et nœud externe. Contrôle perméabilité OK. Exsufflation après sortie optique et trocarts. Fermeture boucle ombilicale & Pansement.",
    spo: "Pansements, ATG, ATB, RDV à J10.",
  },
  {
    nom: "Cure de hydrocèle",
    keys: /hydroc[eè]le/i,
    installation: INST,
    abord: "Incision cutanée d'environ 3 cm au PAI …, DHTCS/C au BE, ouverture du fascia superficialis, exposition de l'orifice inguinal superficiel, ouverture de l'aponévrose du MOE en direction de ses fibres.",
    exploration: "Sac vide.",
    gestes: "Dissection du cordon spermatique, isolement des éléments (vaisseaux, nerf et déférent) du sac, ligature section du sac au niveau de l'orifice inguinal profond. Contrôle étanchéité satisfaisant. Rétro-vidange de l'hydrocèle, ouverture du sac distal et réintégration du testicule dans la bourse. Fermeture de l'aponévrose du MOE au Vicryl 2/0, rapprochement sous-cutané et fermeture cutanée en surjet intradermique au Vicryl 3/0.",
    spo: "ATG, ATB, Pansement à J5, RDV à J10.",
  },
  {
    nom: "Cure de hernie inguinale",
    keys: /hernie inguinale|\bhi[dg]?\b/i,
    installation: "DD/TO, AG + IOT, Asepsie et MEP de champs stériles",
    abord: "Incision cutanée d'environ 3 cm au PAI …, DHTCS/C au BE, ouverture du fascia superficialis, exposition de l'orifice inguinal superficiel, ouverture de l'aponévrose du MOE en direction de ses fibres.",
    exploration: "Sac herniaire vide.",
    gestes: "Dissection du cordon spermatique, isolement des éléments (vaisseaux, nerf et déférent) du sac, ligature section du sac au niveau de l'orifice inguinal profond. Contrôle étanchéité satisfaisant. Fermeture de l'aponévrose du MOE au Vicryl 2/0, rapprochement sous-cutané et fermeture cutanée en surjet intradermique au Vicryl 3/0.",
    spo: "Pansements, ATG, ATB, RDV à J10.",
  },
  {
    nom: "Cure de hernie ombilicale",
    keys: /ombilic|\bho\b/i,
    installation: INST,
    abord: "Incision arciforme sous / sus-ombilicale d'environ … cm ; DHTCSC au BE, dissection du sac suivie de son ouverture.",
    exploration: "Anneau ombilical ouvert, collet libre faisant environ … cm de grand axe, anse et épiploon visualisés sous l'aponévrose.",
    gestes: "Aponévrorraphie au Vicryl 0 par des points en X / surjet croisé, vérification de l'étanchéité parfaite ; capitonnage au Vicryl 3/0, rapprochement cutané et fermeture cutanée par surjet intradermique.",
    spo: "ATG, ATB, Pansement J5, RDV à J10.",
  },
  {
    nom: "Néphro-urétérectomie totale élargie (néphroblastome)",
    keys: /n[ée]?phro|wilms/i,
    indication: "Néphro-urétérectomie totale élargie …",
    installation: "DD/TO, AG + IOT, Billot sous-costal …, Asepsie et pose de champs stériles",
    abord: "Incision cutanée transversale bi-sous-costale … d'environ … cm, DHTCS/C au BE, ouverture musculo-aponévrotique puis coeliotomie.",
    exploration: "Volumineuse masse développée aux dépens du rein …, d'environ … cm de grand axe, d'aspect polylobé. Pas de thrombose de l'uretère, pas d'infiltration du pédicule rénal, pas d'adénopathies. Foie, vésicule biliaire, rein controlatéral d'aspect normal. Les autres organes intra-abdominaux sans particularité.",
    gestes: "Décollement du méso-colon transverse, dissection prudente, exérèse monobloc de la masse après contrôle du pédicule vasculaire, urétérectomie basse, hémostase satisfaisante, toilette + fermeture de la loge rénale au Vicryl 2/0, fermeture plan par plan + drain.",
    spo: "Admission en service, ATG, ATB, Besoins de base, à jeun, surveillance, alimentation le lendemain, NFS de contrôle. Pièce en anapath.",
    anapath: true,
  },
  {
    nom: "ECMES à foyer ouvert",
    keys: /ecmes.*ouvert|ouvert.*ecmes/i,
    indication: "ECMES à foyer ouvert",
    installation: "DD/TO, AG + IOT, Asepsie et pose de champs stériles",
    abord: "Incision cutanée longitudinale d'environ … cm sur la face latérale de cuisse … en regard du foyer de fracture, DHTCS/C au BE, aponévrotomie et dissociation musculaire jusqu'au foyer fracturaire.",
    exploration: "Hématome fracturaire, fracture diaphysaire … du fémur à trait … déplacée.",
    gestes: "Libération des segments fracturaires, mise sur daviers réducteurs, reperméabilisation du canal médullaire, mouchetures latérale et médiale métaphysaires distales, corticotomie à la pointe carrée, introduction des broches de Métaizeau en titane 30/10e jusqu'au foyer, orientation des broches dans l'extrémité proximale après réduction in visu, contrôle stabilité satisfaisant. Recoupe + enfouissement des broches. Lavage au SSI, mise en place de drain de Redon, fermeture plan par plan puis pansement.",
    spo: "Hospitalisation en service, ATG, AINS, ATB, Rx contrôle, alimentation après réveil, NFS contrôle, prochain pansement + ablation drain à J2.",
  },
  {
    nom: "ECMES à foyer fermé",
    keys: /ecmes|metaizeau|embrochage/i,
    indication: "ECMES",
    installation: "DD/Table orthopédique, AG + IOT, mise en place d'amplificateur de brillance. Réduction par traction sur table et contrôle scopique satisfaisant. Asepsie et pose de champs stériles",
    abord: "Latéral et médial par une moucheture métaphysaire distale.",
    exploration: "",
    gestes: "Corticotomie à la pointe carrée, introduction des broches de Métaizeau en titane 30/10e (préalablement cintrées) de part et d'autre de l'extrémité distale du fémur jusqu'au foyer de fracture (sous contrôle scopique). Traversée du foyer vers le segment proximal jusqu'à la métaphyse (broche latérale vers le grand trochanter / broche médiale vers le col) sous scopie. Contrôle stabilité satisfaisant. Recoupe + enfouissement des broches. Fermeture des orifices + pansement.",
    spo: "Hospitalisation en service, Rx contrôle, ATG, AINS, NFS contrôle, prochain pansement à J3. Verticalisation à l'aide des cannes à J3.",
  },
];

export function findCroTemplate(type: string | null | undefined): CroTemplate | null {
  const s = (type ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (!s.trim()) return null;
  return CRO_TEMPLATES.find((t) => t.keys.test(s) || t.keys.test(type ?? "")) ?? null;
}
