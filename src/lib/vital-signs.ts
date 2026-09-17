// Interprétation indicative des constantes pédiatriques.

export type VitalStatus = "normale" | "basse" | "elevee" | "critique";

export type VitalRow = {
  label: string;
  value: string;
  status: VitalStatus;
  hint: string | null;
};

export type SurveillanceRow = {
  observation_date?: string | null;
  temperature?: number | null;
  systolic_bp?: number | null;
  diastolic_bp?: number | null;
  pulse?: number | null;
  respiratory_rate?: number | null;
  urine_output?: number | null;
  poids?: number | null;
  observations?: string | null;
};

export type PatientAgeInfo = { date_naissance?: string | null; tranche_age?: string | null };

export type AgeBand = "nouveau_ne" | "nourrisson" | "petit_enfant" | "enfant" | "adolescent";

export const AGE_BAND_LABEL: Record<AgeBand, string> = {
  nouveau_ne: "Nouveau-né",
  nourrisson: "Nourrisson",
  petit_enfant: "Petit enfant",
  enfant: "Enfant",
  adolescent: "Adolescent",
};

export function ageBandFor(patient: PatientAgeInfo | null | undefined): AgeBand {
  if (patient?.date_naissance) {
    const dob = new Date(patient.date_naissance);
    if (!Number.isNaN(dob.getTime())) {
      const days = Math.floor((Date.now() - dob.getTime()) / 86_400_000);
      if (days <= 28) return "nouveau_ne";
      const months = days / 30.44;
      if (months < 36) return "nourrisson";
      const years = months / 12;
      if (years <= 6) return "petit_enfant";
      if (years <= 11) return "enfant";
      return "adolescent";
    }
  }
  switch (patient?.tranche_age) {
    case "0_28j": return "nouveau_ne";
    case "29j_35m": return "nourrisson";
    case "3_6a": return "petit_enfant";
    case "7_11a": return "enfant";
    case "12_15a": return "adolescent";
    default: return "enfant";
  }
}

type Range = { min: number; max: number };
type Bands = { pulse: Range; rr: Range; systolic: Range };

const NORMS: Record<AgeBand, Bands> = {
  nouveau_ne: { pulse: { min: 100, max: 180 }, rr: { min: 30, max: 60 }, systolic: { min: 60, max: 90 } },
  nourrisson: { pulse: { min: 90, max: 160 }, rr: { min: 24, max: 40 }, systolic: { min: 70, max: 105 } },
  petit_enfant: { pulse: { min: 80, max: 140 }, rr: { min: 22, max: 34 }, systolic: { min: 80, max: 110 } },
  enfant: { pulse: { min: 70, max: 120 }, rr: { min: 18, max: 30 }, systolic: { min: 85, max: 120 } },
  adolescent: { pulse: { min: 60, max: 100 }, rr: { min: 12, max: 20 }, systolic: { min: 95, max: 130 } },
};

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function classify(value: number, range: Range, criticalFactor = 0.25): VitalStatus {
  const span = range.max - range.min;
  if (value < range.min - span * criticalFactor || value > range.max + span * criticalFactor) return "critique";
  if (value < range.min) return "basse";
  if (value > range.max) return "elevee";
  return "normale";
}

export type VitalsInterpretation = {
  rows: VitalRow[];
  summary: string;
  date: string | null;
  band: AgeBand;
};

export function interpretVitals(
  surveillance: SurveillanceRow | null | undefined,
  patient: PatientAgeInfo | null | undefined,
): VitalsInterpretation | null {
  if (!surveillance) return null;
  const band = ageBandFor(patient);
  const norms = NORMS[band];
  const rows: VitalRow[] = [];
  const anomalies: string[] = [];
  const normales: string[] = [];

  const temperature = num(surveillance.temperature);
  if (temperature !== null) {
    let status: VitalStatus = "normale";
    let hint: string | null = null;
    if (temperature >= 39.5) { status = "critique"; hint = "Fièvre élevée"; }
    else if (temperature >= 38) { status = "elevee"; hint = "Fièvre"; }
    else if (temperature < 35) { status = "critique"; hint = "Hypothermie sévère"; }
    else if (temperature < 36) { status = "basse"; hint = "Hypothermie"; }
    rows.push({ label: "Température", value: `${temperature} °C`, status, hint });
    if (status === "normale") normales.push("la température");
    else anomalies.push(`${hint?.toLowerCase()} à ${temperature} °C`);
  }

  const pulse = num(surveillance.pulse);
  if (pulse !== null) {
    const status = classify(pulse, norms.pulse);
    const hint = status === "normale" ? null : pulse > norms.pulse.max ? "Tachycardie" : "Bradycardie";
    rows.push({ label: "Pouls", value: `${pulse} /min`, status, hint: hint ? `${hint} (normes ${norms.pulse.min}-${norms.pulse.max})` : `Normes ${norms.pulse.min}-${norms.pulse.max}` });
    if (status === "normale") normales.push("le pouls");
    else anomalies.push(`${hint?.toLowerCase()} à ${pulse}/min`);
  }

  const rr = num(surveillance.respiratory_rate);
  if (rr !== null) {
    const status = classify(rr, norms.rr);
    const hint = status === "normale" ? null : rr > norms.rr.max ? "Polypnée" : "Bradypnée";
    rows.push({ label: "Fréquence respiratoire", value: `${rr} /min`, status, hint: hint ? `${hint} (normes ${norms.rr.min}-${norms.rr.max})` : `Normes ${norms.rr.min}-${norms.rr.max}` });
    if (status === "normale") normales.push("la fréquence respiratoire");
    else anomalies.push(`${hint?.toLowerCase()} à ${rr}/min`);
  }

  const sys = num(surveillance.systolic_bp);
  const dia = num(surveillance.diastolic_bp);
  if (sys !== null || dia !== null) {
    const status = sys !== null ? classify(sys, norms.systolic) : "normale";
    const hint = status === "normale" ? null : sys !== null && sys > norms.systolic.max ? "Tension élevée" : "Hypotension";
    rows.push({
      label: "Tension artérielle",
      value: `${sys ?? "—"}/${dia ?? "—"} mmHg`,
      status,
      hint: hint ? `${hint} (systolique ${norms.systolic.min}-${norms.systolic.max})` : `Systolique attendue ${norms.systolic.min}-${norms.systolic.max}`,
    });
    if (status === "normale") normales.push("la tension artérielle");
    else anomalies.push(`${hint?.toLowerCase()} à ${sys}/${dia ?? "—"} mmHg`);
  }

  const urine = num(surveillance.urine_output);
  if (urine !== null) {
    rows.push({ label: "Diurèse", value: `${urine} ml`, status: urine === 0 ? "critique" : "normale", hint: urine === 0 ? "Anurie" : null });
    if (urine === 0) anomalies.push("anurie");
  }

  const poids = num(surveillance.poids);
  if (poids !== null) rows.push({ label: "Poids", value: `${poids} kg`, status: "normale", hint: null });

  if (rows.length === 0) return null;

  let summary: string;
  if (anomalies.length === 0) {
    summary = `Constantes dans les normes pour l'âge (${AGE_BAND_LABEL[band].toLowerCase()}).`;
  } else {
    const anomaliesText = anomalies.join(", ").replace(/, ([^,]*)$/, " et $1");
    const normalesText = normales.length
      ? ` ; ${normales.join(", ").replace(/, ([^,]*)$/, " et $1")} dans les normes pour l'âge.`
      : ".";
    summary = `${anomaliesText.charAt(0).toUpperCase()}${anomaliesText.slice(1)}${normalesText}`;
  }

  return { rows, summary, date: surveillance.observation_date ?? null, band };
}

export const VITALS_DISCLAIMER = "Interprétation indicative, à confirmer par le clinicien.";

export const STATUS_LABEL: Record<VitalStatus, string> = {
  normale: "Normale",
  basse: "Basse",
  elevee: "Élevée",
  critique: "Critique",
};
