import { z } from "zod";
import { MAX_SCHEDULE_OCCURRENCES } from "./treatment-schedule";

export const rhythmUnitSchema = z.enum(["jour", "heure", "minute", "mois"]);
export type RhythmUnit = z.infer<typeof rhythmUnitSchema>;
export const guidedRhythmSchema = z.object({
  doses: z.number().int().min(1).max(24),
  interval: z.number().finite().positive().max(525600),
  intervalUnit: rhythmUnitSchema,
  duration: z.number().finite().positive().max(525600),
  durationUnit: rhythmUnitSchema,
}).strict();
export type GuidedRhythm = z.infer<typeof guidedRhythmSchema>;

export function periodEnd(start: Date, value: number, unit: RhythmUnit): number {
  if (unit !== "mois") return start.getTime() + value * (unit === "jour" ? 86400000 : unit === "heure" ? 3600000 : 60000);
  const end = new Date(start);
  const day = end.getUTCDate();
  end.setUTCDate(1);
  end.setUTCMonth(end.getUTCMonth() + Math.floor(value));
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, lastDay));
  return end.getTime() + (value % 1) * 30 * 86400000;
}

export function guidedDurationDays(start: string, rhythm: GuidedRhythm): number {
  const date = new Date(start);
  return (periodEnd(date, rhythm.duration, rhythm.durationUnit) - date.getTime()) / 86400000;
}

export function buildGuidedSchedule(start: string, input: unknown): string[] {
  const parsed = guidedRhythmSchema.safeParse(input);
  const date = new Date(start);
  if (!parsed.success || !Number.isFinite(date.getTime())) return [];
  const r = parsed.data;
  const end = periodEnd(date, r.duration, r.durationUnit);
  if ((end - date.getTime()) / 86400000 > 365) return [];
  const result: string[] = [];
  for (let cycle = 0; result.length < MAX_SCHEDULE_OCCURRENCES; cycle++) {
    const from = periodEnd(date, cycle * r.interval, r.intervalUnit);
    if (from >= end) break;
    const to = periodEnd(date, (cycle + 1) * r.interval, r.intervalUnit);
    for (let dose = 0; dose < r.doses && result.length < MAX_SCHEDULE_OCCURRENCES; dose++) {
      const timestamp = from + (to - from) * dose / r.doses;
      if (timestamp >= end) break;
      result.push(new Date(timestamp).toISOString());
    }
  }
  return result;
}

function unitLabel(value: number, unit: RhythmUnit) { return `${value} ${unit}${value > 1 && unit !== "mois" ? "s" : ""}`; }
export function guidedRhythmLabel(r: GuidedRhythm): string {
  const period = r.interval === 1 ? r.intervalUnit : unitLabel(r.interval, r.intervalUnit);
  return `${r.doses} fois par ${period} pendant ${unitLabel(r.duration, r.durationUnit)}`;
}

/** Libellé du conditionnement sur l'ordonnance : « 3 boîtes », « 1 flacon ». */
export function presentationLabel(quantite: number | null | undefined, presentation: string | null | undefined): string | null {
  const label = presentation?.trim();
  if (!label) return null;
  const count = quantite && quantite > 0 ? quantite : null;
  if (!count) return label;
  const plural = count > 1 && !/s$|x$/i.test(label) ? `${label}s` : label;
  return `${count} ${plural}`;
}

export function savedGuidedRhythmLabel(value: unknown): string | null {
  const parsed = guidedRhythmSchema.safeParse(value);
  return parsed.success ? guidedRhythmLabel(parsed.data) : null;
}