import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";

export type SpecialtyKind = "platre" | "kine" | "dilatation";

export type SpecialtyPrescription = {
  id?: string;
  patient_id: string;
  consultation_id?: string | null;
  hospitalisation_id?: string | null;
  kind: SpecialtyKind;
  diagnostic?: string | null;
  indication?: string | null;
  segment?: string | null;
  type_prescription?: string | null;
  intervention_type?: string | null;
  sessions_count?: number | null;
  frequency?: string | null;
  site?: string | null;
  instructions?: string | null;
  observations?: string | null;
  prescription_date: string;
  realization_date?: string | null;
  prescribing_doctor?: string | null;
};

export const KIND_TITLES: Record<SpecialtyKind, string> = {
  platre: "Ordonnance salle de plâtre",
  kine: "Prescription de kinésithérapie",
  dilatation: "Prescription de dilatations",
};

function fmt(d?: string | null) {
  if (!d) return "—";
  try { return new Date(d).toLocaleDateString("fr-FR"); } catch { return d; }
}
function calcAge(dn?: string | null) {
  if (!dn) return "";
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

export async function generateSpecialtyPrescriptionPdf(p: SpecialtyPrescription) {
  const { data: pt } = await supabase
    .from("patients")
    .select("prenom,nom,numero_dossier,ancien_numero_dossier,date_naissance,sexe,telephone_parent,adresse")
    .eq("id", p.patient_id)
    .maybeSingle();

  const doc = new jsPDF();
  const W = doc.internal.pageSize.getWidth();

  doc.setFontSize(11); doc.setFont("helvetica", "bold");
  doc.text("CHIRPED — Service de Chirurgie Pédiatrique", 14, 14);
  doc.setFontSize(14);
  doc.text(KIND_TITLES[p.kind].toUpperCase(), W / 2, 24, { align: "center" });
  doc.setLineWidth(0.3); doc.line(14, 28, W - 14, 28);

  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  const nomComplet = pt ? `${pt.prenom} ${pt.nom}` : "—";
  const ndos = pt ? pt.numero_dossier + (pt.ancien_numero_dossier ? ` (anc. ${pt.ancien_numero_dossier})` : "") : "—";
  const age = pt ? calcAge(pt.date_naissance) : "";

  let y = 36;
  doc.setFont("helvetica", "bold"); doc.text("Identification du patient", 14, y); y += 5;
  doc.setFont("helvetica", "normal");
  doc.text(`Nom / Prénom : ${nomComplet}`, 14, y); y += 5;
  doc.text(`N° dossier : ${ndos}`, 14, y);
  doc.text(`Sexe : ${pt?.sexe ?? "—"}`, 110, y); y += 5;
  doc.text(`Âge : ${age}`, 14, y);
  doc.text(`Téléphone : ${pt?.telephone_parent ?? "—"}`, 110, y); y += 6;

  const rows: [string, string][] = [
    ["Diagnostic", p.diagnostic || "—"],
    ["Indication", p.indication || "—"],
  ];
  if (p.kind === "platre") {
    rows.push(["Segment concerné", p.segment || "—"]);
    rows.push(["Type de plâtre", p.type_prescription || "—"]);
    rows.push(["Type d'intervention", p.intervention_type || "—"]);
  } else if (p.kind === "kine") {
    rows.push(["Type de kinésithérapie", p.type_prescription || "—"]);
    rows.push(["Segment / Zone", p.segment || "—"]);
    rows.push(["Nombre de séances", p.sessions_count?.toString() || "—"]);
    rows.push(["Fréquence", p.frequency || "—"]);
  } else {
    rows.push(["Type de dilatation", p.type_prescription || "—"]);
    rows.push(["Site", p.site || "—"]);
    rows.push(["Nombre de séances", p.sessions_count?.toString() || "—"]);
    rows.push(["Fréquence", p.frequency || "—"]);
  }
  rows.push(["Consignes", p.instructions || "—"]);
  rows.push(["Date de prescription", fmt(p.prescription_date)]);
  if (p.realization_date) rows.push(["Date de réalisation", fmt(p.realization_date)]);
  rows.push(["Médecin prescripteur", p.prescribing_doctor || "—"]);

  autoTable(doc, {
    startY: y,
    head: [["Champ", "Valeur"]],
    body: rows,
    styles: { fontSize: 10, cellPadding: 3 },
    headStyles: { fillColor: [30, 64, 175] },
    columnStyles: { 0: { cellWidth: 55, fontStyle: "bold" } },
  });
  // @ts-expect-error jspdf-autotable adds lastAutoTable
  const afterY: number = (doc.lastAutoTable?.finalY ?? y) + 8;

  if (p.observations) {
    doc.setFont("helvetica", "bold");
    doc.text("Observations :", 14, afterY);
    doc.setFont("helvetica", "normal");
    const lines = doc.splitTextToSize(p.observations, W - 28);
    doc.text(lines, 14, afterY + 5);
  }

  const ph = doc.internal.pageSize.getHeight();
  doc.setFontSize(9);
  doc.text(`Date : ${fmt(p.prescription_date)}`, 14, ph - 25);
  doc.text("Signature du médecin :", W - 80, ph - 25);
  doc.line(W - 80, ph - 12, W - 14, ph - 12);

  return doc;
}

export async function downloadSpecialtyPrescription(p: SpecialtyPrescription) {
  const doc = await generateSpecialtyPrescriptionPdf(p);
  doc.save(`${p.kind}_${p.prescription_date}.pdf`);
}

export async function printSpecialtyPrescription(p: SpecialtyPrescription) {
  const doc = await generateSpecialtyPrescriptionPdf(p);
  doc.autoPrint();
  const url = doc.output("bloburl");
  window.open(url, "_blank");
}

export const KIND_LABELS: Record<SpecialtyKind, string> = {
  platre: "Plâtre",
  kine: "Kinésithérapie",
  dilatation: "Dilatation",
};

export async function viewSpecialtyPrescription(p: SpecialtyPrescription) {
  const doc = await generateSpecialtyPrescriptionPdf(p);
  const url = doc.output("bloburl");
  window.open(url, "_blank");
}
