## Plan : adapter la taille de l'agenda à la fenêtre

### Objectif
Faire en sorte que le bloc agenda du tableau de bord tienne correctement dans la fenêtre de preview sans débordement ni cellules trop grandes, tout en restant lisible.

### Modifications prévues dans `src/routes/_authenticated/dashboard.tsx`

1. **Largeur du conteneur agenda**
   - Supprimer la contrainte `max-w-3xl mx-auto` sur le bloc agenda pour qu'il occupe la largeur disponible du layout (tout en conservant les marges du parent).
   - Garder une taille raisonnable avec `w-full` et un `max-w` légèrement plus large si nécessaire, ou laisser le parent gérer la largeur.

2. **Compactage du calendrier mensuel**
   - Réduire la hauteur minimale des cellules (`min-h-[64px]` → `min-h-[48px]` ou `min-h-[52px]` selon le rendu).
   - Diminuer les paddings internes (`p-1.5` → `p-1`).
   - Réduire la taille des compteurs (badges RDV fixés / restants) pour qu'ils tiennent dans les cellules compactes.
   - Réduire légèrement la taille du numéro de jour (`text-base` → `text-sm` ou conserver `text-base` si l'espace le permet).

3. **Compactage du calendrier hebdomadaire**
   - Réduire la hauteur minimale des cellules (`min-h-[120px]` → `min-h-[90px]` ou `min-h-[100px]`).
   - Diminuer les paddings et les tailles de texte.

4. **Compactage de la vue jour**
   - Réduire les paddings et espacements de la carte du jour.

5. **En-tête de l'agenda**
   - Réduire les marges et paddings du header (`px-4 py-3` → plus compact).
   - S'assurer que les boutons de vue et de navigation restent sur une seule ligne sur les largeurs moyennes.

6. **Responsivité**
   - Ajuster les classes pour les petits écrans (scroll horizontal si nécessaire, ou empilement).
   - Utiliser des tailles de texte et de cellules plus petites en mobile.

7. **Vérification visuelle**
   - Vérifier dans la preview que l'agenda tient dans la fenêtre sans ascenseur vertical excessif et que les cellules restent lisibles.

### Fichier concerné
- `src/routes/_authenticated/dashboard.tsx`

### Hors périmètre
- Pas de changement de fonctionnalité (pas de nouvelle vue, pas de nouvelles données).
- Pas de modification de la logique de chargement des rendez-vous.
- Pas de migration base de données.