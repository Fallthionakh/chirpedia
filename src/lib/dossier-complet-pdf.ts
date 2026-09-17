import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";
import { DEVENIRS, STRUCTURES_REFERENCE, formatDate, ageDisplay, typeAgeFor } from "@/lib/medical";
import { TREATMENT_PDF_SELECT, treatmentDosage, treatmentName, treatmentRhythm, treatmentRoute, type TreatmentRow } from "@/lib/ordonnance-sortie-pdf";
import { STATUS_LABEL, VITALS_DISCLAIMER, interpretVitals, type SurveillanceRow } from "@/lib/vital-signs";
import { buildMedicalSummary } from "@/lib/medical-summary";

const BG: [number, number, number] = [224, 242, 254]; // sky-100
const HEADER_BLUE: [number, number, number] = [30, 64, 175];
const ROW_ALT: [number, number, number] = [239, 246, 255]; // blue-50

type Row = Record<string, unknown>;

function paintBackground(doc: jsPDF) {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  doc.setFillColor(BG[0], BG[1], BG[2]);
  doc.rect(0, 0, W, H, "F");
}

function ensureSpace(doc: jsPDF, y: number, needed = 20): number {
  const H = doc.internal.pageSize.getHeight();
  if (y + needed > H - 15) {
    doc.addPage();
    paintBackground(doc);
    return 20;
  }
  return y;
}

const dash = (v: unknown): string => {
  if (v === null || v === undefined) return "—";
  const s = String(v).trim();
  return s === "" ? "—" : s;
};

const hasValue = (value: unknown) => value !== null && value !== undefined && String(value).trim() !== "";

export async function generateDossierCompletPdf(patientId: string) {
  const { data: patient, error: patientError } = await supabase.from("patients").select("*").eq("id", patientId).single();
  if (patientError) throw new Error(`Impossible de récupérer l'identité du patient : ${patientError.message}`);
  if (!patient) throw new Error("Patient introuvable");

  const [c, h, i, e, t] = await Promise.all([
    supabase.from("consultations").select("*").eq("patient_id", patientId).is("deleted_at", null).order("date_consultation"),
    supabase.from("hospitalisations").select("*").eq("patient_id", patientId).is("deleted_at", null).order("date_entree"),
    supabase.from("interventions").select("*").eq("patient_id", patientId).is("deleted_at", null).order("date_operatoire"),
    supabase.from("examens" as never).select("*").eq("patient_id", patientId).is("deleted_at", null).order("date_examen"),
    supabase.from("traitements").select(TREATMENT_PDF_SELECT).eq("patient_id", patientId).is("deleted_at", null).order("debut_at"),
  ]);
  if (c.error) throw new Error(`Impossible de récupérer les consultations : ${c.error.message}`);
  if (h.error) throw new Error(`Impossible de récupérer les hospitalisations : ${h.error.message}`);
  if (i.error) throw new Error(`Impossible de récupérer les interventions : ${i.error.message}`);
  if (e.error) throw new Error(`Impossible de récupérer les examens complémentaires : ${e.error.message}`);
  if (t.error) throw new Error(`Impossible de récupérer les traitements : ${t.error.message}`);
  const consultations = (c.data ?? []) as Row[];
  const hospis = (h.data ?? []) as Row[];
  const intervs = (i.data ?? []) as Row[];
  const examens = (e.data ?? []) as Row[];
  const traitements = (t.data ?? []) as unknown as TreatmentRow[];

  const doc = new jsPDF();
  const W = doc.internal.pageSize.getWidth();
  paintBackground(doc);

  doc.setFont("helvetica", "bold"); doc.setFontSize(11);
  doc.setTextColor(HEADER_BLUE[0], HEADER_BLUE[1], HEADER_BLUE[2]);
  doc.text("CHIRPED — Service de Chirurgie Pédiatrique", 14, 14);
  doc.setFontSize(15);
  doc.text("DOSSIER MÉDICAL COMPLET", W / 2, 24, { align: "center" });
  doc.setDrawColor(HEADER_BLUE[0], HEADER_BLUE[1], HEADER_BLUE[2]);
  doc.setLineWidth(0.4); doc.line(14, 28, W - 14, 28);
  doc.setTextColor(0, 0, 0);

  doc.setFontSize(13); doc.setFont("helvetica", "bold");
  doc.text(`${patient.prenom ?? ""} ${patient.nom ?? ""}`.trim() || "—", 14, 36);
  doc.setFontSize(9); doc.setFont("helvetica", "normal");
  const sub = `N° ${dash(patient.numero_dossier)}${patient.ancien_numero_dossier ? ` (anc. ${patient.ancien_numero_dossier})` : ""} · ${patient.sexe === "M" ? "Garçon" : patient.sexe === "F" ? "Fille" : "—"} · ${ageDisplay(patient)}${typeAgeFor(patient) ? ` · ${typeAgeFor(patient)}` : ""}${patient.date_naissance ? ` · Né(e) le ${formatDate(patient.date_naissance)}` : ""}`;
  doc.text(sub, 14, 42);
  const eventDates = [
    ...consultations.map((row) => row.date_consultation),
    ...hospis.map((row) => row.date_entree),
    ...intervs.map((row) => row.date_operatoire),
    ...examens.map((row) => row.date_examen),
    ...traitements.map((row) => row.debut_at || row.created_at),
  ].filter(hasValue).map(String).sort();
  const periode = eventDates.length ? `${formatDate(eventDates[0])} → ${formatDate(eventDates[eventDates.length - 1])}` : "—";
  doc.text(`Période suivie : ${periode}     Édité le : ${formatDate(new Date())}`, 14, 47);

  let y = 53;

  const sectionTitle = (title: string) => {
    y = ensureSpace(doc, y, 14);
    doc.setFillColor(HEADER_BLUE[0], HEADER_BLUE[1], HEADER_BLUE[2]);
    doc.rect(14, y, W - 28, 6, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold"); doc.setFontSize(10);
    doc.text(title, 16, y + 4.2);
    doc.setTextColor(0, 0, 0);
    y += 9;
  };

  const kvTable = (rows: Array<[string, unknown]>) => {
    const body = rows.filter(([, v]) => hasValue(v)).map(([k, v]) => [k, dash(v)]);
    if (body.length === 0) return;
    autoTable(doc, {
      startY: y,
      body,
      styles: { fontSize: 9, cellPadding: 2, fillColor: [255, 255, 255], textColor: [20, 20, 20], lineColor: [180, 200, 230], lineWidth: 0.1 },
      columnStyles: { 0: { cellWidth: 60, fontStyle: "bold", fillColor: [219, 234, 254] } },
      margin: { left: 14, right: 14 },
      willDrawPage: (data) => {
        if (data.pageNumber > 1) paintBackground(doc);
      },
    });
    // @ts-expect-error lastAutoTable
    y = (doc.lastAutoTable?.finalY ?? y) + 4;
  };

  const compactTable = (head: string[], body: string[][], colWidths?: number[]) => {
    if (body.length === 0) {
      doc.setFont("helvetica", "italic"); doc.setFontSize(9);
      doc.setTextColor(100, 100, 100);
      y = ensureSpace(doc, y, 8);
      doc.text("Aucun enregistrement.", 16, y);
      doc.setTextColor(0, 0, 0);
      y += 6;
      return;
    }
    const columnStyles: Record<number, { cellWidth: number }> = {};
    colWidths?.forEach((w, idx) => { columnStyles[idx] = { cellWidth: w }; });
    autoTable(doc, {
      startY: y,
      head: [head],
      body,
      styles: { fontSize: 8.5, cellPadding: 1.8, lineColor: [180, 200, 230], lineWidth: 0.1, overflow: "linebreak" },
      headStyles: { fillColor: HEADER_BLUE, textColor: 255, fontStyle: "bold", fontSize: 8.5 },
      bodyStyles: { fillColor: [255, 255, 255], textColor: [20, 20, 20] },
      alternateRowStyles: { fillColor: ROW_ALT },
      columnStyles,
      margin: { left: 14, right: 14 },
      willDrawPage: (data) => {
        if (data.pageNumber > 1) paintBackground(doc);
      },
    });
    // @ts-expect-error lastAutoTable
    y = (doc.lastAutoTable?.finalY ?? y) + 4;
  };

  const structure = STRUCTURES_REFERENCE.find((s) => s.value === patient.structure_reference)?.label;
  const devenirLabel = DEVENIRS.find((d) => d.value === patient.devenir)?.label;

  const identityRows: Array<[string, unknown]> = [
    ["Adresse", patient.adresse],
    ["Téléphone parent", patient.telephone_parent],
    ["Personne à contacter", patient.personne_a_contacter],
    ["Téléphone urgence", patient.telephone_urgence],
    ["Couverture médicale", patient.couverture_medicale],
    ["Structure de référence", structure],
  ];
  if (identityRows.some(([, value]) => hasValue(value))) {
    sectionTitle("Identité & contact");
    kvTable(identityRows);
  }

  const historyRows: Array<[string, unknown]> = [
    ["Médicaux", patient.atcd_medicaux],
    ["Chirurgicaux", patient.atcd_chirurgicaux],
    ["Allergiques", patient.atcd_allergiques],
    ["Médicamenteux", patient.atcd_medicamenteux],
    ["Familiaux — malformations", patient.atcd_familiaux_malformations],
    ["Familiaux — héréditaires", patient.atcd_familiaux_hereditaires],
    ["Familiaux — autres", patient.atcd_familiaux_autres],
  ];
  if (historyRows.some(([, value]) => hasValue(value))) {
    sectionTitle("Antécédents");
    kvTable(historyRows);
  }

  if (consultations.length > 0) {
    sectionTitle(`Consultations (${consultations.length})`);
    compactTable(
    ["Date", "Motif", "Diagnostic principal", "Conduite à tenir"],
    consultations.map((cs) => [
      formatDate(cs.date_consultation as string),
      dash(cs.motif),
      dash(cs.diagnostic_principal),
      dash(cs.conduite_a_tenir),
    ]),
    [22, 40, 60, 60],
    );
  }

  if (hospis.length > 0) {
    sectionTitle(`Hospitalisations (${hospis.length})`);
    compactTable(
    ["Entrée", "Sortie", "Service", "Motif", "Diag. entrée", "Diag. sortie", "Devenir"],
    hospis.map((hs) => [
      formatDate(hs.date_entree as string),
      hs.discharge_date ? formatDate(hs.discharge_date as string) : hs.date_sortie ? formatDate(hs.date_sortie as string) : "En cours",
      dash(hs.service),
      dash(hs.motif),
      dash(hs.diagnostic_entree),
      dash(hs.diagnostic_sortie),
      dash(DEVENIRS.find((d) => d.value === hs.devenir)?.label),
    ]),
    [20, 20, 22, 30, 32, 32, 26],
    );
  }

  if (intervs.length > 0) {
    sectionTitle(`Interventions (${intervs.length})`);
    compactTable(
    ["Date", "Type", "Diag. préop", "Diag. postop", "Chirurgien"],
    intervs.map((it) => [
      formatDate(it.date_operatoire as string),
      dash(it.type_intervention),
      dash(it.diagnostic_preop),
      dash(it.diagnostic_postop),
      dash(it.chirurgien),
    ]),
    [22, 40, 50, 50, 20],
    );
  }

  if (examens.length > 0) {
    sectionTitle(`Examens complémentaires (${examens.length})`);
    compactTable(
    ["Date", "Type", "Titre", "Description"],
    examens.map((ex) => [
      formatDate(ex.date_examen as string),
      dash(ex.type),
      dash(ex.titre),
      dash(ex.description),
    ]),
    [22, 25, 45, 90],
    );
  }

  if (traitements.length > 0) {
    sectionTitle(`Traitements (${traitements.length})`);
    compactTable(
      ["Début", "Traitement", "Dosage", "Voie / forme", "Rythme", "Prescripteur"],
      traitements.map((treatment) => [
        formatDate(treatment.debut_at || treatment.created_at),
        treatmentName(treatment),
        treatmentDosage(treatment),
        treatmentRoute(treatment),
        treatmentRhythm(treatment),
        dash(treatment.prescripteur_nom),
      ]),
      [20, 34, 36, 30, 38, 24],
    );
  }

  // === Interprétation des constantes ===
  const hospIds = hospis.map((row) => row.id as string).filter(Boolean);
  let vitals: ReturnType<typeof interpretVitals> = null;
  if (hospIds.length) {
    const { data: sv } = await supabase
      .from("hospital_surveillance")
      .select("observation_date,temperature,systolic_bp,diastolic_bp,pulse,respiratory_rate,urine_output,poids,observations")
      .in("hospitalisation_id", hospIds)
      .is("deleted_at", null)
      .order("observation_date", { ascending: false })
      .limit(1);
    vitals = interpretVitals((sv ?? [])[0] as SurveillanceRow | undefined, patient as never);
  }
  if (vitals) {
    sectionTitle(`Interprétation des constantes${vitals.date ? ` — mesure du ${formatDate(vitals.date)}` : ""}`);
    compactTable(
      ["Constante", "Valeur", "État", "Repère"],
      vitals.rows.map((row) => [row.label, row.value, STATUS_LABEL[row.status], dash(row.hint)]),
      [45, 32, 25, 80],
    );
    y = ensureSpace(doc, y, 16);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(20, 20, 20);
    const lines = doc.splitTextToSize(vitals.summary, W - 32) as string[];
    doc.text(lines, 16, y); y += lines.length * 4.4 + 2;
    doc.setFont("helvetica", "italic"); doc.setTextColor(100, 100, 100);
    doc.text(VITALS_DISCLAIMER, 16, y); y += 8;
    doc.setFont("helvetica", "normal"); doc.setTextColor(0, 0, 0);
  }

  // === Résumé médical ===
  const medicalSummary = buildMedicalSummary({ patient: patient as Row, consultations, hospis, intervs, traitements });
  const doctorNote = hasValue(patient.resume_medical) ? String(patient.resume_medical) : null;
  if (medicalSummary.length > 0 || doctorNote) {
    sectionTitle("Résumé médical");
    doc.setFont("helvetica", "normal"); doc.setFontSize(9);
    for (const paragraph of medicalSummary) {
      const lines = doc.splitTextToSize(paragraph, W - 32) as string[];
      y = ensureSpace(doc, y, lines.length * 4.4 + 4);
      doc.text(lines, 16, y);
      y += lines.length * 4.4 + 2;
    }
    if (doctorNote) {
      y = ensureSpace(doc, y, 12);
      doc.setFont("helvetica", "bold");
      doc.text("Commentaire du médecin", 16, y); y += 5;
      doc.setFont("helvetica", "normal");
      const lines = doc.splitTextToSize(doctorNote, W - 32) as string[];
      y = ensureSpace(doc, y, lines.length * 4.4 + 4);
      doc.text(lines, 16, y);
      y += lines.length * 4.4 + 2;
    }
    y += 4;
  }

  // === Synthèse globale ===
  sectionTitle("Synthèse globale du parcours");

  if (consultations.length === 0 && hospis.length === 0 && intervs.length === 0 && examens.length === 0 && traitements.length === 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(100, 100, 100);
    doc.text("Aucun élément de parcours enregistré pour ce patient.", 16, y);
    doc.setTextColor(0, 0, 0);
    y += 8;
  }

  const uniq = (arr: Array<unknown>) =>
    Array.from(new Set(arr.map((v) => (v == null ? "" : String(v).trim())).filter((s) => s.length > 0))).sort();

  const diagnostics = uniq([
    ...consultations.map((cs) => cs.diagnostic_principal),
    ...hospis.map((hs) => hs.diagnostic_sortie),
    ...hospis.map((hs) => hs.diagnostic_entree),
    ...intervs.map((it) => it.diagnostic_postop),
  ]);
  const motifs = uniq([
    ...consultations.map((cs) => cs.motif),
    ...hospis.map((hs) => hs.motif),
  ]);
  const typesInterv = uniq(intervs.map((it) => it.type_intervention));

  kvTable([
    ["Total consultations", consultations.length || null],
    ["Total hospitalisations", hospis.length || null],
    ["Total interventions", intervs.length || null],
    ["Total examens complémentaires", examens.length || null],
    ["Total traitements", traitements.length || null],
    ["Période suivie", eventDates.length ? periode : null],
    ["Diagnostics rencontrés", diagnostics.length ? diagnostics.map((d) => `• ${d}`).join("\n") : null],
    ["Motifs", motifs.length ? motifs.map((m) => `• ${m}`).join("\n") : null],
    ["Interventions réalisées", typesInterv.length ? typesInterv.map((t) => `• ${t}`).join("\n") : null],
    ["Devenir global", devenirLabel],
    ["Date du devenir", patient.devenir_date ? formatDate(patient.devenir_date) : null],
    ["Commentaire devenir", patient.devenir_commentaire],
  ]);

  // Footer pages
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setFontSize(8); doc.setTextColor(80, 80, 80);
    doc.text(`Page ${p} / ${total}`, W - 14, doc.internal.pageSize.getHeight() - 6, { align: "right" });
  }

  return { doc, patient };
}

export async function downloadDossierCompletPdf(patientId: string) {
  const { doc, patient } = await generateDossierCompletPdf(patientId);
  const name = `Dossier_${(patient.nom ?? "").toString().replace(/\s+/g, "_")}_${(patient.prenom ?? "").toString().replace(/\s+/g, "_")}.pdf`;
  doc.save(name);
}
