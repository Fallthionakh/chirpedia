export const MONITOR_FIELDS = [
  ["pulse", "Pouls", "bpm"], ["systolic", "TA systolique", "mmHg"], ["diastolic", "TA diastolique", "mmHg"],
  ["temperature", "Température", "°C"], ["bloodLoss", "Pertes sanguines", "ml"], ["urine", "Diurèse", "ml"],
  ["pap", "PAP", "mmHg"], ["pcp", "PCP", "mmHg"], ["pvc", "PVC", "mmHg"], ["respiratoryRate", "Fréquence respiratoire", "/min"],
  ["tidalVolume", "Volume courant", "ml"], ["peakPressure", "Pression de crête", "cmH2O"],
  ["fio2", "FiO2", "%"], ["spo2", "SpO2", "%"], ["etco2", "EtCO2", "mmHg"], ["n2o", "N2O", "%"],
] as const;
export const CONTEXT_FIELDS = [
  ["date", "Date", "date"], ["procedure", "Intervention", "text"], ["surgeon", "Chirurgien", "text"],
  ["anesthetist", "Anesthésiste", "text"], ["nurse", "Infirmier anesthésiste", "text"], ["service", "Service", "text"],
  ["position", "Position opératoire", "text"], ["technique", "Technique d’anesthésie", "text"],
  ["weight", "Poids (kg)", "number"], ["height", "Taille (cm)", "number"], ["bloodGroup", "Groupe sanguin / Rhésus", "text"],
  ["belongings", "Effets personnels", "text"], ["ventilation", "Technique de ventilation", "text"], ["asa", "ASA", "text"],
] as const;
export const CLOSURE_FIELDS = [
  ["anesthesiaStart", "Début de l’anesthésie", "datetime-local"], ["anesthesiaEnd", "Fin de l’anesthésie", "datetime-local"],
  ["surgeryStart", "Début de l’intervention", "datetime-local"], ["surgeryEnd", "Fin de l’intervention", "datetime-local"],
  ["destination", "Destination / SSPI", "text"], ["signature", "Nom du signataire", "text"],
  ["remarks", "Remarques", "textarea"], ["conclusion", "Conclusion", "textarea"],
] as const;
export type MonitorPoint = { id: string; time: string } & Partial<Record<typeof MONITOR_FIELDS[number][0], string>>;
export type MonitorEvent = { id: string; time: string; kind: "agent" | "perfusion" | "observation"; name: string; dose: string; route: string; volume: string; note: string };
export type MonitoringData = { context: Record<string, string>; points: MonitorPoint[]; events: MonitorEvent[]; closure: Record<string, string> };
export type MonitoringSource = { key: string; id: string; kind: "programme" | "intervention"; patientId: string; patientName: string; dossier: string; birthDate: string | null; date: string; procedure: string; surgeon: string; anesthetist: string; technique: string };
export function emptyMonitoring(): MonitoringData { return { context: {}, points: [], events: [], closure: {} }; }
export function parseMonitoring(value: unknown): MonitoringData {
  if (!value || typeof value !== "object" || Array.isArray(value)) return emptyMonitoring();
  const v = value as Partial<MonitoringData>;
  const strings = (x: unknown): Record<string, string> => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, val]) => typeof val === "string")) : {};
  return { context: strings(v.context), closure: strings(v.closure), points: Array.isArray(v.points) ? v.points.filter(p => p && typeof p.id === "string" && typeof p.time === "string") : [], events: Array.isArray(v.events) ? v.events.filter(e => e && typeof e.id === "string" && typeof e.time === "string") : [] };
}
export function durationMinutes(start?: string, end?: string) {
  if (!start || !end) return null;
  const minutes = (new Date(end).getTime() - new Date(start).getTime()) / 60000;
  return Number.isFinite(minutes) && minutes >= 0 ? Math.round(minutes) : null;
}
export function monitoringTotals(data: MonitoringData) {
  const sum = (values: (string | undefined)[]) => values.reduce<number>((total, v) => total + (v && Number.isFinite(Number(v)) ? Number(v) : 0), 0);
  const intake = sum(data.events.filter(e => e.kind === "perfusion").map(e => e.volume));
  const blood = sum(data.points.map(p => p.bloodLoss)); const urine = sum(data.points.map(p => p.urine));
  return { intake, blood, urine, balance: intake - blood - urine };
}
export const dateTimeLabel = (time: string) => time ? new Date(time).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "—";
export type ChartPoint = { time: string; pulse: number | null; systolic: number | null; diastolic: number | null };
export function chartPoints(data: MonitoringData): ChartPoint[] {
  const num = (v: unknown) => (v && Number.isFinite(Number(v)) ? Number(v) : null);
  const rec = (p: MonitorPoint) => p as unknown as Record<string, string | undefined>;
  return [...data.points].sort((a, b) => a.time.localeCompare(b.time)).map(p => ({ time: dateTimeLabel(p.time), pulse: num(rec(p).pulse), systolic: num(rec(p).systolic), diastolic: num(rec(p).diastolic) }));
}