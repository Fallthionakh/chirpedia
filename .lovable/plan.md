Oui, c’est très probablement lié au fond bleu, mais pas à la couleur elle-même : le code redessine actuellement le fond bleu après les tableaux, ce qui recouvre le texte et donne un PDF vide/incomplet.

Plan de correction :

1. Corriger la génération du fond bleu
   - Retirer le redessin du fond dans `didDrawPage`, car ce callback s’exécute après le contenu des tableaux.
   - Garder le fond bleu uniquement avant l’écriture du contenu et lors de la création de nouvelles pages.

2. Sécuriser les tableaux multi-pages
   - Pour les tableaux longs, appliquer le fond bleu seulement sur les nouvelles pages ajoutées par le tableau, sans recouvrir les pages déjà remplies.
   - Conserver les cellules blanches et les en-têtes bleus foncés pour que le texte reste lisible.

3. Améliorer le diagnostic utilisateur
   - Si aucune donnée n’est récupérée, afficher dans le PDF une ligne explicite plutôt qu’un rendu semblant vide.
   - Ajouter un message d’erreur plus clair si la récupération des consultations, hospitalisations, interventions ou examens échoue.

4. Vérifier le résultat
   - Générer un PDF de test depuis le bouton “Dossier complet”.
   - Confirmer visuellement que l’identité, les antécédents, consultations, hospitalisations, interventions, examens et synthèse apparaissent bien sur fond bleu clair.