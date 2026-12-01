export type VpaNumber = { numero_vpa?: number | null; numero_vpa_texte?: string | null; numero_vpa_libre?: string | null; date_vpa?: string | null };
export type VpaNumberSource = VpaNumber & { patient_id: string; intervention_id?: string | null; date_prevue?: string; created_at: string };

export function hasVpaNumber(value: VpaNumber): boolean {
  return Boolean(value.numero_vpa_texte?.trim() || value.numero_vpa_libre?.trim() || value.numero_vpa != null);
}

export function resolveVpaNumber(current: VpaNumber, patientId: string, date: string, interventionId: string | null, programmes: VpaNumberSource[], vpas: VpaNumberSource[]): VpaNumber {
  const normalize = (v: VpaNumber): VpaNumber => ({ numero_vpa: v.numero_vpa ?? null, numero_vpa_texte: v.numero_vpa_texte?.trim() || v.numero_vpa_libre?.trim() || null, date_vpa: v.date_vpa ?? null });
  if (hasVpaNumber(current)) return normalize(current);
  const matching = programmes.filter((p) => p.patient_id === patientId && hasVpaNumber(p));
  const linked = interventionId ? matching.find((p) => p.intervention_id === interventionId) : undefined;
  const sameDay = matching.find((p) => p.date_prevue?.slice(0, 10) === date.slice(0, 10));
  if (linked || sameDay) return normalize(linked ?? sameDay ?? current);
  // Never borrow a VPA from a later encounter or from a different patient.
  const eligible = vpas.filter((v) => v.patient_id === patientId && hasVpaNumber(v) && (v.date_vpa || v.created_at).slice(0, 10) <= date.slice(0, 10));
  eligible.sort((a, b) => (b.date_vpa || b.created_at).localeCompare(a.date_vpa || a.created_at) || b.created_at.localeCompare(a.created_at));
  return normalize(eligible[0] ?? current);
}