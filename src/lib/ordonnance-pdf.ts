import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";
import {
  TREATMENT_PDF_SELECT,
  treatmentDosage,
  treatmentName,
  treatmentRhythm,
  treatmentRoute,
  type TreatmentRow,
} from "@/lib/ordonnance-sortie-pdf";

function fmt(value?: string | null) {
  if (!value) return "—";
  try { return new Date(value).toLocaleDateString("fr-FR"); } catch { return value; }
}

export async function fetchTreatmentsByIds(ids: string[]): Promise<TreatmentRow[]> {
  if (!ids.length) return [];
  const { data, error } = await supabase.from("traitements").select(TREATMENT_PDF_SELECT).in("id", ids).order("created_at");
  if (error) throw error;
  return (data ?? []) as unknown as TreatmentRow[];
}

/** Ordonnance imprimable pour une ou plusieurs prescriptions qui viennent d'être enregistrées. */
export async function generateOrdonnancePdf(input: { patientId: string; treatments: TreatmentRow[]; prescripteur?: string | null; date?: string | null; entries?: string[][] }) {
  const { data: p } = await supabase
    .from("patients")
    .select("prenom,nom,numero_dossier,ancien_numero_dossier,date_naissance,sexe,telephone_parent,adresse")
    .eq("id", input.patientId)
    .maybeSingle();

  const doc = new jsPDF();
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const dateLabel = fmt(input.date ?? new Date().toISOString());

  doc.setFontSize(11); doc.setFont("helvetica", "bold");
  doc.text("CHIRPED — Service de Chirurgie Pédiatrique", 14, 14);
  doc.setFontSize(14);
  doc.text("ORDONNANCE", W / 2, 24, { align: "center" });
  doc.setLineWidth(0.3); doc.line(14, 28, W - 14, 28);

  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  let y = 36;
  doc.text(`Nom / Prénom : ${p ? `${p.prenom} ${p.nom}` : "—"}`, 14, y); y += 5;
  doc.text(`N° dossier : ${p?.numero_dossier ?? "—"}`, 14, y);
  doc.text(`Sexe : ${p?.sexe ?? "—"}`, 110, y); y += 5;
  doc.text(`Date de naissance : ${fmt(p?.date_naissance)}`, 14, y);
  doc.text(`Téléphone : ${p?.telephone_parent ?? "—"}`, 110, y); y += 5;
  const weight = input.treatments.find((t) => t.poids_prescription)?.poids_prescription;
  doc.text(`Poids : ${weight ? `${weight} kg` : "—"}`, 14, y);
  doc.text(`Date : ${dateLabel}`, 110, y); y += 7;

  if (input.entries && input.entries.length) {
    y += 2;
    input.entries.forEach((lines, i) => {
      if (y > H - 45) { doc.addPage(); y = 20; }
      doc.setFont("helvetica", "bold"); doc.setFontSize(10);
      doc.text(`${i + 1}.`, 14, y);
      lines.forEach((line, j) => {
        doc.setFont("helvetica", j === 0 ? "bold" : "normal");
        const wrapped = doc.splitTextToSize(line, W - 34) as string[];
        wrapped.forEach((w) => { if (y > H - 35) { doc.addPage(); y = 20; } doc.text(w, 22, y); y += 5; });
      });
      y += 3;
    });
  } else autoTable(doc, {
    startY: y,
    head: [["#", "Traitement", "Dosage", "Voie / Forme", "Rythme et durée", "Instructions"]],
    body: input.treatments.length
      ? input.treatments.map((t, i) => [String(i + 1), treatmentName(t), treatmentDosage(t), treatmentRoute(t), treatmentRhythm(t), t.instructions || "—"])
      : [["—", "Aucun traitement", "", "", "", ""]],
    styles: { fontSize: 9, cellPadding: 3, overflow: "linebreak" },
    headStyles: { fillColor: [30, 64, 175] },
    columnStyles: { 0: { cellWidth: 8, halign: "center" } },
  });

  doc.setFontSize(9);
  doc.text(`Prescripteur : ${input.prescripteur || "—"}`, 14, H - 25);
  doc.text("Signature / Cachet :", W - 80, H - 25);
  doc.line(W - 80, H - 12, W - 14, H - 12);
  return doc;
}
