# Plan — Rendez-vous, Patients, Droits Secrétaire

## 1. Calendrier des rendez-vous (Dashboard)

- Chaque case du calendrier : afficher le **nombre de RDV** (déjà présent — améliorer visibilité).
- Clic sur une date → dialog jour existant, enrichi :
  - Chaque carte RDV affiche un **badge de statut calculé** :
    - `du_jour` (date = aujourd'hui, non annulé)
    - `programme` (date future)
    - `depasse` (date passée, statut ≠ realise/annule)
    - + statuts existants (annulé, reporté)
  - Actions par RDV : Reprogrammer, Supprimer (déjà là), **Exporter PDF ticket**, **Imprimer ticket**.
- Ajout d'une **vue Liste** globale des RDV avec onglets de tri : `Aujourd'hui`, `Semaine`, `Mois`, `Date précise`.
- Bouton **➕ Nouveau rendez-vous** à côté du titre "Agenda des rendez-vous" (ouvre `RendezVousDialog` avec `PatientPicker`).
- Bouton **🖨️ Impression groupée** : sélection d'une date ou intervalle → génère un PDF planche de tickets 6×5 cm.

## 2. Format PDF ticket 6×5 cm

- Nouveau util `src/lib/rdv-ticket-pdf.ts` avec `jsPDF` en format custom `[60, 50]` mm.
- Contenu ticket : nom clinique / patient / date / heure / motif / médecin.
- Fonctions : `genererTicketRdv(rdv)`, `genererPlancheTickets(rdvs[])` (une page A4 avec grille de tickets 6×5 cm coupables).
- Actions : `telecharger` (save) + `imprimer` (window.print sur blob URL).

## 3. Module Patients

- Fiche patient (`/patients/$id`) : bouton **➕ Nouveau rendez-vous** dans l'en-tête, ouvre `RendezVousDialog` prérempli.
- Après création patient : ajouter 4e bouton **➕ Ajouter un rendez-vous** dans le dialog de confirmation.

## 4. Droits Secrétaire

- Ajouter helper `useIsSecretaire()` basé sur `user_roles` (rôle `secretaire`).
- **Masquer** partout pour secrétaire :
  - Bouton "Nouvelle consultation" / "Ajouter consultation"
  - Bouton "Nouvelle hospitalisation" / "Ajouter hospitalisation"
- Dossier patient (`/patients/$id/dossier`) pour secrétaire :
  - Onglet **Informations** : lecture + édition autorisée
  - Autres onglets (Consultations, Hospitalisations, Prescriptions, Examens, Documents, Historique) : **lecture seule** (masquer boutons Ajouter/Modifier/Supprimer, désactiver formulaires).

## Détails techniques

**Fichiers créés**
- `src/lib/rdv-ticket-pdf.ts` — génération PDF ticket + planche
- `src/lib/rdv-status.ts` — helper calcul statut affiché
- `src/components/ImpressionGroupeeDialog.tsx` — sélecteur date/intervalle
- `src/components/RendezVousListe.tsx` — vue liste avec tri
- `src/hooks/use-role.tsx` — helpers `useIsSecretaire()`, `useCanWrite(module)`

**Fichiers modifiés**
- `src/routes/_authenticated/dashboard.tsx` — bouton nouveau RDV, ouverture vue liste, actions PDF/Imprimer par RDV, ImpressionGroupée
- `src/routes/_authenticated/patients/$id.tsx` — bouton Nouveau RDV, masquage secrétaire
- `src/routes/_authenticated/patients/nouveau.tsx` — 4e bouton dans confirmation
- `src/routes/_authenticated/patients/$id.dossier.tsx` — droits secrétaire (lecture seule hors Informations)
- `src/routes/_authenticated/consultations/index.tsx` — masquer "Nouvelle consultation" pour secrétaire
- `src/routes/_authenticated/hospitalisations/index.tsx` — masquer "Nouvelle hospitalisation" pour secrétaire

**Pas de migration DB nécessaire** — tout se fait côté UI en lisant `user_roles` déjà présent.

## Points à confirmer

1. **Format du ticket 6×5 cm** : contenu final proposé = Nom cabinet / Patient (Prénom Nom) / N° dossier / Date + Heure / Motif / Type. OK ?
2. **Vue Liste RDV** : afficher dans le dashboard sous le calendrier, ou dans une page dédiée `/rendez-vous` ?
3. **Impression = ouvrir dialogue navigateur** sur le PDF généré, correct ?
