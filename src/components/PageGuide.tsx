import { useEffect, useState } from "react";
import { HelpCircle, Lightbulb } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

type Guide = { title: string; intro: string; steps: string[] };

export const GUIDES: Record<string, Guide> = {
  "/dashboard": { title: "Tableau de bord", intro: "Vue d'ensemble de l'activité du service.", steps: ["Choisissez la période en haut pour mettre à jour les chiffres.", "Cliquez sur une pastille pour voir la liste détaillée.", "Consultez l'agenda des prochains rendez-vous et agissez directement (valider, reporter, annuler)."] },
  "/recherche": { title: "Recherche et statistiques", intro: "Retrouvez des dossiers et analysez l'activité (actuels et archives).", steps: ["Saisissez une affection/diagnostic (plusieurs termes séparés par une virgule).", "Choisissez le type de période, l'âge ou la tranche d'âge, puis lancez la recherche.", "Onglet Statistiques : sélectionnez les affections à suivre ; cliquez sur une pastille pour ouvrir le détail.", "Exportez les résultats en CSV/Excel."] },
  "/patients": { title: "Patients", intro: "Liste de tous les patients enregistrés.", steps: ["Utilisez la barre de recherche (nom, n° dossier, téléphone…).", "Filtrez par sexe, tranche d'âge ou date d'enregistrement.", "« Nouveau patient » pour créer un dossier : les doublons sont signalés automatiquement.", "Icône œil = dossier complet ; crayon = modifier."] },
  "/consultations": { title: "Consultations", intro: "Enregistrement et suivi des consultations.", steps: ["« Nouvelle consultation » : choisissez le patient puis remplissez motif, constantes, poids et diagnostic.", "À la clôture, orientez vers hospitalisation, VPA ou rendez-vous.", "Ouvrez une consultation pour voir, imprimer ou télécharger son résumé."] },
  "/hospitalisations": { title: "Hospitalisations", intro: "Suivi des patients hospitalisés.", steps: ["Créez une hospitalisation en choisissant obligatoirement un lit.", "Dans la fiche : constantes, traitements, consignes et exéat.", "À la sortie, générez l'ordonnance de sortie et le résumé d'hospitalisation."] },
  "/observations": { title: "Mises en observation", intro: "Séjours courts de surveillance.", steps: ["Créez une mise en observation comme une hospitalisation.", "Renseignez surveillance et traitements.", "Clôturez avec le devenir du patient."] },
  "/lits": { title: "Lits", intro: "Plan des lits et gestion des patients installés.", steps: ["Lit libre : bouton « Accueil » pour installer un patient.", "Lit occupé : pastilles jaune (à faire), rouge (en retard), vert (fait).", "Bouton « Consignes » pour noter des actions à réaliser ; transfert possible vers un autre lit."] },
  "/programme-operatoire": { title: "Programme opératoire", intro: "Planification des interventions.", steps: ["Programmez les patients déclarés « Apte » en VPA.", "Utilisez « Express » pour une programmation rapide.", "L'alerte « SANG » signale un besoin de sang ; exportez le programme en PDF."] },
  "/interventions": { title: "Interventions", intro: "Comptes rendus opératoires.", steps: ["Créez une intervention : les données VPA sont pré-remplies.", "Ajoutez plusieurs actes, documents et photos.", "Bouton « Modifier » pour corriger un compte rendu."] },
  "/vpa": { title: "Visite pré-anesthésique", intro: "Demandes et fiches VPA.", steps: ["Une seule demande active par patient.", "Statuts : programmé → rendez-vous fixé → en attente → validé.", "Remplissez la fiche VPA et concluez sur l'aptitude ; exportez en PDF."] },
  "/pathologies": { title: "Pathologies", intro: "Référentiel des affections et groupes.", steps: ["Recherchez une pathologie.", "Ajoutez ou corrigez un libellé et son groupe.", "Ces libellés alimentent les listes et les rapports."] },
  "/rapports/consultations": { title: "Rapport consultations", intro: "Bilan chiffré des consultations.", steps: ["Choisissez la période et les filtres.", "Cliquez sur une pastille ou une cellule pour voir les patients.", "Exportez en Excel/PDF."] },
  "/rapports/hospitalisations": { title: "Rapport hospitalisations", intro: "Bilan des séjours hospitaliers.", steps: ["Choisissez la période.", "Consultez les totaux par diagnostic et groupe.", "Exportez le rapport."] },
  "/rapports/observations": { title: "Rapport mises en observation", intro: "Bilan des mises en observation.", steps: ["Choisissez la période.", "Analysez les effectifs et devenirs.", "Exportez le rapport."] },
  "/rapports/interventions": { title: "Rapport interventions", intro: "Bilan de l'activité opératoire.", steps: ["Choisissez la période.", "Consultez le comptage par type d'intervention.", "Exportez le rapport."] },
  "/archives": { title: "Registre des archives", intro: "Dossiers historiques importés.", steps: ["Importez un fichier Excel d'archives.", "Recherchez et consultez un dossier archivé.", "Exportez le registre en Excel/PDF."] },
  "/archives/rapport": { title: "Rapport archives", intro: "Rapport standard des archives.", steps: ["Choisissez la période.", "Consultez les sous-totaux.", "Exportez le rapport."] },
  "/admin/utilisateurs": { title: "Utilisateurs", intro: "Gestion des comptes et des droits.", steps: ["Créez un compte et attribuez un ou plusieurs rôles.", "Ajustez les permissions fonctionnalité par fonctionnalité.", "Activez/désactivez un compte et consultez ses connexions."] },
  "/admin/audit": { title: "Journal d'audit", intro: "Historique des actions effectuées.", steps: ["Filtrez par utilisateur, action ou date.", "Ouvrez une ligne pour voir le détail."] },
  "/suppressions": { title: "Corbeille", intro: "Éléments supprimés avec leur motif.", steps: ["Consultez les éléments supprimés.", "Restaurez un élément si nécessaire."] },
};

const KEY = "chirpedia-guides-seen";
const readSeen = (): Record<string, boolean> => {
  try { return JSON.parse(window.localStorage.getItem(KEY) ?? "{}"); } catch { return {}; }
};

export function PageGuide({ pathname }: { pathname: string }) {
  const guide = GUIDES[pathname];
  const [open, setOpen] = useState(false);
  const [hide, setHide] = useState(false);

  useEffect(() => {
    if (!guide) return setOpen(false);
    setHide(false);
    if (!readSeen()[pathname]) setOpen(true);
  }, [pathname, guide]);

  if (!guide) return null;

  const close = () => {
    if (hide) window.localStorage.setItem(KEY, JSON.stringify({ ...readSeen(), [pathname]: true }));
    setOpen(false);
  };

  return (
    <>
      <Button variant="ghost" size="icon" onClick={() => setOpen(true)} aria-label="Aide sur cette page" title="Aide sur cette page">
        <HelpCircle className="h-5 w-5" />
      </Button>
      <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/10 text-primary"><Lightbulb className="h-4 w-4" /></span>
              Guide : {guide.title}
            </DialogTitle>
            <DialogDescription>{guide.intro}</DialogDescription>
          </DialogHeader>
          <ol className="space-y-2">
            {guide.steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
                <span className="pt-0.5">{s}</span>
              </li>
            ))}
          </ol>
          <DialogFooter className="flex-row items-center justify-between gap-2 sm:justify-between">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Checkbox checked={hide} onCheckedChange={(v) => setHide(v === true)} />
              Ne plus afficher automatiquement
            </label>
            <Button onClick={close}>Compris</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
