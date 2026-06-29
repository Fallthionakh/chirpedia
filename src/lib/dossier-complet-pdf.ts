import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";
import { DEVENIRS, STRUCTURES_REFERENCE, formatDate, ageDisplay, typeAgeFor } from "@/lib/medical";

// Light blue background (alice blue / sky-50)
const BG: [number, number, number] = [224, 242, 254]; // tailwind sky-100
const HEADER_BLUE: [number, number, number] = [30, 64, 175];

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

function val(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  return String(v);
}

export async function generateDossierCompletPdf(patientId: string) {
  const { data: patient } = await supabase.from("patients").select("*").eq("id", patientId).single();
  if (!patient) throw new Error("Patient introuvable");

  const [c, h, i, e] = await Promise.all([
    supabase.from("consultations").select("*").eq("patient_id", patientId).order("date_consultation"),
    supabase.from("hospitalisations").select("*").eq("patient_id", patientId).order("date_entree"),
    supabase.from("interventions").select("*").eq("patient_id", patientId).order("date_operatoire"),
    supabase.from("examens" as never).select("*").eq("patient_id", patientId).order("date_examen"),
  ]);
  const consultations = (c.data ?? []) as Row[];
  const hospis = (h.data ?? []) as Row[];
  const intervs = (i.data ?? []) as Row[];
  const examens = (e.data ?? []) as Row[];

  const doc = new jsPDF();
  const W = doc.internal.pageSize.getWidth();
  paintBackground(doc);

  // Header
  doc.setFont("helvetica", "bold"); doc.setFontSize(11);
  doc.setTextColor(HEADER_BLUE[0], HEADER_BLUE[1], HEADER_BLUE[2]);
  doc.text("CHIRPED — Service de Chirurgie Pédiatrique", 14, 14);
  doc.setFontSize(15);
  doc.text("DOSSIER MÉDICAL COMPLET", W / 2, 24, { align: "center" });
  doc.setDrawColor(HEADER_BLUE[0], HEADER_BLUE[1], HEADER_BLUE[2]);
  doc.setLineWidth(0.4); doc.line(14, 28, W - 14, 28);
  doc.setTextColor(0, 0, 0);

  // Patient identity
  doc.setFontSize(13); doc.setFont("helvetica", "bold");
  doc.text(`${patient.prenom ?? ""} ${patient.nom ?? ""}`.trim() || "—", 14, 36);
  doc.setFontSize(9); doc.setFont("helvetica", "normal");
  const sub = `N° ${val(patient.numero_dossier)}${patient.ancien_numero_dossier ? ` (anc. ${patient.ancien_numero_dossier})` : ""} · ${patient.sexe === "M" ? "Garçon" : patient.sexe === "F" ? "Fille" : "—"} · ${ageDisplay(patient)}${typeAgeFor(patient) ? ` · ${typeAgeFor(patient)}` : ""}${patient.date_naissance ? ` · Né(e) le ${formatDate(patient.date_naissance)}` : ""}`;
  doc.text(sub, 14, 42);
  const firstC = consultations[0]?.date_consultation as string | undefined;
  const lastC = consultations[consultations.length - 1]?.date_consultation as string | undefined;
  const periode = firstC && lastC ? `${formatDate(firstC)} → ${formatDate(lastC)}` : "Tout l'historique";
  doc.text(`Période : ${periode}     Édité le : ${formatDate(new Date())}`, 14, 47);

  let y = 53;

  const sectionTitle = (title: string) => {
    y = ensureSpace(doc, y, 12);
    doc.setFillColor(HEADER_BLUE[0], HEADER_BLUE[1], HEADER_BLUE[2]);
    doc.rect(14, y, W - 28, 6, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold"); doc.setFontSize(10);
    doc.text(title, 16, y + 4.2);
    doc.setTextColor(0, 0, 0);
    y += 9;
  };

  const kvTable = (rows: Array<[string, unknown]>) => {
    const body = rows
      .filter(([, v]) => v !== null && v !== undefined && v !== "")
      .map(([k, v]) => [k, String(v)]);
    if (body.length === 0) {
      doc.setFont("helvetica", "italic"); doc.setFontSize(9);
      doc.setTextColor(100, 100, 100);
      doc.text("Aucune donnée.", 16, y);
      doc.setTextColor(0, 0, 0);
      y += 6;
      return;
    }
    autoTable(doc, {
      startY: y,
      body,
      styles: { fontSize: 9, cellPadding: 2, fillColor: [255, 255, 255], textColor: [20, 20, 20], lineColor: [180, 200, 230], lineWidth: 0.1 },
      columnStyles: { 0: { cellWidth: 55, fontStyle: "bold", fillColor: [219, 234, 254] } },
      margin: { left: 14, right: 14 },
      didDrawPage: () => paintBackground(doc),
    });
    // @ts-expect-error lastAutoTable injected
    y = (doc.lastAutoTable?.finalY ?? y) + 4;
  };

  const structure = STRUCTURES_REFERENCE.find((s) => s.value === patient.structure_reference)?.label;
  const devenirLabel = DEVENIRS.find((d) => d.value === patient.devenir)?.label;

  sectionTitle("Identité & contact");
  kvTable([
    ["Adresse", patient.adresse],
    ["Téléphone parent", patient.telephone_parent],
    ["Personne à contacter", patient.personne_a_contacter],
    ["Téléphone urgence", patient.telephone_urgence],
    ["Couverture médicale", patient.couverture_medicale],
    ["Structure de référence", structure],
  ]);

  sectionTitle("Antécédents");
  kvTable([
    ["Médicaux", patient.atcd_medicaux],
    ["Chirurgicaux", patient.atcd_chirurgicaux],
    ["Allergiques", patient.atcd_allergiques],
    ["Médicamenteux", patient.atcd_medicamenteux],
    ["Familiaux — malformations", patient.atcd_familiaux_malformations],
    ["Familiaux — héréditaires", patient.atcd_familiaux_hereditaires],
    ["Familiaux — autres", patient.atcd_familiaux_autres],
  ]);

  sectionTitle(`Consultations (${consultations.length})`);
  if (consultations.length === 0) kvTable([]);
  else consultations.forEach((cs) => {
    y = ensureSpace(doc, y, 12);
    doc.setFont("helvetica", "bold"); doc.setFontSize(9);
    doc.text(formatDate(cs.date_consultation as string), 14, y); y += 4;
    kvTable([
      ["Motif", cs.motif],
      ["Plaintes", cs.plaintes],
      ["Examen clinique", cs.examen_clinique],
      ["Diagnostic principal", cs.diagnostic_principal],
      ["Conduite à tenir", cs.conduite_a_tenir],
    ]);
  });

  sectionTitle(`Hospitalisations (${hospis.length})`);
  if (hospis.length === 0) kvTable([]);
  else hospis.forEach((hs) => {
    y = ensureSpace(doc, y, 12);
    const dev = DEVENIRS.find((d) => d.value === hs.devenir)?.label;
    const sortie = hs.discharge_date ? formatDate(hs.discharge_date as string) : hs.date_sortie ? formatDate(hs.date_sortie as string) : "En cours";
    doc.setFont("helvetica", "bold"); doc.setFontSize(9);
    doc.text(`${formatDate(hs.date_entree as string)} → ${sortie}`, 14, y); y += 4;
    kvTable([
      ["Service / lit", `${val(hs.service)}${hs.lit ? " · lit " + hs.lit : ""}`],
      ["Motif", hs.motif],
      ["Diagnostic d'entrée", hs.diagnostic_entree],
      ["Diagnostic de sortie", hs.diagnostic_sortie],
      ["Devenir", dev],
      ["Commentaire devenir", hs.devenir_commentaire],
      ["Observations", hs.observations],
      ["Motif d'exéat", hs.discharge_reason],
      ["Résumé de sortie", hs.discharge_summary],
      ["Traitement de sortie", hs.discharge_treatment],
    ]);
  });

  sectionTitle(`Interventions (${intervs.length})`);
  if (intervs.length === 0) kvTable([]);
  else intervs.forEach((it) => {
    y = ensureSpace(doc, y, 12);
    doc.setFont("helvetica", "bold"); doc.setFontSize(9);
    doc.text(`${formatDate(it.date_operatoire as string)} — ${val(it.type_intervention)}`, 14, y); y += 4;
    kvTable([
      ["Diag. préop", it.diagnostic_preop],
      ["Diag. postop", it.diagnostic_postop],
      ["Chirurgien", it.chirurgien],
      ["Aide", it.aide_operatoire],
      ["Anesthésiste", it.anesthesiste],
      ["Type anesthésie", it.type_anesthesie],
      ["Compte rendu", it.compte_rendu],
      ["Évolution", it.evolution],
      ["Complications", it.complications],
      ["Observation postop", it.observation_postop],
    ]);
  });

  sectionTitle(`Examens complémentaires (${examens.length})`);
  if (examens.length === 0) kvTable([]);
  else examens.forEach((ex) => {
    y = ensureSpace(doc, y, 12);
    doc.setFont("helvetica", "bold"); doc.setFontSize(9);
    doc.text(`${formatDate(ex.date_examen as string)} — ${val(ex.titre)} (${val(ex.type)})`, 14, y); y += 4;
    kvTable([["Description", ex.description]]);
  });

  sectionTitle("Devenir global du patient");
  kvTable([
    ["Statut", devenirLabel],
    ["Date", patient.devenir_date ? formatDate(patient.devenir_date) : null],
    ["Commentaire", patient.devenir_commentaire],
  ]);

  // Footer page numbers
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setFontSize(8); doc.setTextColor(80, 80, 80);
    doc.text(`Page ${p} / ${total}`, W - 14, doc.internal.pageSize.getHeight() - 6, { align: "right" });
  }

  return { doc, patient };
}

export async function downloadDossierCompletPdf(patientId: string, from: string, to: string) {
  const { doc, patient } = await generateDossierCompletPdf(patientId, from, to);
  const name = `Dossier_${(patient.nom ?? "").toString().replace(/\s+/g, "_")}_${(patient.prenom ?? "").toString().replace(/\s+/g, "_")}.pdf`;
  doc.save(name);
}
