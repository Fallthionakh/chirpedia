import { presentationLabel, savedGuidedRhythmLabel } from "@/lib/guided-rhythm";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";
import type { InfusionAdditive, OralRelay } from "@/lib/treatment-schedule";

export const DISCHARGE_TAG = "Traitement de sortie";

export type TreatmentRow = {
  ordonnance_id?: string | null;
  prescription_lines?: unknown;
  id: string;
  type: string;
  medicament: string | null;
  posologie: string | null;
  instructions: string | null;
  debut_at: string;
  duree_jours: number | null;
  nombre_prises: number | null;
  presentation?: string | null;
  quantite_achat?: number | null;
  rythme_prescription?: unknown;
  frequence_valeur: number | null;
  frequence_unite: string | null;
  dosage_valeur: number | null;
  dosage_unite: string | null;
  poids_prescription: number | null;
  dose_par_kg: number | null;
  perfusion_volume_ml: number | null;
  perfusion_duree_minutes: number | null;
  perfusion_debit_gouttes_min: number | null;
  perfusion_ajouts: InfusionAdditive[] | null;
  relais_oral: OralRelay | null;
  relais_statut: string | null;
  suspended_at: string | null;
  suspension_reason: string | null;
  created_at: string;
  prescripteur_nom: string | null;
  forme: { libelle: string } | null;
  voie: { libelle: string } | null;
  acte: { libelle: string } | null;
};

export const TREATMENT_PDF_SELECT =
  "id,ordonnance_id,prescription_lines,type,medicament,posologie,instructions,debut_at,duree_jours,nombre_prises,presentation,quantite_achat,frequence_valeur,frequence_unite,dosage_valeur,dosage_unite,poids_prescription,dose_par_kg,perfusion_volume_ml,perfusion_duree_minutes,perfusion_debit_gouttes_min,perfusion_ajouts,relais_oral,relais_statut,suspended_at,suspension_reason,created_at,prescripteur_nom,rythme_prescription,forme:formes_pharmaceutiques(libelle),voie:voies_administration(libelle),acte:actes_infirmiers(libelle)";

const SELECT = TREATMENT_PDF_SELECT;

export async function fetchTreatments(opts: { patientId: string; hospitalisationId?: string | null; dischargeOnly?: boolean }) {
  let query = supabase.from("traitements").select(SELECT).eq("patient_id", opts.patientId).is("deleted_at", null);
  if (opts.hospitalisationId) query = query.eq("hospitalisation_id", opts.hospitalisationId);
  if (opts.dischargeOnly) query = query.ilike("instructions", `${DISCHARGE_TAG}%`);
  const { data, error } = await query.order("created_at", { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as unknown as TreatmentRow[];
  return opts.dischargeOnly ? rows : rows.filter((r) => !(r.instructions ?? "").startsWith(DISCHARGE_TAG));
}

export function treatmentName(t: TreatmentRow) {
  if (t.type === "acte") return t.acte?.libelle || "Acte infirmier";
  return t.medicament || "—";
}

export function treatmentDosage(t: TreatmentRow) {
  if (t.type === "perfusion") {
    const additives = t.perfusion_ajouts?.length ? ` + ${t.perfusion_ajouts.map((a) => `${a.product} ${a.amount} ${a.unit}`).join(", ")}` : "";
    return `${t.perfusion_volume_ml ?? "—"} ml sur ${t.perfusion_duree_minutes ?? "—"} min · ${t.perfusion_debit_gouttes_min ?? "—"} gouttes/min${additives}`;
  }
  if (t.dosage_valeur) {
    const perKg = t.dose_par_kg ? ` (${t.dose_par_kg} mg/kg${t.poids_prescription ? ` · ${t.poids_prescription} kg` : ""})` : "";
    return `${t.dosage_valeur} ${t.dosage_unite ?? ""}${perKg}`.trim();
  }
  return t.posologie || "—";
}

export function treatmentRhythm(t: TreatmentRow) {
  const guided = savedGuidedRhythmLabel(t.rythme_prescription);
  if (guided) return guided;
  const unit = t.frequence_unite ?? "jour";
  const frequency = t.frequence_valeur ?? 1;
  const doses = t.nombre_prises ?? 1;
  const rhythm = unit === "jour"
    ? `${doses} ${doses > 1 ? "prises" : "prise"} par jour`
    : `toutes les ${frequency} ${unit}${frequency > 1 ? "s" : ""}`;
  const duration = t.duree_jours ? ` · ${t.duree_jours} ${t.duree_jours > 1 ? "jours" : "jour"}` : "";
  return `${rhythm}${duration}`;
}

/** Ligne complète d'ordonnance : « Amoxicilline 500 mg — 1 comprimé, 3 fois par jour, 3 boîtes, pendant 3 jours ». */
export function ordonnanceLine(t: TreatmentRow): string {
  const dosage = treatmentDosage(t);
  const head = [treatmentName(t), dosage !== "—" ? dosage : ""].filter(Boolean).join(" ");
  const parts: string[] = [head];
  const forme = t.forme?.libelle;
  const prises = t.nombre_prises && t.nombre_prises > 0 ? t.nombre_prises : null;
  if (prises || forme) parts.push([prises ?? "", forme ?? ""].filter(Boolean).join(" "));
  const guided = savedGuidedRhythmLabel(t.rythme_prescription);
  if (guided) {
    const [freq, duree] = guided.split(" pendant ");
    parts.push(freq);
    const pack = presentationLabel(t.quantite_achat ?? null, t.presentation ?? null);
    if (pack) parts.push(pack);
    if (duree) parts.push(`pendant ${duree}`);
  } else {
    const pack = presentationLabel(t.quantite_achat ?? null, t.presentation ?? null);
    parts.push(treatmentRhythm(t));
    if (pack) parts.push(pack);
  }
  return parts.filter(Boolean).join(", ");
}

export function treatmentRoute(t: TreatmentRow) {
  return [t.forme?.libelle, t.voie?.libelle].filter(Boolean).join(" · ") || "—";
}

function fmt(value?: string | null) {
  if (!value) return "—";
  try { return new Date(value).toLocaleDateString("fr-FR"); } catch { return value; }
}
function calcAge(dn?: string | null) {
  if (!dn) return "—";
  const d = new Date(dn); const now = new Date();
  let years = now.getFullYear() - d.getFullYear();
  const months = now.getMonth() - d.getMonth();
  if (months < 0 || (months === 0 && now.getDate() < d.getDate())) years--;
  if (years < 2) return `${(now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth())} mois`;
  return `${years} ans`;
}

async function header(doc: jsPDF, patientId: string, title: string) {
  const { data: p } = await supabase
    .from("patients")
    .select("prenom,nom,numero_dossier,ancien_numero_dossier,date_naissance,sexe,telephone_parent")
    .eq("id", patientId)
    .maybeSingle();
  const W = doc.internal.pageSize.getWidth();
  doc.setFontSize(11); doc.setFont("helvetica", "bold");
  doc.text("CHIRPED — Service de Chirurgie Pédiatrique", 14, 14);
  doc.setFontSize(14);
  doc.text(title, W / 2, 24, { align: "center" });
  doc.setLineWidth(0.3); doc.line(14, 28, W - 14, 28);
  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  let y = 36;
  doc.text(`Nom / Prénom : ${p ? `${p.prenom} ${p.nom}` : "—"}`, 14, y); y += 5;
  doc.text(`N° dossier : ${p?.numero_dossier ?? "—"}`, 14, y);
  doc.text(`Sexe : ${p?.sexe ?? "—"}`, 110, y); y += 5;
  doc.text(`Âge : ${calcAge(p?.date_naissance)}`, 14, y);
  doc.text(`Téléphone : ${p?.telephone_parent ?? "—"}`, 110, y); y += 7;
  return y;
}

function footer(doc: jsPDF, dateLabel: string) {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  doc.setFontSize(9);
  doc.text(`Date : ${dateLabel}`, 14, H - 25);
  doc.text("Signature / Cachet :", W - 80, H - 25);
  doc.line(W - 80, H - 12, W - 14, H - 12);
}

export async function generateOrdonnanceSortiePdf(input: {
  patientId: string;
  treatments: TreatmentRow[];
  dischargeDate?: string | null;
  diagnostic?: string | null;
  consignes?: string | null;
  prescripteur?: string | null;
}) {
  const doc = new jsPDF();
  const W = doc.internal.pageSize.getWidth();
  let y = await header(doc, input.patientId, "ORDONNANCE DE SORTIE");
  doc.setFont("helvetica", "bold"); doc.text("Date de sortie :", 14, y);
  doc.setFont("helvetica", "normal"); doc.text(fmt(input.dischargeDate), 50, y); y += 5;
  doc.setFont("helvetica", "bold"); doc.text("Diagnostic de sortie :", 14, y);
  doc.setFont("helvetica", "normal"); doc.text(input.diagnostic || "—", 60, y); y += 7;

  autoTable(doc, {
    startY: y,
    head: [["#", "Traitement", "Dosage", "Voie / Forme", "Rythme et durée", "Prescripteur"]],
    body: input.treatments.length
      ? input.treatments.map((t, i) => [String(i + 1), treatmentName(t), treatmentDosage(t), treatmentRoute(t), treatmentRhythm(t), t.prescripteur_nom || input.prescripteur || "—"])
      : [["—", "Aucun traitement de sortie", "", "", "", ""]],
    styles: { fontSize: 9, cellPadding: 3, overflow: "linebreak" },
    headStyles: { fillColor: [30, 64, 175] },
    columnStyles: { 0: { cellWidth: 10, halign: "center" } },
  });
  // @ts-expect-error jspdf-autotable adds lastAutoTable
  const afterY: number = (doc.lastAutoTable?.finalY ?? y) + 8;
  if (input.consignes?.trim()) {
    doc.setFont("helvetica", "bold"); doc.text("Consignes :", 14, afterY);
    doc.setFont("helvetica", "normal");
    doc.text(doc.splitTextToSize(input.consignes, W - 28), 14, afterY + 5);
  }
  footer(doc, fmt(input.dischargeDate ?? new Date().toISOString()));
  const H = doc.internal.pageSize.getHeight();
  doc.setFontSize(9);
  doc.text(`Prescripteur : ${input.prescripteur || input.treatments[0]?.prescripteur_nom || "—"}`, 14, H - 19);
  return doc;
}

export type ExecutionRow = { id: string; traitement_id: string; scheduled_at: string; done_at: string | null; observation: string | null; statut?: string | null; motif_retard?: string | null; executant_nom?: string | null };

export async function generateFicheTraitementPdf(input: {
  patientId: string;
  treatments: TreatmentRow[];
  executions: ExecutionRow[];
}) {
  const doc = new jsPDF();
  const y = await header(doc, input.patientId, "FICHE DE TRAITEMENT");
  const body = input.treatments.map((t, i) => {
    const execs = input.executions.filter((e) => e.traitement_id === t.id);
    const done = execs.filter((e) => e.done_at).length;
    const late = execs.filter((e) => e.statut === "faite_en_retard" || e.statut === "rattrapee");
    const missed = execs.filter((e) => e.statut === "non_administree");
    const performers = Array.from(new Set(execs.map((e) => e.executant_nom).filter(Boolean))).join(", ");
    const notes = [
      late.length ? `${late.length} régularisée(s) : ${late.map((e) => `${fmt(e.scheduled_at)} — ${e.motif_retard ?? ""}`).join(" ; ")}` : "",
      missed.length ? `${missed.length} non administrée(s) : ${missed.map((e) => `${fmt(e.scheduled_at)} — ${e.motif_retard ?? ""}`).join(" ; ")}` : "",
    ].filter(Boolean).join("\n");
    return [String(i + 1), treatmentName(t), treatmentDosage(t), treatmentRhythm(t), fmt(t.debut_at), t.prescripteur_nom || "—", `${done}/${execs.length}`, performers || "—", notes || "—"];
  });
  autoTable(doc, {
    startY: y,
    head: [["#", "Traitement", "Dosage", "Rythme et durée", "Début", "Prescripteur", "Administré", "Exécutant(s)", "Retards et motifs"]],
    body: body.length ? body : [["—", "Aucun traitement", "", "", "", "", "", "", ""]],
    styles: { fontSize: 7.5, cellPadding: 2, overflow: "linebreak" },
    headStyles: { fillColor: [30, 64, 175] },
    columnStyles: { 0: { cellWidth: 7, halign: "center" } },
  });

  footer(doc, fmt(new Date().toISOString()));
  return doc;
}

export function openPdf(doc: jsPDF) { window.open(doc.output("bloburl"), "_blank"); }
export function printPdf(doc: jsPDF) { doc.autoPrint(); window.open(doc.output("bloburl"), "_blank"); }
export async function sharePdf(doc: jsPDF, filename: string, title = "Ordonnance") {
  const file = new File([doc.output("blob")], filename, { type: "application/pdf" });
  if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
    await navigator.share({ title, files: [file] });
    return true;
  }
  doc.save(filename);
  return false;
}
