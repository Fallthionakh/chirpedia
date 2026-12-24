/**
 * Outils WhatsApp (liens wa.me) : normalisation des numéros sénégalais et remplissage des messages.
 * Aucun message ne part sans action de l'utilisateur : on ouvre WhatsApp avec le texte prérempli.
 */

/** Renvoie le numéro au format international sans « + » (ex. 221771234567), ou null s'il est inutilisable. */
export function normaliserNumeroWhatsApp(brut: string | null | undefined): string | null {
  if (!brut) return null;
  // Un champ peut contenir deux numéros (« 77 123 45 67 / 76 … ») : on prend le premier.
  const premier = brut.split(/[\/;,]| ou /i)[0] ?? "";
  let d = premier.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 9 && /^[37]/.test(d)) d = "221" + d; // mobile ou fixe sénégalais sans indicatif
  if (d.length === 10 && d.startsWith("0")) return null; // format inconnu (pas sénégalais)
  if (d.startsWith("221") && d.length !== 12) return null;
  if (d.length < 11 || d.length > 15) return null;
  return d;
}

export function afficherNumero(n: string): string {
  if (n.startsWith("221") && n.length === 12) return `+221 ${n.slice(3, 5)} ${n.slice(5, 8)} ${n.slice(8, 10)} ${n.slice(10)}`;
  return `+${n}`;
}

export type VariablesMessage = { prenom?: string | null; nom?: string | null; dossier?: string | null; date?: string | null; heure?: string | null };

/** Remplace {prenom}, {nom}, {dossier}, {date}, {heure} ; une variable vide disparaît proprement. */
export function remplirMessage(modele: string, v: VariablesMessage): string {
  return modele
    .replace(/\{(prenom|nom|dossier|date|heure)\}/g, (_, k: keyof VariablesMessage) => (v[k] ?? "").toString().trim())
    .replace(/ à \s*([.,])/g, "$1")
    .replace(/ le \s*([.,])/g, "$1")
    .replace(/ \(dossier \)/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function lienWhatsApp(numero: string, texte: string): string {
  return `https://wa.me/${numero}?text=${encodeURIComponent(texte)}`;
}

export const SIGNATURE = "Service de Chirurgie Pédiatrique — CHR de Thiès";

export const MODELES_WHATSAPP: { id: string; label: string; texte: string }[] = [
  {
    id: "libre",
    label: "Message libre",
    texte: `Bonjour, ici le ${SIGNATURE.replace(" — ", " du ")}. \n\n\n${SIGNATURE}`,
  },
  {
    id: "information",
    label: "Information générale",
    texte: `Bonjour, le ${SIGNATURE.replace(" — ", " du ")} vous informe : \n\n\n${SIGNATURE}`,
  },
  {
    id: "rdv",
    label: "Rappel de rendez-vous",
    texte: `Bonjour, le ${SIGNATURE.replace(" — ", " du ")} vous rappelle le rendez-vous de {prenom} {nom} (dossier {dossier}) le {date} à {heure}.\nMerci de venir avec le carnet de santé et les examens déjà faits. En cas d'empêchement, merci de nous prévenir.\n\n${SIGNATURE}`,
  },
  {
    id: "resultats",
    label: "Résultats d'examens attendus",
    texte: `Bonjour, le ${SIGNATURE.replace(" — ", " du ")} attend les résultats des examens demandés pour {prenom} {nom} (dossier {dossier}).\nMerci de revenir en consultation avec les résultats dès qu'ils sont disponibles.\n\n${SIGNATURE}`,
  },
  {
    id: "hospitalisation",
    label: "Information hospitalisation",
    texte: `Bonjour, le ${SIGNATURE.replace(" — ", " du ")} vous informe au sujet de {prenom} {nom}, hospitalisé(e) dans notre service : \n\n${SIGNATURE}`,
  },
  {
    id: "convocation",
    label: "Convocation / venir au service",
    texte: `Bonjour, le ${SIGNATURE.replace(" — ", " du ")} vous demande de vous présenter au service avec {prenom} {nom} (dossier {dossier}) le {date}.\nMerci d'apporter le carnet de santé.\n\n${SIGNATURE}`,
  },
];
