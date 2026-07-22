import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { formatDate, ageDisplay, sexeLabel } from "@/lib/medical";

export type HospiExportRow = {
  date_entree: string;
  date_sortie: string | null;
  lit: string | null;
  diagnostic_entree: string | null;
  patient: {
    prenom: string;
    nom: string;
    numero_dossier: string;
    ancien_numero_dossier?: string | null;
    telephone_parent?: string | null;
    date_naissance?: string | null;
    tranche_age?: string | null;
    sexe?: string | null;
  } | null;
};

const COLS = [
  "Patient",
  "N° dossier",
  "Ancien n°",
  "Téléphone",
  "Âge / Tranche",
  "Sexe",
  "Date d'entrée",
  "Date de sortie",
  "Lit",
  "Diagnostic d'entrée",
];

function row(h: HospiExportRow) {
  return [
    h.patient ? `${h.patient.prenom} ${h.patient.nom}` : "",
    h.patient?.numero_dossier ?? "",
    h.patient?.ancien_numero_dossier ?? "",
    h.patient?.telephone_parent ?? "",
    ageDisplay(h.patient),
    sexeLabel(h.patient?.sexe),
    h.date_entree ? formatDate(h.date_entree) : "",
    h.date_sortie ? formatDate(h.date_sortie) : "",
    h.lit ?? "",
    h.diagnostic_entree ?? "",
  ];
}

export function exportHospitalisationsPdf(rows: HospiExportRow[]) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  doc.setFontSize(14);
  doc.text("Liste des hospitalisations", 14, 14);
  doc.setFontSize(9);
  doc.text(`Généré le ${new Date().toLocaleString("fr-FR")} — ${rows.length} enregistrement(s)`, 14, 20);
  autoTable(doc, {
    head: [COLS],
    body: rows.map(row),
    startY: 25,
    styles: { fontSize: 8, cellPadding: 1.5 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    alternateRowStyles: { fillColor: [239, 246, 255] },
  });
  const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  doc.save(`hospitalisations_${ts}.pdf`);
}

export function exportHospitalisationsXlsx(rows: HospiExportRow[]) {
  const data = [COLS, ...rows.map(row)];
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws["!cols"] = COLS.map((_, i) => ({ wch: Math.min(30, Math.max(10, ...data.map((r) => String(r[i] ?? "").length))) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Hospitalisations");
  const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  XLSX.writeFile(wb, `hospitalisations_${ts}.xlsx`);
}
