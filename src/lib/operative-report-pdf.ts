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

export type CroPatientInfo = { prenom: string; nom: string; numero_dossier: string; age: string };

export async function generateOperativeReportPdf(report: OperativeReport) {
  const { data: p } = await supabase
    .from("patients")
    .select("prenom,nom,numero_dossier,date_naissance,tranche_age")
    .eq("id", report.patient_id)
    .maybeSingle();
  const { data: iv } = await supabase.from("interventions").select("temps_numero,temps_groupe_id").eq("id", report.intervention_id).maybeSingle();
  const tempsLabel = iv?.temps_groupe_id && iv.temps_numero ? ` — ${iv.temps_numero === 1 ? "1er" : iv.temps_numero + "ème"} temps` : "";
  const doc = new jsPDF();
  drawOperativeReport(doc, report, { prenom: p?.prenom ?? "", nom: p?.nom ?? "", numero_dossier: p?.numero_dossier ?? "", age: calcAge(p?.date_naissance, p?.tranche_age) }, tempsLabel);
  return doc;
}

/** Même rendu que le CRO du dossier patient, une page par temps. */
export function buildOperativeReportsPdf(items: { report: OperativeReport; tempsLabel: string }[], patient: CroPatientInfo) {
  const doc = new jsPDF();
  items.forEach((it, i) => { if (i) doc.addPage(); drawOperativeReport(doc, it.report, patient, it.tempsLabel); });
  return doc;
}

function drawOperativeReport(doc: jsPDF, report: OperativeReport, pi: CroPatientInfo, tempsLabel: string) {
  const p = { prenom: pi.prenom || "—", nom: pi.nom || "—", numero_dossier: pi.numero_dossier || "—" };

  const W = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const M = 12;
  const C = { pri: [38, 62, 84] as const, soft: [244, 246, 248] as const, line: [214, 220, 226] as const, txt: [33, 37, 41] as const, mute: [108, 117, 125] as const };
  const fill = (c: readonly number[]) => doc.setFillColor(c[0], c[1], c[2]);
  const ink = (c: readonly number[]) => doc.setTextColor(c[0], c[1], c[2]);
  const stroke = (c: readonly number[]) => doc.setDrawColor(c[0], c[1], c[2]);

  // Bandeau d'en-tête
  // En-tête sobre (fond blanc, simple filet) pour économiser l'encre
  stroke(C.pri); doc.setLineWidth(0.6); doc.line(M, 24, W - M, 24);
  ink(C.pri);
  doc.setFont("helvetica", "bold"); doc.setFontSize(11);
  doc.text("CENTRE HOSPITALIER RÉGIONAL DE THIÈS", M, 9);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  doc.text("Service de Chirurgie Pédiatrique", M, 14.5);
  doc.setFont("helvetica", "bold"); doc.setFontSize(14);
  doc.text("COMPTE RENDU OPÉRATOIRE", W - M, 11, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(9.5);
  doc.text(`Date : ${fmt(report.report_date)}${tempsLabel}`, W - M, 18, { align: "right" });

  // Cartes identité / équipe
  const y0 = 31; const boxH = 30; const gap = 4; const boxW = (W - 2 * M - gap) / 2;
  const card = (x: number, title: string, rows: [string, string][]) => {
    stroke(C.line); doc.setLineWidth(0.2);
    doc.roundedRect(x, y0, boxW, boxH, 2, 2, "S");
    ink(C.pri); doc.setFont("helvetica", "bold"); doc.setFontSize(8.5);
    doc.text(title.toUpperCase(), x + 3, y0 + 5);
    doc.setFontSize(9);
    rows.forEach(([k, v], i) => {
      const yy = y0 + 11 + i * 5;
      ink(C.mute); doc.setFont("helvetica", "normal"); doc.text(k, x + 3, yy);
      ink(C.txt); doc.setFont("helvetica", "bold");
      doc.text((doc.splitTextToSize(v || "—", boxW - 32) as string[])[0] ?? "—", x + 29, yy);
    });
  };
  card(M, "Patient", [["Nom", p.nom], ["Prénoms", p.prenom], ["Âge", pi.age || "—"], ["N° dossier", p.numero_dossier]]);
  card(M + boxW + gap, "Équipe opératoire", [["Opérateur(s)", report.surgeon ?? ""], ["Aides", report.assistants ?? ""], ["Anesthésiste", report.anesthetist ?? ""], ["Intervention", report.procedure_type ?? ""]]);

  const start = y0 + boxH + 6;
  const limit = ph - 26;
  let after = start;
  let draw = false;
  let fs = 10;
  const lh = () => fs * 0.45;
  const title = (t: string) => {
    if (draw) {
      ink(C.pri); doc.setFont("helvetica", "bold"); doc.setFontSize(fs - 0.5);
      doc.setCharSpace(0.25); doc.text(t, M, after); doc.setCharSpace(0);
      stroke(C.line); doc.setLineWidth(0.25); doc.line(M, after + 1.4, W - M, after + 1.4);
    }
    after += lh() + 2.2;
  };
  const section = (t: string, body?: string | null, always = false) => {
    if (!body && !always) return;
    title(t);
    doc.setFont("helvetica", "normal"); doc.setFontSize(fs);
    const width = W - 2 * M;
    const step = lh() * 1.15;
    const paras = (body || "—").split(/\r?\n/);
    if (draw) ink(body ? C.txt : C.mute);
    let n = 0;
    paras.forEach((para) => {
      const lines = doc.splitTextToSize(para.trim() || " ", width) as string[];
      lines.forEach((line, i) => {
        if (draw) {
          const last = i === lines.length - 1;
          if (last) doc.text(line, M, after + n * step);
          else {
            const words = line.trim().split(/\s+/);
            const y = after + n * step;
            if (words.length < 2) doc.text(line, M, y);
            else {
              const used = words.reduce((a, w) => a + doc.getTextWidth(w), 0);
              const gap = (width - used) / (words.length - 1);
              let x = M;
              words.forEach((w) => { doc.text(w, x, y); x += doc.getTextWidth(w) + gap; });
            }
          }
        }
        n++;
      });
    });
    after += n * step + fs * 0.55;
  };
  const body = () => {
    after = start;
    section("DIAGNOSTIC", report.preoperative_diagnosis);
    section("DIAGNOSTIC POSTOPÉRATOIRE", report.postoperative_diagnosis);
    section("INDICATION", report.indication);
    section("1. INSTALLATION", report.installation, true);
    section("2. VOIE D'ABORD", report.abord, true);
    section("3. EXPLORATION", report.exploration, true);
    section("4. GESTES OPÉRATOIRES", report.gestes, true);
    section("DESCRIPTION OPÉRATOIRE", report.operative_description);
    section("INCIDENTS PEROPÉRATOIRES", report.incidents);
    section("COMPLICATIONS", report.complications);
    section("5. SUITES POST-OPÉRATOIRES (SPO)", report.spo || report.postoperative_instructions, true);
    section("DRAINAGES", report.drains);
    title("PRÉLÈVEMENTS");
    doc.setFont("helvetica", "normal"); doc.setFontSize(fs);
    const chk = (on: boolean | null | undefined, label: string, det?: string | null) => {
      if (draw) {
        const sz = fs * 0.33;
        stroke(C.pri); doc.setLineWidth(0.3);
        if (on) { fill(C.pri); doc.rect(M, after - sz, sz, sz, "FD"); } else doc.rect(M, after - sz, sz, sz);
        ink(C.txt); doc.text(`${label}${on && det ? " : " + det : ""}`, M + sz + 2, after);
      }
      after += lh() + 0.8;
    };
    chk(report.prelevement_bacterio, "Pus / liquide en bactériologie", report.prelevement_bacterio_details);
    chk(report.prelevement_anapath, "Pièce opératoire en anatomopathologie", report.prelevement_anapath_details);
    if (report.specimens) {
      const l = doc.splitTextToSize(`Autres : ${report.specimens}`, W - 2 * M - 3) as string[];
      if (draw) { ink(C.txt); doc.text(l, M, after, { lineHeightFactor: 1.15 }); }
      after += l.length * lh();
    }
    after += 1;
    section("CONCLUSION", report.conclusion);
  };
  while (fs > 5) { body(); if (after <= limit) break; fs -= 0.25; }
  draw = true; body();

  // Signature
  const sy = Math.min(after + 2, limit);
  fill(C.soft); stroke(C.line); doc.roundedRect(W - M - 62, sy, 62, 20, 2, 2, "FD");
  ink(C.pri); doc.setFont("helvetica", "bold"); doc.setFontSize(9);
  doc.text("L'opérateur", W - M - 59, sy + 5);
  ink(C.txt); doc.setFont("helvetica", "normal"); doc.setFontSize(9.5);
  doc.text(report.signature || report.surgeon || "", W - M - 59, sy + 11);

  // Pied de page
  stroke(C.line); doc.setLineWidth(0.2); doc.line(M, ph - 8, W - M, ph - 8);
  ink(C.mute); doc.setFontSize(7.5);
  doc.text(`CHR Thiès · Chirurgie pédiatrique · ${pi.prenom} ${pi.nom} · ${pi.numero_dossier}`, M, ph - 4);
  doc.text(`Édité le ${new Date().toLocaleDateString("fr-FR")}`, W - M, ph - 4, { align: "right" });
  ink(C.txt);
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
