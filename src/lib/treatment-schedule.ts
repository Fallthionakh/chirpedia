export type FrequencyUnit = "jour" | "heure" | "minute";

export type InfusionAdditive = {
  product: string;
  amount: number;
  unit: string;
};

export type OralRelay = {
  medicine: string;
  dosage: string;
  frequencyValue: number;
  frequencyUnit: FrequencyUnit;
  durationDays: number;
};

export const MAX_SCHEDULE_OCCURRENCES = 500;

export function intervalMinutes(value: number, unit: FrequencyUnit, dailyDoses: number): number {
  if (unit === "jour") return 1_440 / Math.max(1, dailyDoses);
  if (unit === "heure") return value * 60;
  return value;
}

export function buildTreatmentSchedule(
  startValue: string,
  frequencyValue: number,
  frequencyUnit: FrequencyUnit,
  dailyDoses: number,
  durationDays: number,
): string[] {
  const start = new Date(startValue);
  const interval = intervalMinutes(frequencyValue, frequencyUnit, dailyDoses);
  if (!Number.isFinite(start.getTime()) || interval <= 0 || durationDays <= 0) return [];
  const end = start.getTime() + durationDays * 86_400_000;
  const output: string[] = [];
  for (let timestamp = start.getTime(); timestamp < end && output.length < MAX_SCHEDULE_OCCURRENCES; timestamp += interval * 60_000) {
    output.push(new Date(timestamp).toISOString());
  }
  return output;
}

export function formatTreatmentDate(value: string): string {
  return new Date(value).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}