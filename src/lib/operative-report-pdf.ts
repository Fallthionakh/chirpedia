import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";

export type OperativeReport = {
  id: string;
  intervention_id: string;
  patient_id: string;
  report_date: string;
  surgeon: string | null;
  assistants: string | null;
  anesthetist: string | null;
  preoperative_diagnosis: string | null;
  postoperative_diagnosis: string | null;
  indication: string | null;
  procedure_type: string | null;
  operative_description: string | null;
  incidents: string | null;
  complications: string | null;
  specimens: string | null;
  drains: string | null;
  postoperative_instructions: string | null;
  conclusion: string | null;
  signature: string | null;
  created_at?: string;
};

function fmt(d?: string | null) {
  if (!d) return "—";
  try { return new Date(d).toLocaleDateString("fr-FR"); } catch { return d; }
}

function calcAge(dn?: string | null) {
  if (!dn) return "—";
  const d = new Date(dn); const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) a--;
  if (a < 2) {
    const mois = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
    return `${mois} mois`;
  }
  return `${a} ans`;
}

export async function generateOperativeReportPdf(report: OperativeReport) {
  const { data: p } = await supabase
    .from("patients")
    .select("prenom,nom,numero_dossier,ancien_numero_dossier,date_naissance,sexe")
    .eq("id", report.patient_id)
    .maybeSingle();

  const doc = new jsPDF();
  const W = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();

  doc.setFontSize(11); doc.setFont("helvetica", "bold");
  doc.text("CHIRPED — Service de Chirurgie Pédiatrique", 14, 14);
  doc.setFontSize(14);
  doc.text("COMPTE RENDU OPÉRATOIRE", W / 2, 24, { align: "center" });
  doc.setLineWidth(0.3); doc.line(14, 28, W - 14, 28);

  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  const nom = p ? `${p.prenom} ${p.nom}` : "—";
  const ndos = p ? p.numero_dossier + (p.ancien_numero_dossier ? ` (anc. ${p.ancien_numero_dossier})` : "") : "—";

  let y = 36;
  doc.setFont("helvetica", "bold"); doc.text("Identification du patient", 14, y); y += 5;
  doc.setFont("helvetica", "normal");
  doc.text(`Nom / Prénom : ${nom}`, 14, y); y += 5;
  doc.text(`N° dossier : ${ndos}`, 14, y);
  doc.text(`Sexe : ${p?.sexe ?? "—"}`, 110, y); y += 5;
  doc.text(`Âge : ${calcAge(p?.date_naissance)}`, 14, y);
  doc.text(`Date du CRO : ${fmt(report.report_date)}`, 110, y); y += 4;

  autoTable(doc, {
    startY: y + 2,
    head: [["Intervention", ""]],
    body: [
      ["Type d'intervention", report.procedure_type || "—"],
      ["Indication", report.indication || "—"],
      ["Diagnostic préopératoire", report.preoperative_diagnosis || "—"],
      ["Diagnostic postopératoire", report.postoperative_diagnosis || "—"],
      ["Chirurgien", report.surgeon || "—"],
      ["Aides opératoires", report.assistants || "—"],
      ["Anesthésiste", report.anesthetist || "—"],
    ],
    styles: { fontSize: 10, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 64, 175] },
    columnStyles: { 0: { cellWidth: 55, fontStyle: "bold" } },
  });
  // @ts-expect-error jspdf-autotable
  let after = (doc.lastAutoTable?.finalY ?? y) + 4;

  const section = (title: string, body: string | null) => {
    if (!body) return;
    if (after > ph - 30) { doc.addPage(); after = 20; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(10);
    doc.text(title, 14, after); after += 4;
    doc.setFont("helvetica", "normal");
    const lines = doc.splitTextToSize(body, W - 28);
    doc.text(lines, 14, after);
    after += lines.length * 4.5 + 3;
  };

  section("Description opératoire", report.operative_description);
  section("Incidents peropératoires", report.incidents);
  section("Complications", report.complications);
  section("Prélèvements", report.specimens);
  section("Drainages", report.drains);
  section("Consignes post-opératoires", report.postoperative_instructions);
  section("Conclusion", report.conclusion);

  if (after > ph - 30) { doc.addPage(); after = 20; }
  doc.setFontSize(9);
  doc.text(`Signature : ${report.signature || ""}`, 14, ph - 18);
  doc.line(W - 80, ph - 12, W - 14, ph - 12);
  doc.text("Cachet / Signature", W - 80, ph - 6);

  return doc;
}

export async function downloadOperativeReport(report: OperativeReport) {
  const doc = await generateOperativeReportPdf(report);
  doc.save(`CRO_${report.report_date}.pdf`);
}

export async function printOperativeReport(report: OperativeReport) {
  const doc = await generateOperativeReportPdf(report);
  doc.autoPrint();
  const url = doc.output("bloburl");
  window.open(url, "_blank");
}
