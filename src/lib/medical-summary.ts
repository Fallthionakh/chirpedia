import { DEVENIRS, ageDisplay, formatDate, sexeLabel, typeAgeFor } from "@/lib/medical";
import { treatmentName, type TreatmentRow } from "@/lib/ordonnance-sortie-pdf";

type Row = Record<string, unknown>;

export type SummaryInput = {
  patient: Row;
  consultations: Row[];
  hospis: Row[];
  intervs: Row[];
  traitements: TreatmentRow[];
};

const text = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};

const uniq = (values: unknown[]) =>
  Array.from(new Set(values.map(text).filter((v): v is string => Boolean(v))));

const join = (values: string[]) => values.join(", ").replace(/, ([^,]*)$/, " et $1");

export function buildMedicalSummary({ patient, consultations, hospis, intervs, traitements }: SummaryInput): string[] {
  const paragraphs: string[] = [];

  const identity = `${text(patient.prenom) ?? ""} ${text(patient.nom) ?? ""}`.trim() || "Patient";
  const kind = typeAgeFor(patient as never);
  paragraphs.push(
    `${identity}, ${sexeLabel(patient.sexe as string).toLowerCase()} de ${ageDisplay(patient as never)}${kind ? ` (${kind.toLowerCase()})` : ""}.`,
  );

  const atcd = [
    ["médicaux", patient.atcd_medicaux],
    ["chirurgicaux", patient.atcd_chirurgicaux],
    ["allergiques", patient.atcd_allergiques],
    ["médicamenteux", patient.atcd_medicamenteux],
    ["familiaux", patient.atcd_familiaux_malformations ?? patient.atcd_familiaux_hereditaires ?? patient.atcd_familiaux_autres],
  ]
    .map(([label, value]) => (text(value) ? `${label} : ${text(value)}` : null))
    .filter((v): v is string => Boolean(v));
  if (atcd.length) paragraphs.push(`Antécédents — ${atcd.join(" ; ")}.`);

  const diagnostics = uniq([
    ...consultations.map((c) => c.diagnostic_principal),
    ...hospis.map((h) => h.diagnostic_sortie),
    ...hospis.map((h) => h.diagnostic_entree),
    ...intervs.map((i) => i.diagnostic_postop),
  ]);
  if (diagnostics.length) paragraphs.push(`Diagnostics retenus : ${join(diagnostics)}.`);

  if (consultations.length) {
    const dates = consultations.map((c) => text(c.date_consultation)).filter((v): v is string => Boolean(v)).sort();
    paragraphs.push(
      `${consultations.length} consultation(s) enregistrée(s)${dates.length ? `, de ${formatDate(dates[0])} à ${formatDate(dates[dates.length - 1])}` : ""}.`,
    );
  }

  if (hospis.length) {
    const encours = hospis.filter((h) => !h.date_sortie && !h.discharge_date).length;
    paragraphs.push(
      `${hospis.length} hospitalisation(s)${encours ? `, dont ${encours} en cours` : ""}.`,
    );
  }

  const types = uniq(intervs.map((i) => i.type_intervention));
  if (intervs.length) {
    paragraphs.push(`${intervs.length} intervention(s)${types.length ? ` : ${join(types)}` : ""}.`);
  }

  const actifs = traitements.filter((t) => !t.suspended_at);
  if (actifs.length) {
    paragraphs.push(`Traitements en cours : ${join(uniq(actifs.map((t) => treatmentName(t))))}.`);
  }

  const devenir = DEVENIRS.find((d) => d.value === patient.devenir)?.label;
  if (devenir) {
    paragraphs.push(
      `Devenir : ${devenir.toLowerCase()}${patient.devenir_date ? ` le ${formatDate(patient.devenir_date as string)}` : ""}${text(patient.devenir_commentaire) ? ` — ${text(patient.devenir_commentaire)}` : ""}.`,
    );
  }

  return paragraphs;
}
