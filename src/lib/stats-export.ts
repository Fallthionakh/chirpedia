// Exports Excel / PDF du module « Recherche et statistiques ».
import ExcelJS from "exceljs";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { ClinicalRow, Stats } from "@/lib/stats";

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

const fr = (d: string) => (d ? new Date(d).toLocaleDateString("fr-FR") : "—");

export function filtersSummary(entries: [string, string][]): string {
  const used = entries.filter(([, v]) => v && v.trim());
  return used.length ? used.map(([k, v]) => `${k} : ${v}`).join(" · ") : "Aucun filtre";
}

export async function exportRowsExcel(
  rows: ClinicalRow[],
  filtres: string,
  nominatif: boolean,
  filename = "recherche-clinique.xlsx",
) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Résultats");
  ws.addRow(["CHIRPEDIA — Recherche clinique"]).font = { bold: true, size: 14 };
  ws.addRow([`Filtres appliqués : ${filtres}`]);
  ws.addRow([`Édité le ${new Date().toLocaleString("fr-FR")}`]);
  ws.addRow([]);
  const header = nominatif
    ? ["Date", "Type", "N° dossier", "Nom", "Prénom", "Sexe", "Motif", "Diagnostic", "Diagnostic normalisé", "Groupe", "Acte", "Chirurgien", "Prise en charge", "Statut", "Issue", "Complication"]
    : ["Date", "Type", "Sexe", "Diagnostic normalisé", "Groupe", "Acte", "Prise en charge", "Statut", "Issue"];
  const hr = ws.addRow(header);
  hr.font = { bold: true };
  hr.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8F0EC" } }; });
  for (const r of rows) {
    ws.addRow(nominatif
      ? [fr(r.date), r.type, r.patient.numero_dossier, r.patient.nom, r.patient.prenom, r.patient.sexe, r.motif, r.diagnostic, r.diagnosticNormalise, r.groupe, r.acte, r.chirurgien, r.urgence ? "Urgence" : "Programmée", r.statut, r.issue, r.complication ?? ""]
      : [fr(r.date), r.type, r.patient.sexe, r.diagnosticNormalise, r.groupe, r.acte, r.urgence ? "Urgence" : "Programmée", r.statut, r.issue]);
  }
  ws.columns.forEach((c) => { c.width = 18; });
  const buf = await wb.xlsx.writeBuffer();
  saveBlob(new Blob([buf]), filename);
}

export async function exportStatsExcel(stats: Stats, filtres: string, filename = "statistiques.xlsx") {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Synthèse");
  ws.addRow(["CHIRPEDIA — Rapport statistique"]).font = { bold: true, size: 14 };
  ws.addRow([`Période / filtres : ${filtres}`]);
  ws.addRow([`Édité le ${new Date().toLocaleString("fr-FR")}`]);
  ws.addRow([]);
  const section = (titre: string, lignes: [string, string | number][]) => {
    const t = ws.addRow([titre]); t.font = { bold: true };
    lignes.forEach((l) => ws.addRow(l));
    ws.addRow([]);
  };
  section("Consultations", [
    ["Consultations", stats.consultations.total],
    ["Patients uniques", stats.consultations.patientsUniques],
    ["Nouveaux patients", stats.consultations.nouveaux],
    ["Consultations de suivi", stats.consultations.suivi],
    ["Consultations en urgence", stats.consultations.urgences],
    ["Délai moyen survenue → consultation (j)", stats.consultations.delaiMoyen ?? "Données insuffisantes"],
    ["Consultations avec délai renseigné", stats.consultations.delaiN],
    ["Sexe ratio M/F", stats.consultations.sexeRatio ?? "Non calculable"],
    ["Garçons / Filles", `${stats.consultations.garcons} / ${stats.consultations.filles}`],
  ]);
  section("Hospitalisations", [
    ["Admissions", stats.hospitalisations.admissions],
    ["Journées d'hospitalisation", stats.hospitalisations.journees],
    ["Durée moyenne de séjour (j)", stats.hospitalisations.dms ?? "Données insuffisantes"],
    ["Taux d'occupation", stats.hospitalisations.occupation
      ? `${Math.round((stats.hospitalisations.occupation.numerateur / stats.hospitalisations.occupation.denominateur) * 1000) / 10} %`
      : "Données insuffisantes"],
  ]);
  section("Interventions", [
    ["Programmées", stats.interventions.programmees],
    ["Réalisées", stats.interventions.realisees],
    ["En urgence", stats.interventions.urgentes],
    ["Annulées", stats.interventions.annulees],
    ["Reportées", stats.interventions.reportees],
  ]);
  section("Affections les plus fréquentes", stats.affections.diagnostics.map((d) => [d.label, d.value]));
  section("Groupes d'affections", stats.affections.groupes.map((d) => [d.label, d.value]));
  section("Qualité des données", [
    ["Dossiers incomplets", stats.qualite.dossiersIncomplets],
    ["Diagnostics non normalisés", stats.qualite.diagnosticsNonNormalises],
    ["Comptes rendus opératoires absents", stats.qualite.crAbsents],
    ["Issues d'hospitalisation non renseignées", stats.qualite.issuesNonRenseignees],
  ]);
  ws.columns.forEach((c) => { c.width = 42; });
  const buf = await wb.xlsx.writeBuffer();
  saveBlob(new Blob([buf]), filename);
}

export function exportStatsPdf(stats: Stats, filtres: string, filename = "rapport-statistique.pdf") {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.setFontSize(16); doc.text("CHIRPEDIA — Rapport statistique", 40, 48);
  doc.setFontSize(9);
  doc.text(filtres.slice(0, 160), 40, 66);
  doc.text(`Édité le ${new Date().toLocaleString("fr-FR")}`, 40, 80);

  const pct = (r: Stats["hospitalisations"]["occupation"]) =>
    r ? `${Math.round((r.numerateur / r.denominateur) * 1000) / 10} % (${r.numerateur}/${r.denominateur})` : "Données insuffisantes";

  autoTable(doc, {
    startY: 96, head: [["Indicateur", "Valeur"]],
    body: [
      ["Consultations", String(stats.consultations.total)],
      ["Patients uniques vus", String(stats.consultations.patientsUniques)],
      ["Nouveaux patients", String(stats.consultations.nouveaux)],
      ["Consultations de suivi", String(stats.consultations.suivi)],
      ["Consultations en urgence", String(stats.consultations.urgences)],
       ["Délai moyen survenue → consultation", stats.consultations.delaiMoyen === null ? "Données insuffisantes" : `${stats.consultations.delaiMoyen} j (n=${stats.consultations.delaiN})`],
       ["Sexe ratio M/F", stats.consultations.sexeRatio === null ? "Non calculable" : `${stats.consultations.sexeRatio} (${stats.consultations.garcons} M / ${stats.consultations.filles} F)`],
      ["Admissions", String(stats.hospitalisations.admissions)],
      ["Journées d'hospitalisation", String(stats.hospitalisations.journees)],
      ["Durée moyenne de séjour", stats.hospitalisations.dms === null ? "Données insuffisantes" : `${stats.hospitalisations.dms} j`],
      ["Taux d'occupation des lits", pct(stats.hospitalisations.occupation)],
      ["Interventions réalisées", String(stats.interventions.realisees)],
      ["Interventions en urgence", String(stats.interventions.urgentes)],
      ["Interventions annulées / reportées", `${stats.interventions.annulees} / ${stats.interventions.reportees}`],
      ["Délai consultation → intervention", stats.delais.consultationIntervention === null ? "Données insuffisantes" : `${stats.delais.consultationIntervention} j (n=${stats.delais.consultationInterventionN})`],
      ["Délai admission → intervention urgente", stats.delais.admissionUrgence === null ? "Données insuffisantes" : `${stats.delais.admissionUrgence} j (n=${stats.delais.admissionUrgenceN})`],
      ["Complications documentées", stats.suivi.complications ? `${stats.suivi.complications.numerateur} sur ${stats.suivi.complications.denominateur} interventions suivies` : "Données insuffisantes"],
      ["Décès enregistrés sur la période", String(stats.suivi.deces)],
      ["Rendez-vous honorés / manqués", `${stats.suivi.rdvHonores} / ${stats.suivi.rdvManques}`],
    ],
    styles: { fontSize: 9 }, headStyles: { fillColor: [23, 92, 70] },
  });

  const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  autoTable(doc, {
    startY: y, head: [["Affection normalisée", "Cas"]],
    body: stats.affections.diagnostics.map((d) => [d.label, String(d.value)]),
    styles: { fontSize: 9 }, headStyles: { fillColor: [23, 92, 70] },
  });
  const y2 = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  autoTable(doc, {
    startY: y2, head: [["Groupe d'affections", "Cas"]],
    body: stats.affections.groupes.map((d) => [d.label, String(d.value)]),
    styles: { fontSize: 9 }, headStyles: { fillColor: [23, 92, 70] },
  });
  doc.save(filename);
}

export function exportRowsPdf(rows: ClinicalRow[], filtres: string, nominatif: boolean, filename = "recherche-clinique.pdf") {
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
  doc.setFontSize(15); doc.text("CHIRPEDIA — Recherche clinique", 40, 44);
  doc.setFontSize(9);
  doc.text(filtres.slice(0, 200), 40, 62);
  doc.text(`${rows.length} dossier(s) — édité le ${new Date().toLocaleString("fr-FR")}`, 40, 76);
  autoTable(doc, {
    startY: 92,
    head: [nominatif
      ? ["Date", "Type", "N° dossier", "Patient", "Sexe", "Diagnostic normalisé", "Groupe", "Acte", "Chirurgien", "Prise en charge"]
      : ["Date", "Type", "Sexe", "Diagnostic normalisé", "Groupe", "Acte", "Prise en charge"]],
    body: rows.map((r) => (nominatif
      ? [fr(r.date), r.type, r.patient.numero_dossier, `${r.patient.nom} ${r.patient.prenom}`, r.patient.sexe, r.diagnosticNormalise, r.groupe, r.acte, r.chirurgien, r.urgence ? "Urgence" : "Programmée"]
      : [fr(r.date), r.type, r.patient.sexe, r.diagnosticNormalise, r.groupe, r.acte, r.urgence ? "Urgence" : "Programmée"])),
    styles: { fontSize: 8 }, headStyles: { fillColor: [23, 92, 70] },
  });
  doc.save(filename);
}
