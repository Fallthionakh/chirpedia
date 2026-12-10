/** Message affiché quand la base refuse une modification de lit (droits insuffisants). */
export const BED_DENIED_MESSAGE = "Droits insuffisants pour modifier ce lit. Aucun changement n'a été enregistré.";

/**
 * Une écriture refusée par les règles d'accès ne renvoie pas d'erreur : elle ne touche aucune ligne.
 * Le succès n'est donc annoncé que si au moins une ligne a réellement été modifiée.
 */
export function bedWriteApplied(rows: readonly unknown[] | null | undefined): boolean {
  return (rows?.length ?? 0) > 0;
}
