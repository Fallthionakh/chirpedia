// Recherche et statistiques : chargement des données, normalisation des libellés,
// filtres cliniques combinés et calcul des indicateurs.
import { isDecesConsultation, isDecesHospitalisation } from "@/lib/deces";
import { supabase } from "@/integrations/supabase/client";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { buildPathoGroupeIndex, resolvePathoGroupe, normalizeDiag, trancheAtDate, type TrancheCons } from "@/lib/rapports";
import { editDistance, normalizeLabel } from "@/lib/similarity";

export type Synonyme = { id: string; terme: string; libelle_normalise: string; groupe_id: string | null; note: string | null };
export type Groupe = { id: string; nom: string };
export type Patho = { id: string; nom: string; groupe_id: string | null };

export type Patient = {
  id: string; numero_dossier: string; nom: string; prenom: string;
  sexe: "M" | "F" | "I"; date_naissance: string | null; adresse: string | null;
  telephone_parent: string | null; telephone_urgence: string | null;
  structure_reference: string | null; tranche_age: string | null;
  devenir: string | null; date_enregistrement: string; created_at: string;
};
export type Consultation = {
  id: string; patient_id: string; date_consultation: string; motif: string | null;
  diagnostic_principal: string | null; statut: string; created_at: string;
  date_survenue?: string | null; date_premier_soin?: string | null;
};
export type Hospitalisation = {
  id: string; patient_id: string; date_entree: string; date_sortie: string | null;
  motif: string | null; diagnostic_entree: string | null; diagnostic_sortie: string | null;
  service: string | null; lit: string | null; devenir: string | null;
  hospitalization_status: string; type_sejour: string; pending_admission: boolean;
  discharge_reason?: string | null;
};
export type Intervention = {
  id: string; patient_id: string; hospitalisation_id: string | null; date_operatoire: string;
  type_intervention: string | null; chirurgien: string | null; diagnostic_preop: string | null;
  diagnostic_postop: string | null; complications: string | null; evolution: string | null;
  compte_rendu: string | null; created_at: string;
};
export type Programmation = {
  id: string; patient_id: string; date_prevue: string; type_intervention: string;
  chirurgien: string | null; statut: string; commentaire: string | null; express: boolean;
  intervention_id: string | null; created_at: string;
};
export type RendezVous = { id: string; patient_id: string; date_rdv: string; statut: string; type: string; motif: string | null };
export type Bed = { id: string; label: string; service: string; status: string };
/** Consultation issue du registre des archives (données antérieures à l'application). */
export type ArchiveCons = {
  id: string; numero_dossier: string | null; nom: string | null; prenom: string | null;
  adresse: string | null; sexe: string | null; telephone: string | null; diagnostic: string | null;
  annee: number | null; mois: number | null; age_mois: number | null; age_texte: string | null;
};

export type Dataset = {
  patients: Patient[];
  consultations: Consultation[];
  hospitalisations: Hospitalisation[];
  interventions: Intervention[];
  programmations: Programmation[];
  rendezVous: RendezVous[];
  beds: Bed[];
  pathologies: Patho[];
  groupes: Groupe[];
  synonymes: Synonyme[];
  archives: ArchiveCons[];
  /** Diagnostics secondaires des consultations (libellé), par consultation. */
  consDiagSecondaires?: Record<string, string>;
  loadedAt: Date;
};

/** Tranche d'âge d'un enregistrement d'archive, à partir de l'âge exprimé en mois. */
export function trancheFromMonths(m: number | null | undefined): TrancheCons {
  if (m === null || m === undefined) return "hors";
  if (m <= 1) return "0_28j";
  if (m < 36) return "29j_35m";
  if (m < 84) return "3_6a";
  if (m < 144) return "7_11a";
  if (m < 192) return "12_15a";
  return "hors";
}

/** Date conventionnelle d'une consultation archivée (1er jour du mois enregistré). */
export function archiveDate(a: ArchiveCons): string | null {
  if (!a.annee) return null;
  const m = a.mois && a.mois >= 1 && a.mois <= 12 ? a.mois : 1;
  return `${a.annee}-${String(m).padStart(2, "0")}-01`;
}

/** Patients reconstitués depuis le registre des archives (lecture seule). */
export function archiveAsPatient(a: ArchiveCons): Patient {
  const d = archiveDate(a) ?? "";
  return {
    id: `archive:${a.id}`,
    numero_dossier: a.numero_dossier ?? "—",
    nom: a.nom ?? "", prenom: a.prenom ?? "",
    sexe: a.sexe === "M" ? "M" : a.sexe === "F" ? "F" : "I",
    date_naissance: null, adresse: a.adresse,
    telephone_parent: a.telephone, telephone_urgence: null,
    structure_reference: null, tranche_age: trancheFromMonths(a.age_mois),
    devenir: null, date_enregistrement: d, created_at: d,
  };
}

export const SEXE_LABEL: Record<string, string> = { M: "Masculin", F: "Féminin", I: "Indéterminé" };
export const PROVENANCE_LABEL: Record<string, string> = {
  poste_sante: "Poste de santé", centre_sante: "Centre de santé", hopital: "Hôpital",
  lui_meme: "Venue spontanée", sau: "Service d'accueil des urgences",
};
export const DEVENIR_LABEL: Record<string, string> = {
  gueri: "Guéri", ameliore: "Amélioré", stable: "Stable", refere: "Référé", transfere: "Transféré",
  decede: "Décédé", perdu_de_vue: "Perdu de vue", rdv_suivi: "Rendez-vous de suivi",
  etat_stable: "État stable", hospitalise: "Hospitalisé",
};
export const TRANCHE_LABEL: Record<TrancheCons, string> = {
  "0_28j": "0-28 jours", "29j_35m": "29 jours - 35 mois", "3_6a": "3-6 ans",
  "7_11a": "7-11 ans", "12_15a": "12-15 ans", hors: "Hors tranche / inconnu",
};

/* ------------------------------ Chargement ------------------------------ */

/**
 * Lit une table entière par pages de 1000 lignes.
 * L'API limite chaque réponse à 1000 enregistrements : sans pagination les
 * statistiques seraient calculées sur un échantillon tronqué.
 */
async function fetchAll<T>(
  table: string,
  columns: string,
  opts: { aliveOnly?: boolean } = {},
): Promise<T[]> {
  const build = () => {
    let q = supabase.from(table as never).select(columns).order("id", { ascending: true });
    if (opts.aliveOnly) q = (q as unknown as { is: (c: string, v: null) => typeof q }).is("deleted_at", null);
    return q;
  };
  const result = await fetchAllRows((from, to) => build().range(from, to));
  if (result.error) throw new Error(`Lecture de ${table} impossible : ${result.error.message}`);
  const batches: unknown[][] = [result.data ?? []];
  const out: T[] = [];
  const seen = new Set<string>();
  for (const batch of batches) {
    for (const r of batch) {
      const id = String((r as { id?: string }).id ?? "");
      if (id && seen.has(id)) continue;
      if (id) seen.add(id);
      out.push(r as T);
    }
  }
  return out;
}


export async function fetchDataset(): Promise<Dataset> {
  const [patients, consultations, hospitalisations, interventions, programmations, rendezVous, b, pa, g, sy, archives] = await Promise.all([
    fetchAll<Patient>("patients", "id,numero_dossier,nom,prenom,sexe,date_naissance,adresse,telephone_parent,telephone_urgence,structure_reference,tranche_age,devenir,date_enregistrement,created_at", { aliveOnly: true }),
    fetchAll<Consultation>("consultations", "id,patient_id,date_consultation,motif,diagnostic_principal,statut,created_at,date_survenue,date_premier_soin", { aliveOnly: true }),
    fetchAll<Hospitalisation>("hospitalisations", "id,patient_id,date_entree,date_sortie,motif,diagnostic_entree,diagnostic_sortie,service,lit,devenir,hospitalization_status,type_sejour,pending_admission,discharge_reason", { aliveOnly: true }),
    fetchAll<Intervention>("interventions", "id,patient_id,hospitalisation_id,date_operatoire,type_intervention,chirurgien,diagnostic_preop,diagnostic_postop,complications,evolution,compte_rendu,created_at", { aliveOnly: true }),
    fetchAll<Programmation>("programmation_interventions", "id,patient_id,date_prevue,type_intervention,chirurgien,statut,commentaire,diagnostic,express,intervention_id,created_at", { aliveOnly: true }),
    fetchAll<RendezVous>("rendez_vous", "id,patient_id,date_rdv,statut,type,motif", { aliveOnly: true }),
    supabase.from("beds").select("id,label,service,status"),
    fetchAll<Patho>("pathologies", "id,nom,groupe_id"),
    fetchAll<Groupe>("groupes_diagnostiques", "id,nom"),
    fetchAll<Synonyme>("diagnostic_synonymes", "id,terme,libelle_normalise,groupe_id,note"),
    fetchAll<ArchiveCons>("archives_consultations", "id,numero_dossier,nom,prenom,adresse,sexe,telephone,diagnostic,annee,mois,age_mois,age_texte"),
  ]);
  const cd = await fetchAll<{ id: string; consultation_id: string; type: string; diagnostic_libre: string | null; pathologie_id: string | null }>("consultation_diagnostics", "id,consultation_id,type,diagnostic_libre,pathologie_id");
  const pathoNom = new Map(pa.map((x) => [x.id, x.nom] as const));
  const consDiagSecondaires: Record<string, string> = {};
  for (const d of cd) {
    if (d.type !== "secondaire") continue;
    const lib = (d.diagnostic_libre || (d.pathologie_id ? pathoNom.get(d.pathologie_id) : "") || "").trim();
    if (!lib) continue;
    consDiagSecondaires[d.consultation_id] = consDiagSecondaires[d.consultation_id] ? `${consDiagSecondaires[d.consultation_id]} ; ${lib}` : lib;
  }
  return {
    patients, consultations, hospitalisations, interventions, programmations, rendezVous,
    beds: (b.data ?? []) as Bed[],
    pathologies: pa,
    groupes: g,
    synonymes: sy,
    archives,
    consDiagSecondaires,
    loadedAt: new Date(),
  };
}


/* --------------------------- Normalisation ------------------------------ */

export type Normalizer = {
  /** Libellé normalisé d'un diagnostic (le libellé d'origine reste inchangé en base). */
  normalize: (raw: string | null | undefined) => string;
  /** Groupe d'affections rattaché, ou « (non classé) ». */
  groupOf: (raw: string | null | undefined) => string;
  /** Vrai si le texte correspond à la recherche (accents, fautes simples, abréviations). */
  matches: (haystack: string | null | undefined, needle: string) => boolean;
  /** Recherche textuelle tolérante sans classement médical (motif, localité, acte, chirurgien). */
  matchesText: (haystack: string | null | undefined, needle: string) => boolean;
};

/**
 * Abréviations cliniques couramment utilisées dans le service et absentes du
 * référentiel : elles ne modifient aucune donnée, elles servent uniquement à
 * comprendre les libellés saisis et à retrouver les dossiers.
 * Les abréviations enregistrées en base restent prioritaires.
 */
const ABREVIATIONS_CLINIQUES: Record<string, string> = {
  ho: "HERNIE OMBILICALE",
  hi: "HERNIE INGUINALE",
  hid: "HERNIE INGUINALE",
  hig: "HERNIE INGUINALE",
  his: "HERNIE INGUINO SCROTALE",
  hio: "HERNIE OMBILICALE",
  "hernie ombilical": "HERNIE OMBILICALE",
  om: "OSTEOMYELITE",
  oma: "OSTEOMYELITE AIGUE",
  omc: "OSTEOMYELITE CHRONIQUE",
  mar: "MALFORMATION ANORECTALE",
  pcpv: "PIED BOT VARUS EQUIN",
  pbve: "PIED BOT VARUS EQUIN",
  vup: "VALVES DE L'URETRE POSTERIEUR",
  rvu: "REFLUX VESICO URETERAL",
  efs: "EPIPHYSIOLYSE FEMORALE SUPERIEURE",
  ilmi: "INEGALITE DE LONGUEUR DES MEMBRES INFERIEURS",
  iia: "INVAGINATION INTESTINALE AIGUE",
  sop: "SYNDROME POLYMALFORMATIF",
  tc: "TRAUMATISME CRANIEN",
  fx: "FRACTURE",
  fract: "FRACTURE",
  app: "APPENDICITE",
  dsd: "ANOMALIE DU DEVELOPPEMENT SEXUEL",
  ist: "INFECTION",
  iu: "INFECTION URINAIRE",
  cat: "CRYPTORCHIDIE",
  hlb: "HERNIE DE LA LIGNE BLANCHE",
  hisd: "HERNIE INGUINO SCROTALE",
  hisg: "HERNIE INGUINO SCROTALE",
  hcs: "HERNIE DE LA LIGNE BLANCHE",
  fsc: "FRACTURE SUPRACONDYLIENNE",
  avp: "ACCIDENT DE LA VOIE PUBLIQUE",
  tce: "TRAUMATISME CRANIO ENCEPHALIQUE",
  adl: "ADENOLYMPHITE",
  adp: "ADENOPATHIE",
  bt: "BRULURE THERMIQUE",
  ecmes: "EMBROCHAGE CENTRO MEDULLAIRE",
  ogi: "ORGANES GENITAUX INTERNES",
  oge: "ORGANES GENITAUX EXTERNES",
  amos: "ATTEINTE MUSCULO OSSEUSE",
  pcv: "PIED BOT VARUS EQUIN",
};

/**
 * Racines cliniques permettant de rattacher un diagnostic à un groupe
 * d'affections lorsque le libellé ne figure pas tel quel dans le référentiel.
 * L'ordre va du plus spécifique au plus général.
 */
const REGLES_GROUPE: { mots: string[]; groupes: string[] }[] = [
  { mots: ["hernie ombilicale", "ombilic", "omphalocele"], groupes: ["Hernie ombilicale", "Pathologies pariétales"] },
  { mots: ["hydrocele"], groupes: ["Hydrocèle", "Pathologies urologiques"] },
  { mots: ["brulure", "brulee", "echaudement"], groupes: ["Brûlures", "Traumatismes"] },
  { mots: ["fracture ouverte", "fx ouverte"], groupes: ["fracture ouverte", "Fracture"] },
  { mots: ["fracture", "fx", "motte de beurre", "fde", "decollement epiphysaire", "pseudarthrose", "cal vicieux", "retard de consolidation"], groupes: ["Fracture", "Pathologies orthopédiques"] },
  { mots: ["contusion"], groupes: ["contusion", "Traumatismes"] },
  { mots: ["myosite compliquee", "myosite arthrite"], groupes: ["Myosite compliquée d'arthrite", "Myosite"] },
  { mots: ["myosite"], groupes: ["Myosite", "Infections chirurgicales"] },
  { mots: ["arthrite", "osteoarthrite", "coxite", "sacroiliite", "caceoileite"], groupes: ["Arthrite", "Infections chirurgicales"] },
  { mots: ["ressaut", "ressault"], groupes: ["ressaut", "Pathologies orthopédiques"] },
  { mots: ["cicatrice", "cicatriciel", "bride", "cheloide"], groupes: ["Cicatrice"] },
  { mots: ["osteomyelite", "osteite", "abces", "phlegmon", "panaris", "cellulite", "dermo hypodermite", "fistule", "suppuration", "septicopyoremie", "surinfect", "pyomyosite", "adenophlegmon", "adenite", "adenolymphite", "infection", "septique", "gangrene"], groupes: ["Infections chirurgicales", "Infections"] },
  { mots: ["hernie inguinale", "hernie inguino", "hernie", "eventration", "laparoschisis", "parietal", "canal peritoneo"], groupes: ["Pathologies pariétales"] },
  { mots: ["appendicite", "appendicul", "plastron", "invagination", "occlusion", "peritonite", "prolapsus", "constipation", "hirschsprung", "hirschprung", "hirsprung", "anorectale", "malformation anorectale", "encopresie", "incontinence fecale", "polype", "stenose du pylore", "atresie", "choledoque", "rectal", "anal", "anus", "abdominal", "digestif", "volvulus", "megacolon", "fissure anale", "hemorroid", "soilling", "duplication digestive", "colostomie", "stomie", "meconium"], groupes: ["Pathologies digestives"] },
  { mots: ["phimosis", "phymosis", "posthite", "balanoposthite", "balanopostite", "cryptorchidie", "ectopie testiculaire", "hypospadias", "epispadias", "torsion", "testicul", "bourse", "penis", "penien", "verge", "prepuce", "uretre", "uretral", "vesical", "vessie", "miction", "mictionnel", "dysurie", "urinaire", "circoncision", "developpement sexuel", "ambiguite sexuelle", "varicocele", "reflux vesico", "genitaux", "genital", "enuresie"], groupes: ["Pathologies urologiques"] },
  { mots: ["rein", "renal", "nephro", "hydronephrose", "uretero", "pyelique", "jonction pyelo"], groupes: ["Patholigie Rénale", "Pathologies urologiques"] },
  { mots: ["neurologique", "hydrocephalie", "spina", "plexus brachial", "epilepsie", "paralysie", "spasticite", "cranien", "craniale", "encephalique", "cerebral", "meningo", "myelo", "convulsion"], groupes: ["Pathologie neurologique"] },
  { mots: ["tumeur", "tumoral", "kyste", "nephroblastome", "neuroblastome", "sarcome", "teratome", "lipome", "masse", "blastome", "lymphangiome", "hemangiome", "adenome", "lymphome", "exostose", "excroissance", "bourgeon", "tumefaction"], groupes: ["Tumeurs"] },
  { mots: ["malformation", "mal formation", "syndactylie", "polydactylie", "hexadactylie", "camptodactylie", "clinodactylie", "agenesie", "congenital", "congenitale", "pied bot", "varus equin", "genu varum", "genu valgum", "surnumeraire", "synostose", "syndrome polymalformatif", "polymalformatif", "duplication", "fente", "laryngomalacie", "coalescence", "coelescence", "maladie de blount", "blount"], groupes: ["Malformations congénitales"] },
  { mots: ["neonatal", "nouveau ne", "crise genitale", "omphalite"], groupes: ["Pathologies néonatales"] },
  { mots: ["gynecolog", "ovaire", "ovarien", "vulv", "synechie", "uterus", "hymen", "petites levres", "levres", "sein", "mammaire"], groupes: ["Pathologies gynécologiques"] },
  { mots: ["traumatisme", "trauma", "plaie", "morsure", "hematome", "corps etranger", "corp etranger", "ingestion", "entorse", "luxation", "amputation", "polytrauma", "accident", "voie publique", "chute", "ecrasement", "doigt de porte", "sevices", "brulure"], groupes: ["Traumatismes", "TRAUMATOLOGIE"] },
  { mots: ["orthoped", "boiterie", "boitrie", "epiphysiolyse", "raideur", "inegalite", "scoliose", "deformation", "pied equin", "torticolis", "necrose de la tete femorale", "instabilite", "elongation", "maladie constitutionnelle", "baving", "synovite", "gonalgie", "arthralgie", "douleur", "impotence", "pronation", "marche", "articul", "tendon", "apophysite", "osseuse", "osseux", "musculo", "tibia", "femur", "femoral", "humerus", "humerale", "radius", "cubitus", "clavicule", "cheville", "genou", "genoux", "coude", "poignet", "hanche", "epaule", "doigt", "orteil", "pouce", "index", "auriculaire", "main", "pied", "jambe", "bras", "cuisse", "mollet", "membre"], groupes: ["Pathologies orthopédiques"] },
  // Filet de sécurité : un diagnostic renseigné mais non reconnu reste
  // consultable via un groupe générique plutôt que d'être masqué.
  { mots: [""], groupes: ["Autres", "PHATOLOGIE CHIRURGICALE"] },
];

export function buildNormalizer(ds: Pick<Dataset, "pathologies" | "groupes" | "synonymes">): Normalizer {
  const reference = buildPathoGroupeIndex(ds.pathologies, ds.groupes, ds.synonymes);
  const syn = new Map<string, Synonyme>();
  for (const s of ds.synonymes) syn.set(normalizeLabel(s.terme), s);
  const ambiguousShortWords = new Set(["a", "au", "aux", "d", "de", "des", "du", "en", "et", "l", "la", "le", "les", "ou", "un", "une"]);
  const groupById = new Map(ds.groupes.map((g) => [g.id, g.nom] as const));
  const groupByName = new Map(ds.groupes.map((g) => [normalizeLabel(g.nom), g.nom] as const));
  const pathoGroup = new Map<string, string | null>();
  for (const p of ds.pathologies) pathoGroup.set(normalizeDiag(p.nom), p.groupe_id);
  const canonicalCache = new Map<string, { label: string; groupe: string | null }>();
  // Noms de référence normalisés une seule fois (≥ 8 caractères, du plus long au plus court) :
  // les recalculer pour chaque diagnostic rendait la page Recherche très lente.
  const pathoRefs = [...pathoGroup.entries()]
    .filter((e): e is [string, string] => !!e[1])
    .map(([name, gid]) => ({ n: normalizeLabel(name), gid }))
    .filter((r) => r.n.length >= 8)
    .sort((a, b) => b.n.length - a.n.length);

  /** Nom réel du groupe correspondant au premier candidat existant. */
  const resolveGroupName = (candidats: string[]): string | null => {
    for (const c of candidats) {
      const hit = groupByName.get(normalizeLabel(c));
      if (hit) return hit;
    }
    return null;
  };

  /** Expansion d'une abréviation (base de données prioritaire, puis liste clinique). */
  const labelsOf = (s: Synonyme) => s.libelle_normalise.split(/\s*[|;]\s*/).map((x) => x.trim().toUpperCase()).filter(Boolean);
  const expandAll = (key: string): string[] => {
    const dbSyn = syn.get(key);
    if (dbSyn) return labelsOf(dbSyn);
    const builtin = ABREVIATIONS_CLINIQUES[key];
    return builtin ? [builtin] : [];
  };
  const expand = (key: string): string | null => {
    const dbSyn = syn.get(key);
    if (dbSyn) return labelsOf(dbSyn)[0] ?? null;
    const builtin = ABREVIATIONS_CLINIQUES[key];
    return builtin ?? null;
  };

  /** Groupe déduit des racines cliniques du libellé. */
  const inferGroup = (normalized: string): string | null => {
    const motsLibelle = normalized.split(" ").filter(Boolean);
    // Racine présente telle quelle, ou approchante pour absorber les fautes
    // de frappe fréquentes (« CONRUSION », « APPENDICITE AIGUI »).
    // Les règles sont parcourues du plus spécifique au plus général.
    for (const regle of REGLES_GROUPE) {
      const trouve = regle.mots.some((m) => {
        if (normalized.includes(m)) return true;
        if (m.includes(" ") || m.length < 6) return false;
        const tol = m.length <= 8 ? 1 : 2;
        return motsLibelle.some((w) => Math.abs(w.length - m.length) <= tol && editDistance(w, m) <= tol);
      });
      if (trouve) {
        const g = resolveGroupName(regle.groupes);
        if (g) return g;
      }
    }
    return null;
  };

  /** Groupe issu du référentiel des pathologies, par rapprochement de libellé. */
  const groupFromPathologies = (label: string, base: string): string | null => {
    const direct = pathoGroup.get(label) ?? pathoGroup.get(base) ?? null;
    if (direct) return groupById.get(direct) ?? null;
    const key = normalizeLabel(label);
    // Le nom de référence doit être contenu dans le diagnostic saisi : le plus long l'emporte.
    for (const ref of pathoRefs) if (key.includes(ref.n)) return groupById.get(ref.gid) ?? null;
    return null;
  };

  const canonical = (raw: string | null | undefined): { label: string; groupe: string | null } => {
    const base = normalizeDiag(raw);
    const cached = canonicalCache.get(base);
    if (cached) return cached;
    if (base === "(non précisé)") return { label: base, groupe: null };
    const current = resolvePathoGroupe(base, reference);
    if (reference.pathoToGroupe.has(base) || (reference.synonymes.has(base) && reference.pathoToGroupe.has(current.patho))) {
      const result = { label: current.patho, groupe: current.groupe === "(sans groupe)" ? null : current.groupe };
      canonicalCache.set(base, result);
      return result;
    }
    // 1) synonyme exact sur le libellé entier
    const wholeKey = normalizeLabel(base);
    const whole = syn.get(wholeKey);
    if (whole) {
      const label = labelsOf(whole)[0] ?? base;
      const groupe = groupFromPathologies(label, base)
        ?? (whole.groupe_id ? groupById.get(whole.groupe_id) : null)
        ?? inferGroup(normalizeLabel(label));
      const result = { label, groupe };
      canonicalCache.set(base, result);
      return result;
    }
    const builtinWhole = ABREVIATIONS_CLINIQUES[wholeKey];
    if (builtinWhole) {
      const result = {
        label: builtinWhole,
        groupe: groupFromPathologies(builtinWhole, base) ?? inferGroup(normalizeLabel(builtinWhole)),
      };
      canonicalCache.set(base, result);
      return result;
    }
    // 2) remplacement mot à mot des abréviations connues (fx -> fracture)
    const words = base.split(" ").map((w) => {
      const key = normalizeLabel(w);
      // Un terme pouvant être un mot courant (« de », « le »...) n'est pas
      // développé au milieu d'un diagnostic. Les autres abréviations courtes
      // restent prises en charge (ex. « FX du fémur »).
      const m = ambiguousShortWords.has(key) ? null : expand(key);
      return m ?? w;
    });
    const label = words.join(" ").replace(/\s+/g, " ").trim();
    // 3) référentiel des pathologies, puis déduction par racines cliniques :
    //    aucun diagnostic renseigné ne doit rester sans groupe.
    const groupe = groupFromPathologies(label, base) ?? inferGroup(normalizeLabel(label));
    const result = { label, groupe };
    canonicalCache.set(base, result);
    return result;
  };

  const normalize = (raw: string | null | undefined) => canonical(raw).label;
  const groupOf = (raw: string | null | undefined) => canonical(raw).groupe ?? "(non classé)";

  const fuzzyTextMatch = (haystacks: string[], variants: string[]) => {
    for (const v of variants) {
      if (!v) continue;
      if (haystacks.some((h) => h.includes(v))) return true;
      const mots = v.split(" ").filter(Boolean);
      if (mots.length === 0) continue;
      const okDans = (h: string) => {
        const hMots = h.split(" ").filter(Boolean);
        return mots.every((m) => {
          if (h.includes(m)) return true;
          const tol = m.length <= 4 ? 0 : m.length <= 7 ? 1 : 2;
          if (tol === 0) return false;
          return hMots.some((w) => Math.abs(w.length - m.length) <= tol && editDistance(w, m) <= tol);
        });
      };
      if (haystacks.some(okDans)) return true;
    }
    return false;
  };

  const matchesText = (haystack: string | null | undefined, needle: string) => {
    const n = normalizeLabel(needle);
    if (!n) return true;
    const hay = normalizeLabel(haystack);
    if (!hay) return false;
    return fuzzyTextMatch([hay], [n]);
  };

  /**
   * Correspondance stricte et symétrique : la requête est d'abord ramenée à
   * ses libellés de référence (abréviation enregistrée → libellés), puis
   * recherchée comme expression entière dans le diagnostic normalisé (où les
   * abréviations sont déjà développées). Ainsi « HO », « ho » et « hernie
   * ombilicale » renvoient exactement les mêmes dossiers. Les fautes de
   * frappe ne sont jamais fusionnées automatiquement.
   */
  const phraseIn = (hay: string, phrase: string, allowPrefix: boolean) => {
    if (!hay || !phrase) return false;
    const h = ` ${hay} `;
    if (h.includes(` ${phrase} `)) return true;
    // L'ordre des mots est indifférent : chaque mot saisi doit figurer comme
    // mot entier (ou début de mot, ≥ 3 lettres) dans le diagnostic.
    const hMots = hay.split(" ");
    return phrase.split(" ").filter(Boolean).every((m) =>
      hMots.includes(m) || (allowPrefix && m.length >= 3 && hMots.some((w) => w.startsWith(m))));
  };
  const needleCache = new Map<string, string[]>();
  const needlePhrases = (n: string): { list: string[]; prefix: boolean } => {
    const exact = expandAll(n);
    if (exact.length) return { list: exact.map((l) => normalizeLabel(normalize(l))).filter(Boolean), prefix: true };
    let list = needleCache.get(n);
    if (!list) {
      list = [...new Set([normalizeLabel(normalize(n)), n].filter(Boolean))];
      needleCache.set(n, list);
    }
    return { list, prefix: true };
  };
  const matches = (haystack: string | null | undefined, needle: string) => {
    const n = normalizeLabel(needle);
    if (!n) return true;
    const hayNorm = normalizeLabel(normalize(haystack));
    if (!hayNorm) return false;
    const { list, prefix } = needlePhrases(n);
    return list.some((p) => phraseIn(hayNorm, p, prefix));
  };
  void fuzzyTextMatch;

  return { normalize, groupOf, matches, matchesText };
}

/* ------------------------------- Filtres -------------------------------- */

export type ClinicalFilters = {
  from: string; to: string;
  ageMin: string; ageMax: string; tranche: string;
  sexe: string; localite: string; provenance: string;
  motif: string; diagnostic: string; groupe: string;
  intervention: string; chirurgien: string;
  priseEnCharge: string; // "", "urgence", "programmee"
  statutHospit: string; // "", "en_cours", "cloturee"
  complication: string; // "", "oui", "non_renseigne"
  issue: string; // devenir
  type: string; // "", ROW_TYPES
  source: string; // "", "actuel", "archives"
};

export const EMPTY_FILTERS: ClinicalFilters = {
  from: "", to: "", ageMin: "", ageMax: "", tranche: "", sexe: "", localite: "", provenance: "",
  motif: "", diagnostic: "", groupe: "", intervention: "", chirurgien: "",
  priseEnCharge: "", statutHospit: "", complication: "", issue: "", type: "", source: "",
};

export type RowType = "Consultation" | "Hospitalisation" | "Mise en observation" | "Intervention" | "Consultation archivée";
export const ROW_TYPES: RowType[] = ["Consultation", "Hospitalisation", "Mise en observation", "Intervention", "Consultation archivée"];

export type ClinicalRow = {
  key: string;
  patient: Patient;
  type: RowType;
  date: string;
  motif: string;
  diagnostic: string;
  diagnosticNormalise: string;
  /** Diagnostic(s) secondaire(s) éventuel(s). */
  diagnosticSecondaire?: string;
  groupe: string;
  acte: string;
  chirurgien: string;
  urgence: boolean;
  statut: string;
  issue: string;
  complication: string | null;
  recordId: string;
  /** Vrai pour les enregistrements issus du registre des archives. */
  archive: boolean;
};

function ageYearsAt(dob: string | null, ref: string): number | null {
  if (!dob) return null;
  const d = new Date(dob), r = new Date(ref);
  if (isNaN(d.getTime()) || isNaN(r.getTime())) return null;
  let a = r.getFullYear() - d.getFullYear();
  const m = r.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && r.getDate() < d.getDate())) a--;
  return a < 0 ? null : a;
}

export function buildClinicalRows(ds: Dataset, nz: Normalizer): ClinicalRow[] {
  const byId = new Map(ds.patients.map((p) => [p.id, p] as const));
  const rows: ClinicalRow[] = [];
  for (const c of ds.consultations) {
    const p = byId.get(c.patient_id); if (!p) continue;
    rows.push({
      key: `c-${c.id}`, patient: p, type: "Consultation", date: c.date_consultation,
      motif: c.motif ?? "", diagnostic: c.diagnostic_principal ?? "",
      diagnosticSecondaire: ds.consDiagSecondaires?.[c.id] ?? "",
      diagnosticNormalise: nz.normalize(c.diagnostic_principal), groupe: nz.groupOf(c.diagnostic_principal),
      acte: "", chirurgien: "", urgence: /urgen/i.test(c.motif ?? ""), statut: c.statut,
      issue: "", complication: null, recordId: c.id, archive: false,
    });
  }
  for (const h of ds.hospitalisations) {
    const p = byId.get(h.patient_id); if (!p) continue;
    const diag = h.diagnostic_sortie || h.diagnostic_entree;
    rows.push({
      key: `h-${h.id}`, patient: p,
      type: h.type_sejour === "observation" ? "Mise en observation" : "Hospitalisation",
      date: h.date_entree, motif: h.motif ?? "", diagnostic: diag ?? "",
      diagnosticSecondaire: h.diagnostic_sortie && h.diagnostic_entree && h.diagnostic_entree !== h.diagnostic_sortie ? h.diagnostic_entree : "",
      diagnosticNormalise: nz.normalize(diag), groupe: nz.groupOf(diag),
      acte: "", chirurgien: "", urgence: /urgen/i.test(h.motif ?? ""),
      statut: h.date_sortie || h.hospitalization_status === "cloturee" ? "cloturee" : "en_cours",
      issue: h.devenir ?? "", complication: null, recordId: h.id, archive: false,
    });
  }
  const progByIntervention = new Map(ds.programmations.filter((p) => p.intervention_id).map((p) => [p.intervention_id!, p] as const));
  for (const i of ds.interventions) {
    const p = byId.get(i.patient_id); if (!p) continue;
    const diag = i.diagnostic_postop || i.diagnostic_preop;
    const prog = progByIntervention.get(i.id);
    rows.push({
      key: `i-${i.id}`, patient: p, type: "Intervention", date: i.date_operatoire,
      motif: i.type_intervention ?? "", diagnostic: diag ?? "",
      diagnosticSecondaire: i.diagnostic_postop && i.diagnostic_preop && i.diagnostic_preop !== i.diagnostic_postop ? i.diagnostic_preop : "",
      diagnosticNormalise: nz.normalize(diag), groupe: nz.groupOf(diag),
      acte: i.type_intervention ?? "", chirurgien: i.chirurgien ?? "",
      urgence: prog ? prog.express : true, statut: "realisee",
      issue: i.evolution ?? "", complication: i.complications, recordId: i.id, archive: false,
    });
  }
  // Consultations archivées (registre historique)
  for (const a of ds.archives) {
    const date = archiveDate(a);
    if (!date) continue;
    rows.push({
      key: `a-${a.id}`, patient: archiveAsPatient(a), type: "Consultation archivée", date,
      motif: "", diagnostic: a.diagnostic ?? "",
      diagnosticNormalise: nz.normalize(a.diagnostic), groupe: nz.groupOf(a.diagnostic),
      acte: "", chirurgien: "", urgence: false, statut: "archive",
      issue: "", complication: null, recordId: a.id, archive: true,
    });
  }
  rows.sort((a, b) => (a.date < b.date ? 1 : -1));
  return rows;
}

export function applyClinicalFilters(rows: ClinicalRow[], f: ClinicalFilters, nzRaw: Normalizer): ClinicalRow[] {
  // Mise en cache par libellé distinct : les mêmes textes reviennent des milliers de fois.
  const mk = (fn: (h: string | null | undefined, n: string) => boolean) => {
    const c = new Map<string, Map<string, boolean>>();
    return (h: string | null | undefined, n: string) => {
      let m = c.get(n); if (!m) { m = new Map(); c.set(n, m); }
      const k = h ?? "";
      let v = m.get(k); if (v === undefined) { v = fn(h, n); m.set(k, v); }
      return v;
    };
  };
  const nz = { matches: mk(nzRaw.matches), matchesText: mk(nzRaw.matchesText) };
  return rows.filter((r) => {
    if (f.from && r.date < f.from) return false;
    if (f.to && r.date > f.to) return false;
    if (f.sexe && r.patient.sexe !== f.sexe) return false;
    if (f.provenance && (r.patient.structure_reference ?? "") !== f.provenance) return false;
    if (f.tranche && trancheAtDate(r.patient.date_naissance, r.date, r.patient.tranche_age) !== f.tranche) return false;
    if (f.ageMin || f.ageMax) {
      const a = ageYearsAt(r.patient.date_naissance, r.date);
      if (a === null) return false;
      if (f.ageMin && a < Number(f.ageMin)) return false;
      if (f.ageMax && a > Number(f.ageMax)) return false;
    }
    if (f.localite && !nz.matchesText(r.patient.adresse, f.localite)) return false;
    if (f.motif && !nz.matchesText(r.motif, f.motif)) return false;
    if (f.diagnostic) {
      // Recherche limitée aux diagnostics principal et secondaire ; termes séparés par « ; » :
      // un dossier est retenu s'il contient au moins un des termes saisis.
      const terms = f.diagnostic.split(";").map((t) => t.trim()).filter(Boolean);
      if (terms.length && !terms.some((t) => nz.matches(r.diagnostic, t) || (!!r.diagnosticSecondaire && nz.matches(r.diagnosticSecondaire, t)))) return false;
    }
    if (f.groupe && r.groupe !== f.groupe) return false;
    if (f.intervention && !nz.matchesText(r.acte, f.intervention)) return false;
    if (f.chirurgien && !nz.matchesText(r.chirurgien, f.chirurgien)) return false;
    if (f.priseEnCharge === "urgence" && !r.urgence) return false;
    if (f.priseEnCharge === "programmee" && r.urgence) return false;
    if (f.type && r.type !== f.type) return false;
    if (f.source === "actuel" && r.archive) return false;
    if (f.source === "archives" && !r.archive) return false;
    if (f.statutHospit) {
      if (r.type !== "Hospitalisation" && r.type !== "Mise en observation") return false;
      if (r.statut !== f.statutHospit) return false;
    }
    if (f.complication === "oui" && !(r.complication ?? "").trim()) return false;
    if (f.complication === "non_renseigne" && (r.complication ?? "").trim()) return false;
    if (f.issue && r.issue !== f.issue) return false;
    return true;
  });
}

/* ----------------------------- Statistiques ----------------------------- */

export type Counted = { label: string; value: number };
export type Rate = { numerateur: number; denominateur: number; formule: string } | null;

export type Stats = {
  periode: { from: string; to: string };
  consultations: { total: number; nouveaux: number; suivi: number; urgences: number; motifs: Counted[]; patientsUniques: number; archivees: number; actuelles: number; delaiMoyen: number | null; delaiN: number; sexeRatio: number | null; garcons: number; filles: number };
  patients: { tranches: Counted[]; sexes: Counted[]; localites: Counted[]; provenances: Counted[] };
  affections: { diagnostics: Counted[]; groupes: Counted[] };
  hospitalisations: { admissions: number; journees: number; dms: number | null; occupation: Rate; litsConfigures: number };
  interventions: { programmees: number; realisees: number; urgentes: number; annulees: number; reportees: number; actes: Counted[]; motifsAnnulation: Counted[] };
  delais: { consultationIntervention: number | null; consultationInterventionN: number; admissionUrgence: number | null; admissionUrgenceN: number };
  suivi: { complications: Rate; reprises: number; reAdmissions: number; deces: number; rdvHonores: number; rdvManques: number; suiviPostopN: number };
  qualite: { dossiersIncomplets: number; diagnosticsNonNormalises: number; crAbsents: number; issuesNonRenseignees: number };
  courbe: { mois: string; consultations: number; hospitalisations: number; interventions: number }[];
};

function topCount(values: (string | null | undefined)[], limit = 10): Counted[] {
  const m = new Map<string, number>();
  for (const v of values) {
    const k = (v ?? "").trim();
    if (!k) continue;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, limit);
}

/** Nombre de jours documenté entre la survenue et la consultation. */
export function consultationDelayDays(c: Consultation): number | null {
  if (!c.date_survenue || !c.date_consultation) return null;
  const days = (new Date(c.date_consultation).getTime() - new Date(c.date_survenue).getTime()) / 86_400_000;
  return Number.isFinite(days) && days >= 0 ? Math.round(days) : null;
}

const inRange = (d: string, from: string, to: string) => (!from || d >= from) && (!to || d <= to);

export type StatsOptions = {
  /** Tranche d'âge (clé TrancheCons) ; vide = toutes. */
  tranche?: string;
  /** Type d'événement ; vide = tous. */
  type?: string;
  /** "actuel" = données de l'application, "archives" = registre archivé, vide = les deux. */
  source?: string;
  /** Affections à monitorer (au moins une doit correspondre) ; vide = toutes. */
  affections?: string[];
};

export function computeStats(ds: Dataset, nz: Normalizer, from: string, to: string, opts: StatsOptions = {}): Stats {
  const byId = new Map(ds.patients.map((p) => [p.id, p] as const));
  const tr = opts.tranche ?? "";
  const ty = opts.type ?? "";
  const src = opts.source ?? "";
  const aff = (opts.affections ?? []).map((a) => a.trim()).filter(Boolean);
  const keepDiag = (...d: (string | null | undefined)[]) =>
    !aff.length || aff.some((t) => d.some((x) => !!x && nz.matches(x, t)));
  const keepTranche = (patientId: string, date: string) => {
    if (!tr) return true;
    const p = byId.get(patientId);
    return trancheAtDate(p?.date_naissance ?? null, date, p?.tranche_age) === tr;
  };
  const keepType = (t: RowType) => !ty || ty === t;

  const cons = src === "archives" || !keepType("Consultation")
    ? []
    : ds.consultations.filter((c) => inRange(c.date_consultation, from, to) && keepTranche(c.patient_id, c.date_consultation) && keepDiag(c.diagnostic_principal));
  const archives = src === "actuel" || !keepType("Consultation archivée")
    ? []
    : ds.archives.filter((a) => {
        const d = archiveDate(a);
        // Sans période choisie, les archives sans année sont conservées.
        if (!d) { if (from || to) return false; }
        else if (!inRange(d, from, to)) return false;
        if (!keepDiag(a.diagnostic)) return false;
        return !tr || trancheFromMonths(a.age_mois) === tr;
      });
  const hosp = src === "archives" || !(keepType("Hospitalisation") || keepType("Mise en observation"))
    ? []
    : ds.hospitalisations.filter((h) =>
        inRange(h.date_entree, from, to) && !h.pending_admission && keepTranche(h.patient_id, h.date_entree)
        && keepDiag(h.diagnostic_entree, h.diagnostic_sortie)
        && (!ty || (ty === "Mise en observation" ? h.type_sejour === "observation" : h.type_sejour !== "observation")));
  const inter = src === "archives" || !keepType("Intervention")
    ? []
    : ds.interventions.filter((i) => inRange(i.date_operatoire, from, to) && keepTranche(i.patient_id, i.date_operatoire) && keepDiag(i.diagnostic_preop, i.diagnostic_postop));
  const prog = src === "archives" || !keepType("Intervention")
    ? []
    : ds.programmations.filter((p) => inRange(p.date_prevue, from, to) && keepTranche(p.patient_id, p.date_prevue) && keepDiag((p as { diagnostic?: string | null }).diagnostic));
  const rdv = src === "archives" ? [] : ds.rendezVous.filter((r) => inRange(r.date_rdv, from, to));

  // Nouveaux patients : première consultation enregistrée du patient dans la période
  const firstCons = new Map<string, string>();
  for (const c of ds.consultations) {
    const cur = firstCons.get(c.patient_id);
    if (!cur || c.date_consultation < cur) firstCons.set(c.patient_id, c.date_consultation);
  }
  let nouveaux = 0;
  for (const c of cons) if (firstCons.get(c.patient_id) === c.date_consultation) nouveaux++;
  const delaisCons = cons.map(consultationDelayDays).filter((d): d is number => d !== null);
  const garcons = cons.filter((c) => byId.get(c.patient_id)?.sexe === "M").length + archives.filter((a) => a.sexe === "M").length;
  const filles = cons.filter((c) => byId.get(c.patient_id)?.sexe === "F").length + archives.filter((a) => a.sexe === "F").length;

  // Patients distincts du registre archivé : dédoublonnés par numéro de dossier quand il existe.
  const archivesPatients = new Set(archives.map((a) => (a.numero_dossier?.trim() ? `d:${a.numero_dossier.trim().toLowerCase()}` : `i:${a.id}`))).size;

  // Hospitalisations
  const journees = hosp.reduce((sum, h) => {
    const end = h.date_sortie ? new Date(h.date_sortie) : new Date();
    const start = new Date(h.date_entree);
    return sum + Math.max(0, Math.round((end.getTime() - start.getTime()) / 86_400_000));
  }, 0);
  const closed = hosp.filter((h) => h.date_sortie);
  const dms = closed.length
    ? closed.reduce((s, h) => s + Math.max(0, Math.round((new Date(h.date_sortie!).getTime() - new Date(h.date_entree).getTime()) / 86_400_000)), 0) / closed.length
    : null;
  const lits = ds.beds.filter((b) => b.status !== "hors_service").length;
  const jours = from && to ? Math.max(1, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000) + 1) : 0;
  const occupation: Rate = lits > 0 && jours > 0
    ? { numerateur: journees, denominateur: lits * jours, formule: "journées d'hospitalisation ÷ (lits disponibles × jours de la période)" }
    : null;

  // Interventions / programmation
  const annulees = prog.filter((p) => p.statut === "annule");
  const reportees = prog.filter((p) => p.statut === "reporte");
  const progByIntervention = new Map(ds.programmations.filter((p) => p.intervention_id).map((p) => [p.intervention_id!, p] as const));
  const urgentes = inter.filter((i) => !progByIntervention.has(i.id) || progByIntervention.get(i.id)!.express);

  // Délais
  const consByPatient = new Map<string, string[]>();
  for (const c of ds.consultations) {
    const arr = consByPatient.get(c.patient_id) ?? [];
    arr.push(c.date_consultation); consByPatient.set(c.patient_id, arr);
  }
  const delaisProg: number[] = [];
  for (const p of prog.filter((x) => x.statut === "realise" || x.intervention_id)) {
    const dates = (consByPatient.get(p.patient_id) ?? []).filter((d) => d <= p.date_prevue).sort();
    const last = dates[dates.length - 1];
    if (last) delaisProg.push(Math.round((new Date(p.date_prevue).getTime() - new Date(last).getTime()) / 86_400_000));
  }
  const delaisUrg: number[] = [];
  const hospById = new Map(ds.hospitalisations.map((h) => [h.id, h] as const));
  for (const i of urgentes) {
    const h = i.hospitalisation_id ? hospById.get(i.hospitalisation_id) : undefined;
    if (h) delaisUrg.push(Math.max(0, Math.round((new Date(i.date_operatoire).getTime() - new Date(h.date_entree).getTime()) / 86_400_000)));
  }
  const moyenne = (a: number[]) => (a.length ? Math.round((a.reduce((s, v) => s + v, 0) / a.length) * 10) / 10 : null);

  // Suivi
  const suivis = inter.filter((i) => (i.complications ?? "").trim() || i.evolution);
  const complications: Rate = suivis.length
    ? { numerateur: inter.filter((i) => (i.complications ?? "").trim()).length, denominateur: suivis.length, formule: "interventions avec complication documentée ÷ interventions avec suites renseignées" }
    : null;
  const interByPatient = new Map<string, number>();
  for (const i of inter) interByPatient.set(i.patient_id, (interByPatient.get(i.patient_id) ?? 0) + 1);
  const reprises = [...interByPatient.values()].filter((n) => n > 1).length;
  const hospByPatient = new Map<string, number>();
  for (const h of hosp) hospByPatient.set(h.patient_id, (hospByPatient.get(h.patient_id) ?? 0) + 1);
  const reAdmissions = [...hospByPatient.values()].filter((n) => n > 1).length;
  const deces = hosp.filter((h) => h.devenir === "decede" || isDecesHospitalisation(h.discharge_reason)).length + cons.filter((c) => isDecesConsultation(c.statut)).length;

  // Qualité des données
  const dossiersIncomplets = ds.patients.filter((p) => !p.date_naissance || !p.telephone_parent || !p.adresse).length;
  const diagnosticsNonNormalises = cons.filter((c) => nz.groupOf(c.diagnostic_principal) === "(non classé)" && (c.diagnostic_principal ?? "").trim()).length;
  const crAbsents = inter.filter((i) => !(i.compte_rendu ?? "").trim()).length;
  const issuesNonRenseignees = hosp.filter((h) => h.date_sortie && !h.devenir).length;

  // Courbe mensuelle
  const months = new Map<string, { consultations: number; hospitalisations: number; interventions: number }>();
  const bump = (d: string, k: "consultations" | "hospitalisations" | "interventions") => {
    const m = d.slice(0, 7);
    const cur = months.get(m) ?? { consultations: 0, hospitalisations: 0, interventions: 0 };
    cur[k]++; months.set(m, cur);
  };
  cons.forEach((c) => bump(c.date_consultation, "consultations"));
  hosp.forEach((h) => bump(h.date_entree, "hospitalisations"));
  inter.forEach((i) => bump(i.date_operatoire, "interventions"));

  return {
    periode: { from, to },
    consultations: {
      total: cons.length + archives.length, actuelles: cons.length, archivees: archives.length,
      nouveaux, suivi: cons.length - nouveaux,
      urgences: cons.filter((c) => /urgen/i.test(c.motif ?? "")).length,
       motifs: topCount(cons.map((c) => c.motif), 20),
      patientsUniques: new Set(cons.map((c) => c.patient_id)).size + archivesPatients,
       delaiMoyen: delaisCons.length ? Math.round(delaisCons.reduce((s, d) => s + d, 0) / delaisCons.length * 10) / 10 : null,
       delaiN: delaisCons.length, sexeRatio: filles ? Math.round(garcons / filles * 100) / 100 : null, garcons, filles,
    },
    patients: {
      tranches: (Object.keys(TRANCHE_LABEL) as TrancheCons[]).map((t) => ({
        label: TRANCHE_LABEL[t],
        value: cons.filter((c) => trancheAtDate(byId.get(c.patient_id)?.date_naissance ?? null, c.date_consultation, byId.get(c.patient_id)?.tranche_age) === t).length
          + archives.filter((a) => trancheFromMonths(a.age_mois) === t).length,
      })).filter((x) => x.value > 0),
      // Comptages par consultation (et non par patient) pour rester cohérents avec le total.
      sexes: topCount([
        ...cons.map((c) => { const p = byId.get(c.patient_id); return p ? SEXE_LABEL[p.sexe] ?? p.sexe : null; }),
        ...archives.map((a) => (a.sexe === "M" ? SEXE_LABEL.M : a.sexe === "F" ? SEXE_LABEL.F : SEXE_LABEL.I)),
      ], 5),
      localites: topCount([...cons.map((c) => byId.get(c.patient_id)?.adresse ?? null), ...archives.map((a) => a.adresse)]),
      provenances: topCount(cons.map((c) => { const p = byId.get(c.patient_id); return p?.structure_reference ? PROVENANCE_LABEL[p.structure_reference] ?? p.structure_reference : null; }), 8),
    },
    affections: {
      diagnostics: topCount([
        ...cons.map((c) => nz.normalize(c.diagnostic_principal)),
        ...hosp.map((h) => nz.normalize(h.diagnostic_sortie || h.diagnostic_entree)),
        ...archives.map((a) => nz.normalize(a.diagnostic)),
      ].filter((d) => d !== "(non précisé)")),
      groupes: topCount([
        ...cons.map((c) => nz.groupOf(c.diagnostic_principal)),
        ...hosp.map((h) => nz.groupOf(h.diagnostic_sortie || h.diagnostic_entree)),
        ...archives.map((a) => nz.groupOf(a.diagnostic)),
      ]),
    },
    hospitalisations: { admissions: hosp.length, journees, dms: dms === null ? null : Math.round(dms * 10) / 10, occupation, litsConfigures: lits },
    interventions: {
      programmees: prog.length, realisees: inter.length, urgentes: urgentes.length,
      annulees: annulees.length, reportees: reportees.length,
      actes: topCount(inter.map((i) => i.type_intervention)),
      motifsAnnulation: topCount([...annulees, ...reportees].map((p) => p.commentaire)),
    },
    delais: {
      consultationIntervention: moyenne(delaisProg), consultationInterventionN: delaisProg.length,
      admissionUrgence: moyenne(delaisUrg), admissionUrgenceN: delaisUrg.length,
    },
    suivi: {
      complications, reprises, reAdmissions, deces,
      rdvHonores: rdv.filter((r) => r.statut === "honore").length,
      rdvManques: rdv.filter((r) => r.statut === "annule" || (r.statut === "prevu" && r.date_rdv < new Date().toISOString().slice(0, 10))).length,
      suiviPostopN: suivis.length,
    },
    qualite: { dossiersIncomplets, diagnosticsNonNormalises, crAbsents, issuesNonRenseignees },
    courbe: [...months.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([mois, v]) => ({ mois, ...v })),
  };
}

export function periodePreset(preset: string): { from: string; to: string } {
  const now = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  switch (preset) {
    case "jour": return { from: iso(now), to: iso(now) };
    case "mois": return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(now) };
    case "trimestre": return { from: iso(new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1)), to: iso(now) };
    case "annee": return { from: iso(new Date(now.getFullYear(), 0, 1)), to: iso(now) };
    default: return { from: "", to: "" };
  }
}
