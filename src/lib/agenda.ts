export function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const j = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${j}`;
}

export function moisGrille(annee: number, mois: number): Date[] {
  // Grille 6x7 commençant lundi
  const premier = new Date(annee, mois, 1);
  const jourSemaine = (premier.getDay() + 6) % 7; // 0 = lundi
  const debut = new Date(annee, mois, 1 - jourSemaine);
  const jours: Date[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(debut);
    d.setDate(debut.getDate() + i);
    jours.push(d);
  }
  return jours;
}

export const MOIS_FR = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
export const JOURS_FR = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
