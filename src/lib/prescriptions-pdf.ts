import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";

export type PrescriptionPdfInput = {
  patientId: string;
  type: "laboratoire" | "imagerie" | "vpa";
  examens: string[];
  diagnosticPrincipal: string | null;
  notes: string | null;
  date: string; // YYYY-MM-DD
  vpa?: { numero: string | null; date: string | null; decision: "apte" | "non_apte" | "encours"; anesthesiste?: string | null } | null;
};

function fmt(d?: string | null) {
  if (!d) return "";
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

export async function generatePrescriptionPdf(input: PrescriptionPdfInput) {
  const { data: p } = await supabase
    .from("patients")
    .select("prenom,nom,numero_dossier,ancien_numero_dossier,date_naissance,sexe,telephone_parent,adresse")
    .eq("id", input.patientId)
    .maybeSingle();

  const doc = new jsPDF();
  const W = doc.internal.pageSize.getWidth();

  // En-tête
  doc.setFontSize(11); doc.setFont("helvetica", "bold");
  doc.text("CHIRPED — Service de Chirurgie Pédiatrique", 14, 14);
  doc.setFontSize(14);
  const titre =
    input.type === "laboratoire" ? "BULLETIN DE PRESCRIPTION — EXAMENS DE LABORATOIRE"
    : input.type === "imagerie" ? "BULLETIN DE PRESCRIPTION — IMAGERIE MÉDICALE"
    : "VISITE PRÉ-ANESTHÉSIQUE (VPA)";
  doc.text(titre, W / 2, 24, { align: "center" });
  doc.setLineWidth(0.3); doc.line(14, 28, W - 14, 28);

  // Bloc patient
  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  const nomComplet = p ? `${p.prenom} ${p.nom}` : "—";
  const ndos = p ? p.numero_dossier + (p.ancien_numero_dossier ? ` (anc. ${p.ancien_numero_dossier})` : "") : "—";
  const sexe = p?.sexe ?? "—";
  const age = p ? calcAge(p.date_naissance) : "";
  const tel = p?.telephone_parent ?? "—";

  let y = 36;
  doc.setFont("helvetica", "bold"); doc.text("Identification du patient", 14, y); y += 5;
  doc.setFont("helvetica", "normal");
  doc.text(`Nom / Prénom : ${nomComplet}`, 14, y); y += 5;
  doc.text(`N° dossier : ${ndos}`, 14, y);
  doc.text(`Sexe : ${sexe}`, 110, y); y += 5;
  doc.text(`Âge : ${age}`, 14, y);
  doc.text(`Téléphone : ${tel}`, 110, y); y += 5;
  if (p?.adresse) { doc.text(`Adresse : ${p.adresse}`, 14, y); y += 5; }

  y += 2;
  if (input.type !== "vpa") {
    doc.setFont("helvetica", "bold"); doc.text("Diagnostic principal :", 14, y);
    doc.setFont("helvetica", "normal"); doc.text(input.diagnosticPrincipal || "—", 60, y);
    y += 6;
  }

  let afterY: number;
  if (input.type === "vpa") {
    autoTable(doc, {
      startY: y,
      head: [["Champ", "Valeur"]],
      body: [
        ["N° VPA", input.vpa?.numero || "—"],
        ["Date demande VPA", input.vpa?.date ? fmt(input.vpa.date) : "—"],
        ["Décision", input.vpa?.decision === "non_apte" ? "NON APTE" : input.vpa?.decision === "apte" ? "APTE" : input.vpa?.decision === "encours" ? "EN COURS" : "—"],
        ["Anesthésiste-réanimateur", input.vpa?.anesthesiste || "—"],
        ["Diagnostic principal", input.diagnosticPrincipal || "—"],
      ],
      styles: { fontSize: 11, cellPadding: 4 },
      headStyles: { fillColor: [30, 64, 175] },
      columnStyles: { 0: { cellWidth: 50, fontStyle: "bold" } },
    });
    // @ts-expect-error jspdf-autotable adds lastAutoTable
    afterY = (doc.lastAutoTable?.finalY ?? y) + 8;
  } else {
    autoTable(doc, {
      startY: y,
      head: [["#", input.type === "laboratoire" ? "Examen demandé" : "Examen d'imagerie demandé"]],
      body: input.examens.length ? input.examens.map((e, i) => [String(i + 1), e]) : [["—", "Aucun examen sélectionné"]],
      styles: { fontSize: 10, cellPadding: 3 },
      headStyles: { fillColor: [30, 64, 175] },
      columnStyles: { 0: { cellWidth: 12, halign: "center" } },
    });
    // @ts-expect-error jspdf-autotable adds lastAutoTable
    afterY = (doc.lastAutoTable?.finalY ?? y) + 8;
  }

  if (input.notes) {
    doc.setFont("helvetica", "bold");
    doc.text(input.type === "vpa" ? "Observations / Conclusion :" : "Renseignements cliniques / Notes :", 14, afterY);
    doc.setFont("helvetica", "normal");
    const lines = doc.splitTextToSize(input.notes, W - 28);
    doc.text(lines, 14, afterY + 5);
  }

  // Pied
  const ph = doc.internal.pageSize.getHeight();
  doc.setFontSize(9);
  doc.text(`Date : ${fmt(input.date)}`, 14, ph - 25);
  doc.text("Signature / Cachet :", W - 80, ph - 25);
  doc.line(W - 80, ph - 12, W - 14, ph - 12);

  return doc;
}

export async function loadPrescriptionInput(id: string): Promise<PrescriptionPdfInput | null> {
  const { data } = await supabase
    .from("prescriptions")
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .select("patient_id,type,examens,diagnostic_principal,notes,date_prescription,numero_vpa,date_vpa,decision_vpa,anesthesiste_vpa" as any)
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = data as any;
  const t = d.type as "laboratoire" | "imagerie" | "vpa";
  return {
    patientId: d.patient_id,
    type: t,
    examens: (d.examens ?? []) as string[],
    diagnosticPrincipal: d.diagnostic_principal,
    notes: d.notes,
    date: d.date_prescription,
    vpa: t === "vpa" ? { numero: d.numero_vpa, date: d.date_vpa, decision: (d.decision_vpa as "apte" | "non_apte" | "encours") ?? "encours", anesthesiste: d.anesthesiste_vpa ?? null } : null,
  };
}

export async function downloadPrescriptionRecord(id: string) {
  const input = await loadPrescriptionInput(id);
  if (!input) return;
  const doc = await generatePrescriptionPdf(input);
  doc.save(`prescription_${input.type}_${input.date}.pdf`);
}

export async function printPrescriptionRecord(id: string) {
  const input = await loadPrescriptionInput(id);
  if (!input) return;
  const doc = await generatePrescriptionPdf(input);
  doc.autoPrint();
  const url = doc.output("bloburl");
  window.open(url, "_blank");
}

export async function viewPrescriptionRecord(id: string) {
  const input = await loadPrescriptionInput(id);
  if (!input) return;
  const doc = await generatePrescriptionPdf(input);
  const url = doc.output("bloburl");
  window.open(url, "_blank");
}
