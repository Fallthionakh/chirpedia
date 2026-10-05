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

/** Génère les administrations d'une prescription texte à des heures fixes chaque jour. */
export function buildDailyTimeSchedule(startDate: string, durationDays: number, times: string[]): string[] {
  if (!startDate || durationDays <= 0) return [];
  const uniqueTimes = Array.from(new Set(times.filter((time) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time)))).sort();
  if (!uniqueTimes.length) return [];
  const start = new Date(`${startDate}T00:00:00`);
  if (!Number.isFinite(start.getTime())) return [];
  const output: string[] = [];
  for (let day = 0; day < durationDays && output.length < MAX_SCHEDULE_OCCURRENCES; day += 1) {
    for (const time of uniqueTimes) {
      const [hours, minutes] = time.split(":").map(Number);
      const scheduled = new Date(start);
      scheduled.setDate(start.getDate() + day);
      scheduled.setHours(hours, minutes, 0, 0);
      output.push(scheduled.toISOString());
      if (output.length >= MAX_SCHEDULE_OCCURRENCES) break;
    }
  }
  return output;
}

/**
 * Recale les administrations encore à venir en conservant le rythme prescrit :
 * chaque prise postérieure est décalée du même écart que la prise régularisée.
 */
export function shiftPendingSchedule(
  pending: { id: string; scheduled_at: string }[],
  originalScheduledAt: string,
  actualAt: string,
): { id: string; scheduled_at: string }[] {
  const delta = new Date(actualAt).getTime() - new Date(originalScheduledAt).getTime();
  if (!Number.isFinite(delta) || delta === 0) return [];
  return pending
    .filter((item) => new Date(item.scheduled_at).getTime() > new Date(originalScheduledAt).getTime())
    .map((item) => ({ id: item.id, scheduled_at: new Date(new Date(item.scheduled_at).getTime() + delta).toISOString() }));
}

export function formatTreatmentDate(value: string): string {

  return new Date(value).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}