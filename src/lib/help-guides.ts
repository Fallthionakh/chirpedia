// Contenu de la rubrique Aide : guides par page, consultables et recherchables.
export type HelpGuide = { path: string; title: string; intro: string; steps: string[] };

export const HELP_GUIDES: HelpGuide[] = [
  { path: "/dashboard", title: "Tableau de bord", intro: "Vue d'ensemble de l'activité du service.", steps: ["Choisissez la période en haut pour mettre à jour les chiffres.", "Cliquez sur une pastille pour voir la liste détaillée.", "Consultez l'agenda des prochains rendez-vous et agissez directement (valider, reporter, annuler)."] },
  { path: "/recherche", title: "Recherche et statistiques", intro: "Retrouvez des dossiers et analysez l'activité (actuels et archives).", steps: ["Saisissez une affection/diagnostic (plusieurs termes séparés par un point-virgule).", "Choisissez le type de période, l'âge ou la tranche d'âge, puis lancez la recherche.", "Onglet Statistiques : sélectionnez les affections à suivre ; cliquez sur une pastille pour ouvrir le détail.", "Exportez les résultats en CSV/Excel."] },
  { path: "/patients", title: "Patients", intro: "Liste de tous les patients enregistrés.", steps: ["Utilisez la barre de recherche (nom, n° dossier, téléphone…).", "Filtrez par sexe, tranche d'âge ou date d'enregistrement.", "« Nouveau patient » pour créer un dossier : les doublons sont signalés automatiquement.", "Icône œil = dossier complet ; crayon = modifier."] },
  { path: "/consultations", title: "Consultations", intro: "Enregistrement et suivi des consultations.", steps: ["« Nouvelle consultation » : choisissez le patient puis remplissez motif, constantes, poids et diagnostic.", "À la clôture, orientez vers hospitalisation, VPA ou rendez-vous.", "Ouvrez une consultation pour voir, imprimer ou télécharger son résumé."] },
  { path: "/hospitalisations", title: "Hospitalisations", intro: "Suivi des patients hospitalisés.", steps: ["Créez une hospitalisation en choisissant obligatoirement un lit.", "Dans la fiche : constantes, traitements, consignes et exéat.", "À la sortie, générez l'ordonnance de sortie et le résumé d'hospitalisation."] },
  { path: "/observations", title: "Mises en observation", intro: "Séjours courts de surveillance.", steps: ["Créez une mise en observation comme une hospitalisation.", "Renseignez surveillance et traitements.", "Clôturez avec le devenir du patient."] },
  { path: "/lits", title: "Lits", intro: "Plan des lits et gestion des patients installés.", steps: ["Lit libre : bouton « Accueil » pour installer un patient.", "Lit occupé : pastilles jaune (à faire), rouge (en retard), vert (fait).", "Bouton « Consignes » pour noter des actions à réaliser ; transfert possible vers un autre lit."] },
  { path: "/consignes", title: "Consignes", intro: "Actions à réaliser pour les patients hospitalisés.", steps: ["Recherchez un patient par nom, diagnostic ou consigne.", "Filtrez par statut : à faire, en retard, effectué.", "Cliquez sur une consigne pour la marquer effectuée ou la modifier."] },
  { path: "/programme-operatoire", title: "Programme opératoire", intro: "Planification des interventions.", steps: ["Programmez les patients déclarés « Apte » en VPA.", "Utilisez « Express » pour une programmation rapide.", "L'alerte « SANG » signale un besoin de sang ; exportez le programme en PDF."] },
  { path: "/interventions", title: "Interventions", intro: "Comptes rendus opératoires.", steps: ["Créez une intervention : les données VPA sont pré-remplies.", "Ajoutez plusieurs actes, documents et photos.", "Bouton « Modifier » pour corriger un compte rendu."] },
  { path: "/vpa", title: "Visite pré-anesthésique", intro: "Demandes et fiches VPA.", steps: ["Une seule demande active par patient.", "Statuts : programmé → rendez-vous fixé → en attente → validé.", "Remplissez la fiche VPA et concluez sur l'aptitude ; exportez en PDF."] },
  { path: "/pathologies", title: "Pathologies", intro: "Référentiel des affections et groupes.", steps: ["Recherchez une pathologie.", "Ajoutez ou corrigez un libellé et son groupe.", "Ces libellés alimentent les listes et les rapports."] },
  { path: "/referentiel-biologique", title: "Référentiel biologique", intro: "Fourchettes normales des examens de laboratoire.", steps: ["Définissez pour chaque examen l'unité, la valeur min et la valeur max.", "Les seuils d'urgence bas/haut sont facultatifs : ils déclenchent une alerte critique.", "Les valeurs hors normes sont surlignées en rouge dans les fiches."] },
  { path: "/rapports/consultations", title: "Rapport consultations", intro: "Bilan chiffré des consultations.", steps: ["Choisissez la période et les filtres.", "Cliquez sur une pastille ou une cellule pour voir les patients.", "Exportez en Excel/PDF."] },
  { path: "/rapports/hospitalisations", title: "Rapport hospitalisations", intro: "Bilan des séjours hospitaliers.", steps: ["Choisissez la période.", "Consultez les totaux par diagnostic et groupe.", "Exportez le rapport."] },
  { path: "/rapports/observations", title: "Rapport mises en observation", intro: "Bilan des mises en observation.", steps: ["Choisissez la période.", "Analysez les effectifs et devenirs.", "Exportez le rapport."] },
  { path: "/rapports/interventions", title: "Rapport interventions", intro: "Bilan de l'activité opératoire.", steps: ["Choisissez la période.", "Consultez le comptage par type d'intervention.", "Exportez le rapport."] },
  { path: "/archives", title: "Registre des archives", intro: "Dossiers historiques importés.", steps: ["Importez un fichier Excel d'archives.", "Recherchez et consultez un dossier archivé.", "Exportez le registre en Excel/PDF."] },
  { path: "/archives/rapport", title: "Rapport archives", intro: "Rapport standard des archives.", steps: ["Choisissez la période.", "Consultez les sous-totaux.", "Exportez le rapport."] },
  { path: "/admin/utilisateurs", title: "Utilisateurs", intro: "Gestion des comptes et des droits.", steps: ["Créez un compte et attribuez un ou plusieurs rôles.", "Ajustez les permissions fonctionnalité par fonctionnalité.", "Activez/désactivez un compte et consultez ses connexions."] },
  { path: "/admin/audit", title: "Journal d'audit", intro: "Historique des actions effectuées.", steps: ["Filtrez par utilisateur, action ou date.", "Ouvrez une ligne pour voir le détail."] },
  { path: "/suppressions", title: "Corbeille", intro: "Éléments supprimés avec leur motif.", steps: ["Consultez les éléments supprimés.", "Restaurez un élément si nécessaire."] },
];

// Les 10 fonctionnalités les plus utilisées, affichées par défaut.
export const HELP_TOP10: string[] = [
  "/patients",
  "/consultations",
  "/hospitalisations",
  "/lits",
  "/programme-operatoire",
  "/interventions",
  "/vpa",
  "/recherche",
  "/dashboard",
  "/consignes",
];
