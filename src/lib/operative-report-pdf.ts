import jsPDF from "jspdf";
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
  installation?: string | null;
  abord?: string | null;
  exploration?: string | null;
  gestes?: string | null;
  spo?: string | null;
  prelevement_bacterio?: boolean | null;
  prelevement_bacterio_details?: string | null;
  prelevement_anapath?: boolean | null;
  prelevement_anapath_details?: string | null;
  created_at?: string;
};

function fmt(d?: string | null) {
  if (!d) return "—";
  try { return new Date(d).toLocaleDateString("fr-FR"); } catch { return d; }
}

function calcAge(dn?: string | null, tranche?: string | null) {
  if (!dn) return tranche || "—";
  const d = new Date(dn); const now = new Date();
  const mois = (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth() - (now.getDate() < d.getDate() ? 1 : 0);
  return mois < 24 ? `${mois} mois` : `${Math.floor(mois / 12)} ans`;
}

export async function generateOperativeReportPdf(report: OperativeReport) {
  const { data: p } = await supabase
    .from("patients")
    .select("prenom,nom,numero_dossier,date_naissance,tranche_age")
    .eq("id", report.patient_id)
    .maybeSingle();
  const { data: iv } = await supabase.from("interventions").select("temps_numero,temps_groupe_id").eq("id", report.intervention_id).maybeSingle();
  const tempsLabel = iv?.temps_groupe_id && iv.temps_numero ? ` — ${iv.temps_numero === 1 ? "1er" : iv.temps_numero + "ème"} temps` : "";

  const doc = new jsPDF();
  const W = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();

  doc.setFont("helvetica", "bold"); doc.setFontSize(12);
  doc.text("CENTRE HOSPITALIER RÉGIONAL DE THIÈS", W / 2, 14, { align: "center" });
  doc.setFontSize(11);
  doc.text("SERVICE DE CHIRURGIE PÉDIATRIQUE", W / 2, 20, { align: "center" });
  doc.setFontSize(14);
  doc.text(`COMPTE RENDU OPÉRATOIRE DU ${fmt(report.report_date)}${tempsLabel}`, W / 2, 30, { align: "center" });
  doc.setLineWidth(0.3); doc.line(14, 34, W - 14, 34);

  // Cadres identification / équipe
  const boxW = (W - 32) / 2;
  const y0 = 38; const boxH = 28;
  doc.rect(14, y0, boxW, boxH); doc.rect(18 + boxW, y0, boxW, boxH);
  doc.setFontSize(9.5);
  const kv = (x: number, y: number, k: string, v: string, maxW: number) => {
    doc.setFont("helvetica", "bold"); doc.text(k, x, y);
    const kw = doc.getTextWidth(k) + 1.5;
    doc.setFont("helvetica", "normal");
    doc.text(doc.splitTextToSize(v || "—", maxW - kw)[0] ?? "—", x + kw, y);
  };
  kv(17, y0 + 6, "Nom :", p?.nom ?? "—", boxW - 6);
  kv(17, y0 + 12, "Prénoms :", p?.prenom ?? "—", boxW - 6);
  kv(17, y0 + 18, "Âge :", calcAge(p?.date_naissance, p?.tranche_age), boxW - 6);
  kv(17, y0 + 24, "N° dossier :", p?.numero_dossier ?? "—", boxW - 6);
  const x2 = 21 + boxW;
  kv(x2, y0 + 6, "Opérateur(s) :", report.surgeon ?? "", boxW - 6);
  kv(x2, y0 + 12, "Aides :", report.assistants ?? "", boxW - 6);
  kv(x2, y0 + 18, "Anesthésiste :", report.anesthetist ?? "", boxW - 6);
  kv(x2, y0 + 24, "Intervention :", report.procedure_type ?? "", boxW - 6);

  const start = y0 + boxH + 7;
  const limit = ph - 24; // place réservée à la signature
  let after = start;
  let draw = false;
  let fs = 10;
  const lh = () => fs * 0.45;
  const section = (title: string, body?: string | null, always = false) => {
    if (!body && !always) return;
    doc.setFont("helvetica", "bold"); doc.setFontSize(fs + 0.5);
    if (draw) doc.text(title, 14, after);
    after += lh() + 0.6;
    doc.setFont("helvetica", "normal"); doc.setFontSize(fs);
    const lines = doc.splitTextToSize(body || "—", W - 28) as string[];
    if (draw) doc.text(lines, 14, after, { lineHeightFactor: 1.15 });
    after += lines.length * lh() + fs * 0.22;
  };
  const body = () => {
    after = start;
    section("DIAGNOSTIC", report.preoperative_diagnosis);
    section("DIAGNOSTIC POSTOPÉRATOIRE", report.postoperative_diagnosis);
    section("INDICATION", report.indication);
    section("INSTALLATION", report.installation, true);
    section("ABORD", report.abord, true);
    section("EXPLORATION", report.exploration, true);
    section("GESTES", report.gestes, true);
    section("DESCRIPTION OPÉRATOIRE", report.operative_description);
    section("INCIDENTS PEROPÉRATOIRES", report.incidents);
    section("COMPLICATIONS", report.complications);
    section("SUITES POST-OPÉRATOIRES (SPO)", report.spo || report.postoperative_instructions, true);
    section("DRAINAGES", report.drains);
    doc.setFont("helvetica", "bold"); doc.setFontSize(fs + 0.5);
    if (draw) doc.text("PRÉLÈVEMENTS", 14, after);
    after += lh() + 0.6;
    doc.setFont("helvetica", "normal"); doc.setFontSize(fs);
    const chk = (on: boolean | null | undefined, label: string, det?: string | null) => {
      if (draw) {
        const s = fs * 0.33;
        doc.rect(14, after - s, s, s);
        if (on) doc.text("X", 14.4, after - 0.3);
        doc.text(`${label}${on && det ? " : " + det : ""}`, 14 + s + 2, after);
      }
      after += lh() + 0.8;
    };
    chk(report.prelevement_bacterio, "Pus / liquide en bactériologie", report.prelevement_bacterio_details);
    chk(report.prelevement_anapath, "Pièce opératoire en anatomopathologie", report.prelevement_anapath_details);
    if (report.specimens) {
      const l = doc.splitTextToSize(`Autres : ${report.specimens}`, W - 28) as string[];
      if (draw) doc.text(l, 14, after, { lineHeightFactor: 1.15 });
      after += l.length * lh();
    }
    after += 1;
    section("CONCLUSION", report.conclusion);
  };
  // Réduction automatique de la police pour tout faire tenir sur une seule page
  while (fs > 5) { body(); if (after <= limit) break; fs -= 0.25; }
  draw = true; body();

  const sy = Math.min(after, limit);
  doc.setFontSize(10); doc.setFont("helvetica", "bold");
  doc.text("L'opérateur", W - 70, sy + 4);
  doc.setFont("helvetica", "normal");
  doc.text(report.signature || report.surgeon || "", W - 70, sy + 9);
  doc.line(W - 70, sy + 18, W - 14, sy + 18);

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
