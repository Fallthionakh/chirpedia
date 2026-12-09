// Résumés de consultation et d'hospitalisation : texte + PDF visualisable / téléchargeable.
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";
import { DEVENIRS, ageDisplay, formatDate, sexeLabel } from "@/lib/medical";
import {
  TREATMENT_PDF_SELECT,
  treatmentDosage,
  treatmentName,
  treatmentRhythm,
  treatmentRoute,
  type TreatmentRow,
} from "@/lib/ordonnance-sortie-pdf";
import { STATUS_LABEL, VITALS_DISCLAIMER, interpretVitals, type SurveillanceRow } from "@/lib/vital-signs";

type Row = Record<string, unknown>;

const HEADER_BLUE: [number, number, number] = [30, 64, 175];
const ROW_ALT: [number, number, number] = [239, 246, 255];

const txt = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};
const dash = (v: unknown) => txt(v) ?? "—";

const joinFr = (values: string[]) => values.join(", ").replace(/, ([^,]*)$/, " et $1");

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

function daysBetween(a?: string | null, b?: string | null) {
  if (!a || !b) return null;
  const da = new Date(String(a).slice(0, 10)).getTime();
  const db = new Date(String(b).slice(0, 10)).getTime();
  if (!Number.isFinite(da) || !Number.isFinite(db)) return null;
  return Math.round((db - da) / 86_400_000);
}

function identityLine(patient: Row | null | undefined) {
  if (!patient) return null;
  const name = `${txt(patient.prenom) ?? ""} ${txt(patient.nom) ?? ""}`.trim() || "Patient";
  return `${name} (n° ${dash(patient.numero_dossier)}), ${sexeLabel(patient.sexe as string).toLowerCase()} de ${ageDisplay(patient as never)}.`;
}

// ---------------------------------------------------------------- Consultation

export type ConsultationSummaryData = {
  patient: Row | null;
  consultation: Row;
  diagnostics: { type: string; nom: string }[];
  prescriptions: Row[];
  treatments: TreatmentRow[];
};

export function buildConsultationSummary(d: ConsultationSummaryData): string[] {
  const c = d.consultation;
  const out: string[] = [];
  const id = identityLine(d.patient);
  if (id) out.push(id);

  out.push(
    `Consultation du ${formatDate(c.date_consultation as string)}${txt(c.motif) ? `, motivée par : ${txt(c.motif)}` : ""}.`,
  );

  const principal =
    d.diagnostics.filter((x) => x.type === "principal").map((x) => x.nom).filter(Boolean).join(", ") ||
    txt(c.diagnostic_principal);
  const secondaires = d.diagnostics.filter((x) => x.type === "secondaire").map((x) => x.nom).filter(Boolean);
  if (principal) out.push(`Diagnostic principal : ${principal}.${secondaires.length ? ` Diagnostics secondaires : ${joinFr(secondaires)}.` : ""}`);

  if (txt(c.plaintes)) out.push(`Plaintes : ${txt(c.plaintes)}`);
  if (txt(c.examen_clinique)) out.push(`Examen clinique : ${txt(c.examen_clinique)}`);
  if (txt(c.poids)) out.push(`Poids relevé : ${txt(c.poids)} kg.`);

  const delaiConsult = daysBetween(c.date_survenue as string, (c.date_premiere_consultation ?? c.date_consultation) as string);
  const delaiSoin = daysBetween(c.date_premiere_consultation as string, c.date_premier_soin as string);
  const delais: string[] = [];
  if (delaiConsult !== null) delais.push(`délai de consultation ${plural(Math.abs(delaiConsult), "jour")}`);
  if (delaiSoin !== null) delais.push(`délai de prise en charge ${plural(Math.abs(delaiSoin), "jour")}`);
  if (delais.length) out.push(`Délais : ${joinFr(delais)}.`);

  const exams = d.prescriptions.flatMap((p) => ((p.examens as string[]) ?? []));
  const vpa = d.prescriptions.filter((p) => p.type === "vpa");
  if (exams.length) out.push(`Examens prescrits : ${joinFr(Array.from(new Set(exams)))}.`);
  if (vpa.length) out.push(`${plural(vpa.length, "demande de visite pré-anesthésique", "demandes de visite pré-anesthésique")} enregistrée(s).`);

  if (d.treatments.length) {
    out.push(`Traitements prescrits : ${joinFr(Array.from(new Set(d.treatments.map((t) => treatmentName(t)))))}.`);
  }

  if (txt(c.conduite_a_tenir)) out.push(`Conduite à tenir : ${txt(c.conduite_a_tenir)}`);
  out.push(`Statut de la consultation : ${c.statut === "arrive_decede" ? "arrivé décédé" : c.statut === "deces_consultation" ? "décès en cours de consultation" : c.statut === "termine" ? "terminée" : "en cours"}.`);
  if (txt(c.date_deces)) out.push(`Décès constaté le ${formatDate(c.date_deces as string)}${txt(c.motif_deces) ? ` — ${txt(c.motif_deces)}` : ""}.`);

  return out;
}

export async function fetchConsultationSummary(consultationId: string): Promise<ConsultationSummaryData> {
  const { data: consultation, error } = await supabase
    .from("consultations")
    .select("*,patient:patients(*)")
    .eq("id", consultationId)
    .single();
  if (error) throw new Error(`Impossible de charger la consultation : ${error.message}`);
  const row = consultation as unknown as Row & { patient: Row | null };

  const [diagRes, prescRes, trtRes] = await Promise.all([
    supabase.from("consultation_diagnostics").select("type,pathologie:pathologies(nom),diagnostic_libre").eq("consultation_id", consultationId),
    supabase.from("prescriptions").select("*").eq("consultation_id", consultationId).is("deleted_at", null),
    supabase.from("traitements").select(TREATMENT_PDF_SELECT).eq("consultation_id", consultationId).is("deleted_at", null).order("created_at"),
  ]);

  const diagnostics = ((diagRes.data ?? []) as { type: string; pathologie: { nom: string } | null; diagnostic_libre: string | null }[])
    .map((x) => ({ type: x.type, nom: x.pathologie?.nom ?? x.diagnostic_libre ?? "" }))
    .filter((x) => x.nom);

  return {
    patient: row.patient ?? null,
    consultation: row,
    diagnostics,
    prescriptions: (prescRes.data ?? []) as Row[],
    treatments: (trtRes.data ?? []) as unknown as TreatmentRow[],
  };
}

// ------------------------------------------------------------ Hospitalisation

export type HospiSummaryData = {
  patient: Row | null;
  hospitalisation: Row;
  surveillances: SurveillanceRow[];
  treatments: TreatmentRow[];
  interventions: Row[];
};

export function buildHospitalisationSummary(d: HospiSummaryData): string[] {
  const h = d.hospitalisation;
  const out: string[] = [];
  const id = identityLine(d.patient);
  if (id) out.push(id);

  const sortie = (h.discharge_date ?? h.date_sortie) as string | null;
  const duree = daysBetween(h.date_entree as string, sortie ?? new Date().toISOString());
  const kind = h.type_sejour === "observation" ? "Mise en observation" : "Hospitalisation";
  out.push(
    `${kind} du ${formatDate(h.date_entree as string)}${sortie ? ` au ${formatDate(sortie)}` : " (séjour en cours)"}${duree !== null ? `, soit ${plural(Math.max(duree, 0), "jour")}` : ""}${txt(h.service) ? `, service ${txt(h.service)}` : ""}${txt(h.lit) ? `, lit ${txt(h.lit)}` : ""}.`,
  );
  if (txt(h.motif)) out.push(`Motif d'admission : ${txt(h.motif)}`);
  if (txt(h.diagnostic_entree)) out.push(`Diagnostic d'entrée : ${txt(h.diagnostic_entree)}`);
  if (txt(h.observations)) out.push(`Observations : ${txt(h.observations)}`);

  if (d.interventions.length) {
    out.push(
      `${plural(d.interventions.length, "intervention")} au cours du séjour : ${joinFr(
        d.interventions.map((i) => `${dash(i.type_intervention)} le ${formatDate(i.date_operatoire as string)}`),
      )}.`,
    );
  }

  if (d.treatments.length) {
    out.push(`Traitements administrés : ${joinFr(Array.from(new Set(d.treatments.map((t) => treatmentName(t)))))}.`);
  }

  if (d.surveillances.length) {
    const last = d.surveillances[0];
    const vitals = interpretVitals(last, d.patient as never);
    out.push(
      `${plural(d.surveillances.length, "relevé")} de constantes${last?.observation_date ? `, le dernier le ${formatDate(last.observation_date)}` : ""}.${vitals ? ` ${vitals.summary}` : ""}`,
    );
  }

  if (txt(h.diagnostic_sortie)) out.push(`Diagnostic de sortie : ${txt(h.diagnostic_sortie)}`);
  if (txt(h.discharge_reason)) out.push(`Motif d'exéat : ${txt(h.discharge_reason)}${txt(h.discharge_time) ? ` à ${txt(h.discharge_time)}` : ""}.`);
  if (txt(h.discharge_summary)) out.push(`Résumé de sortie : ${txt(h.discharge_summary)}`);
  if (txt(h.discharge_treatment)) out.push(`Traitement de sortie : ${txt(h.discharge_treatment)}`);
  const devenir = DEVENIRS.find((x) => x.value === h.devenir)?.label;
  if (devenir) out.push(`Devenir : ${devenir.toLowerCase()}${txt(h.devenir_commentaire) ? ` — ${txt(h.devenir_commentaire)}` : ""}.`);
  out.push(`Statut du séjour : ${h.hospitalization_status === "cloturee" ? "clôturé" : "en cours"}.`);

  return out;
}

export async function fetchHospitalisationSummary(hospitalisationId: string): Promise<HospiSummaryData> {
  const { data: hospi, error } = await supabase
    .from("hospitalisations")
    .select("*,patient:patients(*)")
    .eq("id", hospitalisationId)
    .single();
  if (error) throw new Error(`Impossible de charger l'hospitalisation : ${error.message}`);
  const row = hospi as unknown as Row & { patient: Row | null };

  const [svRes, trtRes, itvRes] = await Promise.all([
    supabase
      .from("hospital_surveillance")
      .select("observation_date,temperature,systolic_bp,diastolic_bp,pulse,respiratory_rate,urine_output,poids,observations")
      .eq("hospitalisation_id", hospitalisationId)
      .is("deleted_at", null)
      .order("observation_date", { ascending: false }),
    supabase.from("traitements").select(TREATMENT_PDF_SELECT).eq("hospitalisation_id", hospitalisationId).is("deleted_at", null).order("created_at"),
    supabase.from("interventions").select("*").eq("hospitalisation_id", hospitalisationId).is("deleted_at", null).order("date_operatoire"),
  ]);

  return {
    patient: row.patient ?? null,
    hospitalisation: row,
    surveillances: (svRes.data ?? []) as unknown as SurveillanceRow[],
    treatments: (trtRes.data ?? []) as unknown as TreatmentRow[],
    interventions: (itvRes.data ?? []) as Row[],
  };
}

// ------------------------------------------------------------------ Rendu PDF

type PdfSection = { title: string; head: string[]; body: string[][]; widths?: number[] };

function renderSummaryPdf(opts: {
  title: string;
  subtitle: string;
  patient: Row | null;
  paragraphs: string[];
  sections: PdfSection[];
  footnote?: string | null;
}) {
  const doc = new jsPDF();
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();

  doc.setFont("helvetica", "bold"); doc.setFontSize(11);
  doc.setTextColor(...HEADER_BLUE);
  doc.text("CHIRPED — Service de Chirurgie Pédiatrique", 14, 14);
  doc.setFontSize(14);
  doc.text(opts.title.toUpperCase(), W / 2, 23, { align: "center" });
  doc.setDrawColor(...HEADER_BLUE); doc.setLineWidth(0.4); doc.line(14, 27, W - 14, 27);
  doc.setTextColor(0, 0, 0);

  const p = opts.patient;
  doc.setFontSize(12);
  doc.text(`${txt(p?.prenom) ?? ""} ${txt(p?.nom) ?? ""}`.trim() || "—", 14, 35);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  doc.text(
    `N° ${dash(p?.numero_dossier)} · ${sexeLabel((p?.sexe as string) ?? null)} · ${p ? ageDisplay(p as never) : "—"}`,
    14,
    40,
  );
  doc.text(`${opts.subtitle}     Édité le : ${formatDate(new Date())}`, 14, 45);

  let y = 53;
  const ensure = (needed = 20) => { if (y + needed > H - 15) { doc.addPage(); y = 20; } };

  const sectionTitle = (title: string) => {
    ensure(14);
    doc.setFillColor(...HEADER_BLUE);
    doc.rect(14, y, W - 28, 6, "F");
    doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(10);
    doc.text(title, 16, y + 4.2);
    doc.setTextColor(0, 0, 0); doc.setFont("helvetica", "normal");
    y += 9;
  };

  sectionTitle("Résumé");
  doc.setFontSize(9.5);
  for (const paragraph of opts.paragraphs) {
    const lines = doc.splitTextToSize(paragraph, W - 32) as string[];
    ensure(lines.length * 4.6 + 4);
    doc.text(lines, 16, y);
    y += lines.length * 4.6 + 2.5;
  }
  y += 2;

  for (const section of opts.sections) {
    if (section.body.length === 0) continue;
    sectionTitle(section.title);
    const columnStyles: Record<number, { cellWidth: number }> = {};
    section.widths?.forEach((w, i) => { columnStyles[i] = { cellWidth: w }; });
    autoTable(doc, {
      startY: y,
      head: [section.head],
      body: section.body,
      styles: { fontSize: 8.5, cellPadding: 1.8, lineColor: [180, 200, 230], lineWidth: 0.1, overflow: "linebreak" },
      headStyles: { fillColor: HEADER_BLUE, textColor: 255, fontStyle: "bold", fontSize: 8.5 },
      alternateRowStyles: { fillColor: ROW_ALT },
      columnStyles,
      margin: { left: 14, right: 14 },
    });
    // @ts-expect-error lastAutoTable
    y = (doc.lastAutoTable?.finalY ?? y) + 5;
  }

  if (opts.footnote) {
    ensure(10);
    doc.setFont("helvetica", "italic"); doc.setFontSize(8.5); doc.setTextColor(100, 100, 100);
    doc.text(opts.footnote, 16, y);
    doc.setTextColor(0, 0, 0); doc.setFont("helvetica", "normal");
  }

  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setFontSize(8); doc.setTextColor(80, 80, 80);
    doc.text(`Page ${i} / ${total}`, W - 14, H - 6, { align: "right" });
  }

  return doc;
}

const fileName = (prefix: string, patient: Row | null) =>
  `${prefix}_${String(patient?.nom ?? "").replace(/\s+/g, "_")}_${String(patient?.prenom ?? "").replace(/\s+/g, "_")}.pdf`.replace(/_+\./, ".");

export async function generateConsultationSummaryPdf(consultationId: string) {
  const data = await fetchConsultationSummary(consultationId);
  const c = data.consultation;
  const doc = renderSummaryPdf({
    title: "Résumé de consultation",
    subtitle: `Consultation du ${formatDate(c.date_consultation as string)}`,
    patient: data.patient,
    paragraphs: buildConsultationSummary(data),
    sections: [
      {
        title: "Prescriptions",
        head: ["Date", "Type", "Contenu"],
        body: data.prescriptions.map((p) => [
          formatDate(p.date_prescription as string),
          p.type === "vpa" ? "VPA" : String(p.type ?? "—"),
          p.type === "vpa"
            ? `N° ${dash(p.numero_vpa)} · ${dash(p.decision_vpa)}`
            : dash(((p.examens as string[]) ?? []).join(", ")),
        ]),
        widths: [24, 24, 134],
      },
      {
        title: "Traitements",
        head: ["Traitement", "Dosage", "Voie / forme", "Rythme"],
        body: data.treatments.map((t) => [treatmentName(t), treatmentDosage(t), treatmentRoute(t), treatmentRhythm(t)]),
        widths: [50, 40, 40, 52],
      },
    ],
  });
  return { doc, patient: data.patient };
}

export async function generateHospitalisationSummaryPdf(hospitalisationId: string) {
  const data = await fetchHospitalisationSummary(hospitalisationId);
  const h = data.hospitalisation;
  const last = data.surveillances[0];
  const vitals = interpretVitals(last, data.patient as never);
  const doc = renderSummaryPdf({
    title: h.type_sejour === "observation" ? "Résumé de mise en observation" : "Résumé d'hospitalisation",
    subtitle: `Entrée le ${formatDate(h.date_entree as string)}`,
    patient: data.patient,
    paragraphs: buildHospitalisationSummary(data),
    sections: [
      {
        title: "Constantes relevées",
        head: ["Date/heure", "TA", "T°", "Pouls", "FR", "Diurèse", "Poids", "Observations"],
        body: data.surveillances.map((s) => [
          s.observation_date ? new Date(s.observation_date).toLocaleString("fr-FR") : "—",
          `${s.systolic_bp ?? "—"}/${s.diastolic_bp ?? "—"}`,
          dash(s.temperature),
          dash(s.pulse),
          dash(s.respiratory_rate),
          dash(s.urine_output),
          dash(s.poids),
          dash(s.observations),
        ]),
        widths: [30, 18, 12, 14, 12, 16, 14, 66],
      },
      ...(vitals
        ? [{
            title: `Interprétation des dernières constantes${vitals.date ? ` — ${formatDate(vitals.date)}` : ""}`,
            head: ["Constante", "Valeur", "État", "Repère"],
            body: vitals.rows.map((r) => [r.label, r.value, STATUS_LABEL[r.status], dash(r.hint)]),
            widths: [42, 30, 24, 86],
          }]
        : []),
      {
        title: "Traitements du séjour",
        head: ["Traitement", "Dosage", "Voie / forme", "Rythme"],
        body: data.treatments.map((t) => [treatmentName(t), treatmentDosage(t), treatmentRoute(t), treatmentRhythm(t)]),
        widths: [50, 40, 40, 52],
      },
      {
        title: "Interventions",
        head: ["Date", "Type", "Diag. postop", "Chirurgien"],
        body: data.interventions.map((i) => [
          formatDate(i.date_operatoire as string),
          dash(i.type_intervention),
          dash(i.diagnostic_postop),
          dash(i.chirurgien),
        ]),
        widths: [24, 50, 60, 48],
      },
    ],
    footnote: vitals ? VITALS_DISCLAIMER : null,
  });
  return { doc, patient: data.patient };
}

export function openSummaryPdf(doc: jsPDF) { window.open(doc.output("bloburl"), "_blank"); }

export async function viewConsultationSummary(consultationId: string) {
  const { doc } = await generateConsultationSummaryPdf(consultationId);
  openSummaryPdf(doc);
}
export async function downloadConsultationSummary(consultationId: string) {
  const { doc, patient } = await generateConsultationSummaryPdf(consultationId);
  doc.save(fileName("Resume_consultation", patient));
}
export async function printConsultationSummary(consultationId: string) {
  const { doc } = await generateConsultationSummaryPdf(consultationId);
  doc.autoPrint();
  openSummaryPdf(doc);
}

export async function viewHospitalisationSummary(hospitalisationId: string) {
  const { doc } = await generateHospitalisationSummaryPdf(hospitalisationId);
  openSummaryPdf(doc);
}
export async function downloadHospitalisationSummary(hospitalisationId: string) {
  const { doc, patient } = await generateHospitalisationSummaryPdf(hospitalisationId);
  doc.save(fileName("Resume_hospitalisation", patient));
}
export async function printHospitalisationSummary(hospitalisationId: string) {
  const { doc } = await generateHospitalisationSummaryPdf(hospitalisationId);
  doc.autoPrint();
  openSummaryPdf(doc);
}
