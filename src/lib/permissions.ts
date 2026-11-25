// Source de vérité des permissions front. Les RLS Supabase restent
// la garde de sécurité côté serveur.

export const ROLES = [
  "administrateur",
  "chirurgien",
  "medecin_anesthesiste",
  "infirmier",
  "technicien_radiologie",
  "secretaire",
  "archiviste",
  "ssi",
] as const;
export type AppRole = (typeof ROLES)[number];

export const ROLE_LABELS: Record<AppRole, string> = {
  administrateur: "Administrateur",
  chirurgien: "Chirurgien pédiatre",
  medecin_anesthesiste: "Médecin anesthésiste-réanimateur",
  infirmier: "Infirmier(ère)",
  technicien_radiologie: "Technicien de radiologie",
  secretaire: "Secrétaire médicale",
  archiviste: "Archiviste / Statisticien",
  ssi: "SSI (Système d'information sanitaire)",
};

export const ROLE_DESCRIPTIONS: Record<AppRole, string> = {
  administrateur: "Accès complet à toutes les fonctionnalités.",
  chirurgien: "Consultations, dossiers patients, hospitalisations, interventions, comptes rendus, prescriptions, demandes VPA.",
  medecin_anesthesiste: "Accès complet au menu hors Administration : patients, consultations, hospitalisations, bloc, VPA, rapports et archives.",
  infirmier: "Patients, hospitalisations, surveillance, lits, bloc et VPA, rapports. Sans consultations, recherche, référentiels, archives ni administration.",
  technicien_radiologie: "Examens radiologiques et comptes rendus.",
  secretaire: "Création de dossiers, recherche patients, rendez-vous, admissions.",
  archiviste: "Consultation des dossiers, rapports et statistiques en lecture seule.",
  ssi: "Rapports (consultations, hospitalisations, mises en observation) et archives en lecture seule, avec exports Excel, CSV et PDF.",
};



export type Permission =
  | "dashboard.view"
  | "patients.read" | "patients.write" | "patients.delete"
  | "consultations.read" | "consultations.write" | "consultations.delete"
  | "hospitalisations.read" | "hospitalisations.write" | "hospitalisations.delete"
  | "surveillance.read" | "surveillance.write"
  | "exeat.write"
  | "interventions.read" | "interventions.write" | "interventions.delete" | "interventions.validate"
  | "operative_reports.read" | "operative_reports.write"
  | "prescriptions.read" | "prescriptions.write"
  | "examens.read" | "examens.write"
  | "lits.read" | "lits.manage"
  | "rdv.read" | "rdv.write"
  | "pathologies.read" | "pathologies.write"
  | "programme.read" | "programme.write"
  | "vpa.read" | "vpa.request" | "vpa.manage" | "vpa.exams"
  | "rapports.view"
  | "recherche.view" | "recherche.nominatif" | "recherche.admin"
  | "archives.read" | "biologie.manage"
  | "admin.users" | "admin.settings" | "audit.view"
  | "rh.manage";

const ALL: Permission[] = [
  "dashboard.view",
  "patients.read","patients.write","patients.delete",
  "consultations.read","consultations.write","consultations.delete",
  "hospitalisations.read","hospitalisations.write","hospitalisations.delete",
  "surveillance.read","surveillance.write",
  "exeat.write",
  "interventions.read","interventions.write","interventions.delete","interventions.validate",
  "operative_reports.read","operative_reports.write",
  "prescriptions.read","prescriptions.write",
  "examens.read","examens.write",
  "lits.read","lits.manage",
  "rdv.read","rdv.write",
  "pathologies.read","pathologies.write",
  "programme.read","programme.write",
  "vpa.read","vpa.request","vpa.manage","vpa.exams",
  "rapports.view",
  "recherche.view","recherche.nominatif","recherche.admin",
  "archives.read","biologie.manage",
  "admin.users","admin.settings","audit.view",
  "rh.manage",
];


export const ROLE_PERMISSIONS: Record<AppRole, Permission[]> = {
  administrateur: ALL,
  chirurgien: [
    "dashboard.view",
    "patients.read","patients.write",
    "consultations.read","consultations.write",
    "hospitalisations.read","hospitalisations.write",
    "surveillance.read","surveillance.write",
    "exeat.write",
    "interventions.read","interventions.write","interventions.validate",
    "operative_reports.read","operative_reports.write",
    "prescriptions.read","prescriptions.write",
    "examens.read","examens.write",
    "lits.read",
    "rdv.read","rdv.write",
    "pathologies.read","pathologies.write",
    "programme.read","programme.write",
    "vpa.read","vpa.request",
    "rapports.view",
    "archives.read","biologie.manage",
    "recherche.view","recherche.nominatif",
    "rh.manage",
  ],
  medecin_anesthesiste: [
    "dashboard.view",
    "patients.read","patients.write",
    "consultations.read","consultations.write",
    "hospitalisations.read","hospitalisations.write",
    "surveillance.read","surveillance.write",
    "exeat.write",
    "interventions.read","interventions.write",
    "operative_reports.read","operative_reports.write",
    "prescriptions.read","prescriptions.write",
    "examens.read","examens.write",
    "lits.read",
    "rdv.read","rdv.write",
    "pathologies.read","pathologies.write",
    "programme.read","programme.write",
    "vpa.read","vpa.manage","vpa.exams","vpa.request",
    "rapports.view",
    "archives.read","biologie.manage",
    "recherche.view","recherche.nominatif",
  ],
  infirmier: [
    "dashboard.view",
    "patients.read",
    "hospitalisations.read","hospitalisations.write",
    "surveillance.read","surveillance.write",
    "prescriptions.read",
    "lits.read","lits.manage",
    "examens.read",
    "interventions.read",
    "programme.read",
    "vpa.read","vpa.exams",
    "rapports.view",
  ],
  technicien_radiologie: [
    "dashboard.view",
    "patients.read",
    "examens.read","examens.write",
    "vpa.read","vpa.exams",
  ],

  secretaire: [
    "dashboard.view",
    "patients.read","patients.write",
    "rdv.read","rdv.write",
    "hospitalisations.read","hospitalisations.write",
    "programme.read","programme.write",
    "interventions.read",
    "recherche.view","recherche.nominatif",
  ],
  archiviste: [
    "dashboard.view",
    "patients.read",
    "consultations.read",
    "hospitalisations.read",
    "interventions.read",
    "operative_reports.read",
    "examens.read",
    "vpa.read",
    "rapports.view",
    "archives.read",
    "recherche.view","recherche.nominatif",
  ],
  ssi: [
    "rapports.view",
    "archives.read",
    "recherche.view",
  ],

};


export function hasPermission(roles: string[], perm: Permission): boolean {
  for (const r of roles) {
    const perms = ROLE_PERMISSIONS[r as AppRole];
    if (perms && perms.includes(perm)) return true;
  }
  return false;
}

export function hasAnyPermission(roles: string[], perms: Permission[]): boolean {
  return perms.some((p) => hasPermission(roles, p));
}
