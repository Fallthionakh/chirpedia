## Objectif
Sur toute création d'hospitalisation, pré-remplir automatiquement le **Diagnostic d'entrée** avec le diagnostic principal de la dernière consultation du patient. Si le patient n'a jamais été consulté, laisser l'utilisateur saisir/choisir librement le diagnostic.

## Modifications — `src/routes/_authenticated/hospitalisations/nouveau.tsx`

1. **Détecter l'existence d'une consultation**
   - Étendre le `useEffect` de pré-remplissage (ligne 79) pour stocker un état `lastConsult` (`{ date_consultation, diagnostic_principal } | null`) en plus du remplissage des champs.
   - Si `data?.diagnostic_principal` existe, remplir `f.diagnostic_entree` avec cette valeur (comportement actuel conservé).
   - Si aucune consultation trouvée → `lastConsult = null`, laisser le champ vide.

2. **Affichage conditionnel du diagnostic d'entrée**
   - Quand `lastConsult` existe et a un diagnostic :
     - Afficher un petit badge/mention au-dessus du champ : « Repris de la consultation du {date} » avec un bouton discret « Modifier » pour permettre l'édition manuelle si besoin.
     - Le champ reste éditable via `PathologieCombobox` (l'utilisateur peut corriger).
   - Quand aucune consultation ou pas de diagnostic principal :
     - Afficher un message « Aucune consultation trouvée — sélectionnez le diagnostic d'entrée » et laisser le `PathologieCombobox` accessible normalement.

3. **Édition (mode `editing`)**
   - Ne pas modifier ce comportement : on charge simplement le `diagnostic_entree` existant depuis la table.

## Détails techniques
- Ajouter `const [lastConsult, setLastConsult] = useState<{ date_consultation: string; diagnostic_principal: string | null } | null>(null);`
- Requête existante déjà filtre `order("date_consultation", desc).limit(1)` — ajouter `date_consultation` à la sélection.
- Aucune modification base de données ; purement UI.
