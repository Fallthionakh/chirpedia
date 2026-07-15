// Catalogue des fonctionnalités personnalisables par utilisateur.
// Chaque clé est mappée à une ou plusieurs permissions du rôle.
import type { Permission } from "@/lib/permissions";

export type FeatureAccess = "none" | "read" | "write";

export type FeatureDef = {
  key: string;
  label: string;
  group: string;
  readPerm: Permission;
  writePerm?: Permission;
};

export const FEATURES: FeatureDef[] = [
  { key: "dashboard", label: "Tableau de bord", group: "Pilotage", readPerm: "dashboard.view" },

  { key: "patients.list", label: "Liste des patients", group: "Patients", readPerm: "patients.read", writePerm: "patients.write" },
  { key: "patients.create", label: "Créer un patient", group: "Patients", readPerm: "patients.write", writePerm: "patients.write" },
  { key: "patients.delete", label: "Supprimer un patient", group: "Patients", readPerm: "patients.delete", writePerm: "patients.delete" },

  { key: "consultations.list", label: "Liste des consultations", group: "Consultations", readPerm: "consultations.read", writePerm: "consultations.write" },
  { key: "consultations.create", label: "Créer / modifier une consultation", group: "Consultations", readPerm: "consultations.write", writePerm: "consultations.write" },
  { key: "consultations.delete", label: "Supprimer une consultation", group: "Consultations", readPerm: "consultations.delete", writePerm: "consultations.delete" },

  { key: "hospitalisations.list", label: "Liste des hospitalisations", group: "Hospitalisations", readPerm: "hospitalisations.read", writePerm: "hospitalisations.write" },
  { key: "hospitalisations.create", label: "Créer / modifier une hospitalisation", group: "Hospitalisations", readPerm: "hospitalisations.write", writePerm: "hospitalisations.write" },
  { key: "hospitalisations.exeat", label: "Exeat / sortie", group: "Hospitalisations", readPerm: "exeat.write", writePerm: "exeat.write" },
  { key: "hospitalisations.delete", label: "Supprimer une hospitalisation", group: "Hospitalisations", readPerm: "hospitalisations.delete", writePerm: "hospitalisations.delete" },
  { key: "surveillance", label: "Surveillance", group: "Hospitalisations", readPerm: "surveillance.read", writePerm: "surveillance.write" },
  { key: "lits", label: "Gestion des lits", group: "Hospitalisations", readPerm: "lits.read", writePerm: "lits.manage" },

  { key: "vpa.list", label: "Liste VPA", group: "VPA", readPerm: "vpa.read", writePerm: "vpa.manage" },
  { key: "vpa.request", label: "Demander une VPA", group: "VPA", readPerm: "vpa.request", writePerm: "vpa.request" },
  { key: "vpa.manage", label: "Planifier / valider une VPA", group: "VPA", readPerm: "vpa.manage", writePerm: "vpa.manage" },
  { key: "vpa.exams", label: "Examens VPA", group: "VPA", readPerm: "vpa.exams", writePerm: "vpa.exams" },

  { key: "programme", label: "Programme opératoire", group: "Bloc", readPerm: "programme.read", writePerm: "programme.write" },
  { key: "interventions.list", label: "Liste des interventions", group: "Bloc", readPerm: "interventions.read", writePerm: "interventions.write" },
  { key: "interventions.create", label: "Créer / modifier une intervention", group: "Bloc", readPerm: "interventions.write", writePerm: "interventions.write" },
  { key: "interventions.validate", label: "Valider une intervention", group: "Bloc", readPerm: "interventions.validate", writePerm: "interventions.validate" },
  { key: "operative_reports", label: "Comptes rendus opératoires", group: "Bloc", readPerm: "operative_reports.read", writePerm: "operative_reports.write" },
  { key: "interventions.delete", label: "Supprimer une intervention", group: "Bloc", readPerm: "interventions.delete", writePerm: "interventions.delete" },

  { key: "rdv", label: "Rendez-vous / Agenda", group: "Rendez-vous", readPerm: "rdv.read", writePerm: "rdv.write" },

  { key: "prescriptions", label: "Prescriptions", group: "Prescriptions & Examens", readPerm: "prescriptions.read", writePerm: "prescriptions.write" },
  { key: "examens", label: "Examens", group: "Prescriptions & Examens", readPerm: "examens.read", writePerm: "examens.write" },

  { key: "pathologies", label: "Pathologies", group: "Référentiels", readPerm: "pathologies.read", writePerm: "pathologies.write" },

  { key: "rapports", label: "Rapports", group: "Rapports", readPerm: "rapports.view" },

  { key: "admin.users", label: "Gestion des utilisateurs", group: "Administration", readPerm: "admin.users", writePerm: "admin.users" },
  { key: "admin.audit", label: "Journal d'audit", group: "Administration", readPerm: "audit.view" },
  { key: "admin.trash", label: "Corbeille / Suppressions", group: "Administration", readPerm: "audit.view" },
  { key: "admin.settings", label: "Paramètres", group: "Administration", readPerm: "admin.settings", writePerm: "admin.settings" },
];

export const FEATURE_GROUPS = Array.from(new Set(FEATURES.map((f) => f.group)));

export function featureFromKey(k: string): FeatureDef | undefined {
  return FEATURES.find((f) => f.key === k);
}
