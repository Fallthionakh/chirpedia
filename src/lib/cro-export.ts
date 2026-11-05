import {
  Document, Packer, Paragraph, TextRun, AlignmentType, Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType, TabStopType,
} from "docx";
import { buildOperativeReportsPdf, type OperativeReport, type CroPatientInfo } from "@/lib/operative-report-pdf";

export type CroExportTemps = {
  date_operatoire: string; type_intervention: string; diagnostic_preop: string; diagnostic_postop?: string; indication: string;
  chirurgien: string; aide_operatoire: string; anesthesiste: string; type_anesthesie: string;
  installation: string; abord: string; exploration: string; gestes: string; spo: string; incidents: string; conclusion: string;
  complications?: string; compte_rendu?: string;
  prelevement_bacterio?: boolean; prelevement_bacterio_details?: string;
  prelevement_anapath?: boolean; prelevement_anapath_details?: string;
};
export type CroExportPatient = CroPatientInfo;

const nz = (v?: string | null) => (v && v.trim() ? v.trim() : null);
const tempsLabel = (i: number, n: number) => (n > 1 ? ` — ${i === 0 ? "1er" : i + 1 + "ème"} temps` : "");

export function tempsToReport(t: CroExportTemps): OperativeReport {
  return {
    id: "", intervention_id: "", patient_id: "", report_date: t.date_operatoire,
    surgeon: nz(t.chirurgien), assistants: nz(t.aide_operatoire),
    anesthetist: [nz(t.anesthesiste), nz(t.type_anesthesie)].filter(Boolean).join(" — ") || null,
    preoperative_diagnosis: nz(t.diagnostic_preop), postoperative_diagnosis: nz(t.diagnostic_postop),
    indication: nz(t.indication), procedure_type: nz(t.type_intervention),
    operative_description: null, incidents: nz(t.incidents), complications: nz(t.complications),
    specimens: null, drains: null, postoperative_instructions: null, conclusion: nz(t.conclusion), signature: null,
    installation: nz(t.installation), abord: nz(t.abord), exploration: nz(t.exploration), gestes: nz(t.gestes) ?? nz(t.compte_rendu), spo: nz(t.spo),
    prelevement_bacterio: !!t.prelevement_bacterio, prelevement_bacterio_details: nz(t.prelevement_bacterio_details),
    prelevement_anapath: !!t.prelevement_anapath, prelevement_anapath_details: nz(t.prelevement_anapath_details),
  };
}

const fname = (p: CroExportPatient, ext: string) => `CRO_${`${p.prenom} ${p.nom}`.trim().replace(/\s+/g, "_")}.${ext}`;
const frDate = (d: string) => (d ? new Date(d).toLocaleDateString("fr-FR") : "—");

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function downloadCroPdf(p: CroExportPatient, temps: CroExportTemps[]) {
  const doc = buildOperativeReportsPdf(temps.map((t, i) => ({ report: tempsToReport(t), tempsLabel: tempsLabel(i, temps.length) })), p);
  doc.save(fname(p, "pdf"));
}

const PRI = "155E8C", LINE = "C4D6E4", MUTE = "6C757D";

export async function downloadCroWord(p: CroExportPatient, temps: CroExportTemps[]) {
  const children: (Paragraph | Table)[] = [];
  const W = 9638; // A4, marges ~2 cm
  const half = W / 2;
  const border = { style: BorderStyle.SINGLE, size: 4, color: LINE };
  const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const card = (title: string, rows: [string, string][]) => new TableCell({
    width: { size: half, type: WidthType.DXA }, borders: { top: border, bottom: border, left: border, right: border },
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: [
      new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: title.toUpperCase(), bold: true, color: PRI, size: 17 })] }),
      ...rows.map(([k, v]) => new Paragraph({ tabStops: [{ type: TabStopType.LEFT, position: 1650 }], children: [new TextRun({ text: k, color: MUTE, size: 18 }), new TextRun({ text: `\t${v || "—"}`, bold: true, size: 18 })] })),
    ],
  });
  const section = (t: string, body: string | null | undefined, always = false) => {
    if (!body && !always) return;
    children.push(new Paragraph({ spacing: { before: 120, after: 40 }, border: { left: { style: BorderStyle.SINGLE, size: 18, color: PRI, space: 4 } }, children: [new TextRun({ text: t, bold: true, color: PRI, size: 20 })] }));
    (body || "—").split("\n").forEach((l) => children.push(new Paragraph({ indent: { left: 120 }, children: [new TextRun({ text: l, size: 20, color: body ? "212529" : MUTE })] })));
  };

  temps.forEach((t, i) => {
    const r = tempsToReport(t);
    children.push(
      new Paragraph({ pageBreakBefore: i > 0, tabStops: [{ type: TabStopType.RIGHT, position: W }], children: [
        new TextRun({ text: "CENTRE HOSPITALIER RÉGIONAL DE THIÈS", bold: true, color: PRI, size: 22 }),
        new TextRun({ text: "\tCOMPTE RENDU OPÉRATOIRE", bold: true, color: PRI, size: 28 }),
      ] }),
      new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: W }], spacing: { after: 160 }, border: { bottom: { style: BorderStyle.SINGLE, size: 10, color: PRI, space: 4 } }, children: [
        new TextRun({ text: "Service de Chirurgie Pédiatrique", color: PRI, size: 18 }),
        new TextRun({ text: `\tDate : ${frDate(r.report_date)}${tempsLabel(i, temps.length)}`, color: PRI, size: 19 }),
      ] }),
      new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [half, half], borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none }, rows: [new TableRow({ children: [
        card("Patient", [["Nom", p.nom], ["Prénoms", p.prenom], ["Âge", p.age], ["N° dossier", p.numero_dossier]]),
        card("Équipe opératoire", [["Opérateur(s)", r.surgeon ?? ""], ["Aides", r.assistants ?? ""], ["Anesthésiste", r.anesthetist ?? ""], ["Intervention", r.procedure_type ?? ""]]),
      ] })] }),
      new Paragraph({ spacing: { after: 60 }, children: [] }),
    );
    section("DIAGNOSTIC", r.preoperative_diagnosis);
    section("DIAGNOSTIC POSTOPÉRATOIRE", r.postoperative_diagnosis);
    section("INDICATION", r.indication);
    section("1. INSTALLATION", r.installation, true);
    section("2. VOIE D'ABORD", r.abord, true);
    section("3. EXPLORATION", r.exploration, true);
    section("4. GESTES OPÉRATOIRES", r.gestes, true);
    section("INCIDENTS PEROPÉRATOIRES", r.incidents);
    section("COMPLICATIONS", r.complications);
    section("5. SUITES POST-OPÉRATOIRES (SPO)", r.spo, true);
    children.push(new Paragraph({ spacing: { before: 120, after: 40 }, border: { left: { style: BorderStyle.SINGLE, size: 18, color: PRI, space: 4 } }, children: [new TextRun({ text: "PRÉLÈVEMENTS", bold: true, color: PRI, size: 20 })] }));
    const chk = (on: boolean | null | undefined, label: string, det?: string | null) =>
      children.push(new Paragraph({ indent: { left: 120 }, children: [new TextRun({ text: on ? "☒ " : "☐ ", color: PRI, size: 20 }), new TextRun({ text: `${label}${on && det ? " : " + det : ""}`, size: 20 })] }));
    chk(r.prelevement_bacterio, "Pus / liquide en bactériologie", r.prelevement_bacterio_details);
    chk(r.prelevement_anapath, "Pièce opératoire en anatomopathologie", r.prelevement_anapath_details);
    section("CONCLUSION", r.conclusion);
    children.push(new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [W - 3500, 3500], borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none }, rows: [new TableRow({ children: [
      new TableCell({ width: { size: W - 3500, type: WidthType.DXA }, borders: { top: none, bottom: none, left: none, right: none }, children: [new Paragraph({ children: [] })] }),
      new TableCell({ width: { size: 3500, type: WidthType.DXA }, shading: { fill: "E8F2F9", type: ShadingType.CLEAR, color: "auto" }, borders: { top: border, bottom: border, left: border, right: border }, margins: { top: 80, bottom: 400, left: 120, right: 120 }, children: [
        new Paragraph({ children: [new TextRun({ text: "L'opérateur", bold: true, color: PRI, size: 18 })] }),
        new Paragraph({ children: [new TextRun({ text: r.surgeon ?? "", size: 19 })] }),
      ] }),
    ] })] }));
  });

  const doc = new Document({
    styles: { default: { document: { run: { font: "Helvetica", size: 20 } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 700, bottom: 700, left: 1134, right: 1134 } } },
      children,
    }],
  });
  download(await Packer.toBlob(doc), fname(p, "docx"));
}

/** Charge les CRO enregistrés (ou les données d'intervention) pour plusieurs temps d'un même patient. */
export async function loadGroupedCro(interventionIds: string[], patientId: string): Promise<{ patient: CroExportPatient; temps: CroExportTemps[]; numeros: number[]; ids: string[] }> {
  const { supabase } = await import("@/integrations/supabase/client");
  const [{ data: ivs }, { data: reps }, { data: p }] = await Promise.all([
    supabase.from("interventions").select("id,temps_numero,date_operatoire,type_intervention,chirurgien,aide_operatoire,anesthesiste,diagnostic_preop,diagnostic_postop,compte_rendu,complications,observation_postop").in("id", interventionIds),
    supabase.from("operative_reports").select("*").in("intervention_id", interventionIds).is("deleted_at", null),
    supabase.from("patients").select("prenom,nom,numero_dossier,date_naissance,tranche_age").eq("id", patientId).maybeSingle(),
  ]);
  const s = (v: unknown) => (typeof v === "string" ? v : "");
  const sorted = [...(ivs ?? [])].sort((a, b) => (a.temps_numero ?? 0) - (b.temps_numero ?? 0));
  const temps: CroExportTemps[] = sorted.map((iv) => {
    const r = (reps ?? []).find((x) => x.intervention_id === iv.id);
    return {
      date_operatoire: s(r?.report_date || iv.date_operatoire), type_intervention: s(r?.procedure_type || iv.type_intervention),
      diagnostic_preop: s(r?.preoperative_diagnosis || iv.diagnostic_preop), diagnostic_postop: s(r?.postoperative_diagnosis || iv.diagnostic_postop),
      indication: s(r?.indication), chirurgien: s(r?.surgeon || iv.chirurgien), aide_operatoire: s(r?.assistants || iv.aide_operatoire),
      anesthesiste: s(r?.anesthetist || iv.anesthesiste), type_anesthesie: "",
      installation: s(r?.installation), abord: s(r?.abord), exploration: s(r?.exploration),
      gestes: s(r?.gestes || r?.operative_description || iv.compte_rendu), spo: s(r?.spo || r?.postoperative_instructions || iv.observation_postop),
      incidents: s(r?.incidents), conclusion: s(r?.conclusion), complications: s(r?.complications || iv.complications),
      prelevement_bacterio: !!r?.prelevement_bacterio, prelevement_bacterio_details: s(r?.prelevement_bacterio_details),
      prelevement_anapath: !!r?.prelevement_anapath, prelevement_anapath_details: s(r?.prelevement_anapath_details),
    };
  });
  let age = p?.tranche_age || "—";
  if (p?.date_naissance) {
    const d = new Date(p.date_naissance); const now = new Date();
    const m = (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth() - (now.getDate() < d.getDate() ? 1 : 0);
    age = m < 24 ? `${m} mois` : `${Math.floor(m / 12)} ans`;
  }
  return { patient: { prenom: p?.prenom ?? "", nom: p?.nom ?? "", numero_dossier: p?.numero_dossier ?? "", age }, temps, numeros: sorted.map((x) => x.temps_numero ?? 0), ids: sorted.map((x) => x.id) };
}

export function groupedCroPdfBlob(p: CroExportPatient, temps: CroExportTemps[]) {
  return buildOperativeReportsPdf(temps.map((t, i) => ({ report: tempsToReport(t), tempsLabel: tempsLabel(i, temps.length) })), p).output("blob");
}
