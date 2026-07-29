import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";

export type ArchiveRow = {
  numero_dossier: string | null;
  nom: string | null;
  prenom: string | null;
  adresse: string | null;
  age_texte: string | null;
  sexe: string | null;
  telephone: string | null;
  revoyez_vous: string | null;
  diagnostic: string | null;
  mois_cs: string | null;
  frequence: string | null;
  annee: number | null;
  mois: number | null;
  age_mois: number | null;
};

export const MOIS_LABELS = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

export function moisLabel(m: number | null | undefined): string {
  if (!m || m < 1 || m > 12) return "—";
  return MOIS_LABELS[m - 1];
}

export function ageArchive(r: { age_mois: number | null; age_texte: string | null }): string {
  const m = r.age_mois;
  if (m === null || m === undefined) return r.age_texte ?? "—";
  if (m < 1) return `${Math.max(1, Math.round(m * 30.44))} j`;
  if (m < 24) return `${Math.round(m)} mois`;
  return `${Math.floor(m / 12)} ans`;
}

export function trancheArchive(m: number | null | undefined): string {
  if (m === null || m === undefined) return "Inconnu";
  if (m <= 1) return "0 à 28 jours";
  if (m < 36) return "29 jours à 35 mois";
  if (m < 84) return "3 à 6 ans";
  if (m < 144) return "7 à 11 ans";
  if (m < 192) return "12 à 15 ans";
  return "Plus de 15 ans";
}

const COLS = [
  "N° dossier", "Année", "Mois", "Nom", "Prénom", "Adresse",
  "Âge", "Tranche d'âge", "Sexe", "Téléphone", "Revoyez-vous", "Diagnostic", "Fréquence",
];

function toRow(r: ArchiveRow) {
  return [
    r.numero_dossier ?? "",
    r.annee ?? "",
    r.mois ? moisLabel(r.mois) : (r.mois_cs ?? ""),
    r.nom ?? "",
    r.prenom ?? "",
    r.adresse ?? "",
    ageArchive(r),
    trancheArchive(r.age_mois),
    r.sexe === "M" ? "Garçon" : r.sexe === "F" ? "Fille" : "",
    r.telephone ?? "",
    r.revoyez_vous ?? "",
    r.diagnostic ?? "",
    r.frequence ?? "",
  ];
}

export function exportArchivesPdf(rows: ArchiveRow[], titre = "Registre des archives") {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  doc.setFontSize(14);
  doc.text(titre, 14, 14);
  doc.setFontSize(9);
  doc.text(`Généré le ${new Date().toLocaleString("fr-FR")} — ${rows.length} enregistrement(s)`, 14, 20);
  autoTable(doc, {
    head: [COLS],
    body: rows.map(toRow),
    startY: 25,
    styles: { fontSize: 7, cellPadding: 1.2 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    alternateRowStyles: { fillColor: [239, 246, 255] },
  });
  const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  doc.save(`archives_${ts}.pdf`);
}

export function exportArchivesXlsx(rows: ArchiveRow[]) {
  const data = [COLS, ...rows.map(toRow)];
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws["!cols"] = COLS.map((_, i) => ({ wch: Math.min(32, Math.max(10, ...data.map((r) => String(r[i] ?? "").length))) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Archives");
  const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  XLSX.writeFile(wb, `archives_${ts}.xlsx`);
}

export type StatSection = { titre: string; lignes: { label: string; valeur: number }[] };

export function exportRapportArchivesPdf(sections: StatSection[], sousTitre: string, total: number) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  doc.setFontSize(15);
  doc.text("Rapport de consultations — Archives", 14, 16);
  doc.setFontSize(9);
  doc.text(`${sousTitre} — ${total} consultation(s) archivée(s)`, 14, 22);
  doc.text(`Généré le ${new Date().toLocaleString("fr-FR")}`, 14, 27);
  let y = 33;
  for (const s of sections) {
    autoTable(doc, {
      head: [[s.titre, "Nombre", "%"]],
      body: s.lignes.map((l) => [l.label, String(l.valeur), total ? `${((l.valeur / total) * 100).toFixed(1)} %` : "—"]),
      startY: y,
      styles: { fontSize: 8, cellPadding: 1.5 },
      headStyles: { fillColor: [37, 99, 235], textColor: 255 },
      alternateRowStyles: { fillColor: [239, 246, 255] },
    });
    // @ts-expect-error lastAutoTable is injected by jspdf-autotable
    y = (doc.lastAutoTable?.finalY ?? y) + 8;
    if (y > 250) { doc.addPage(); y = 20; }
  }
  const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  doc.save(`rapport_archives_${ts}.pdf`);
}

export function exportRapportArchivesXlsx(sections: StatSection[], total: number) {
  const wb = XLSX.utils.book_new();
  for (const s of sections) {
    const data = [[s.titre, "Nombre", "%"], ...s.lignes.map((l) => [l.label, l.valeur, total ? Number(((l.valeur / total) * 100).toFixed(1)) : 0])];
    const ws = XLSX.utils.aoa_to_sheet(data);
    ws["!cols"] = [{ wch: 40 }, { wch: 10 }, { wch: 8 }];
    XLSX.utils.book_append_sheet(wb, ws, s.titre.slice(0, 28));
  }
  const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  XLSX.writeFile(wb, `rapport_archives_${ts}.xlsx`);
}
