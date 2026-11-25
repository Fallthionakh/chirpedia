// Ordre d'affichage des lits : les lits occupés d'abord, puis les lits libres,
// puis les lits hors service. L'ordre d'origine (service, identifiant) est
// conservé à l'intérieur de chaque catégorie.

export type BedOrderInput = { status: string };

/** 0 = occupé, 1 = libre, 2 = hors service. */
export function bedOccupancyRank(bed: BedOrderInput, occupied: boolean): number {
  if (bed.status !== "actif") return 2;
  return occupied ? 0 : 1;
}

/** Tri stable : occupés en haut, puis libres, puis hors service. */
export function sortBedsByOccupancy<T extends BedOrderInput>(
  beds: T[],
  isOccupied: (bed: T) => boolean,
): T[] {
  return [...beds].sort(
    (a, b) => bedOccupancyRank(a, isOccupied(a)) - bedOccupancyRank(b, isOccupied(b)),
  );
}
