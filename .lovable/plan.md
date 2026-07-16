## Objectif
Rendre le champ « N° dossier hospitalisation » libre et non obligatoire dans le formulaire d'hospitalisation (Nouvelle hospitalisation / Hospitaliser).

## Modifications — `src/routes/_authenticated/hospitalisations/nouveau.tsx`

1. **Supprimer l'auto-suggestion** (`useEffect` HOSP-AAAA-#### aux lignes 103–124) : plus de pré-remplissage automatique, saisie 100 % libre.
2. **Retirer la validation bloquante** dans `doSave` (ligne 129) : suppression du `toast.error("Renseignez le n° de dossier d'hospitalisation")`. Le champ devient optionnel.
3. **Libellé du champ** : remplacer « N° dossier hospitalisation * » par « N° dossier hospitalisation » (retrait de l'astérisque).
4. **Payload** : envoyer `null` si la valeur est vide (`trim() === ""`) pour éviter de stocker une chaîne vide et rester compatible avec l'index unique existant.

Aucune modification côté DB (la colonne accepte déjà `NULL`, l'index unique ignore les nulls).
