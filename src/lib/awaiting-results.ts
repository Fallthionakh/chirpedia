/** Prioritize the oldest pending consultations without altering the source list. */
export function splitAwaitingResults<T extends { date_consultation: string }>(rows: T[]) {
  const ordered = [...rows].sort((a, b) => a.date_consultation.localeCompare(b.date_consultation));
  return { visible: ordered.slice(0, 5), remaining: ordered.slice(5) };
}