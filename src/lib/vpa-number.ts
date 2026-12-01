export type VpaNumber = { numero_vpa?: number | null; numero_vpa_texte?: string | null; numero_vpa_libre?: string | null; date_vpa?: string | null };
export type VpaNumberSource = VpaNumber & { patient_id: string; intervention_id?: string | null; date_prevue?: string; created_at: string; updated_at?: string | null };

export function hasVpaNumber(value: VpaNumber): boolean {
  return Boolean(value.numero_vpa_texte?.trim() || value.numero_vpa_libre?.trim() || value.numero_vpa != null);
}

export function resolveVpaNumber(current: VpaNumber, patientId: string, _date: string, _interventionId: string | null, programmes: VpaNumberSource[], vpas: VpaNumberSource[]): VpaNumber {
  const normalize = (v: VpaNumber): VpaNumber => ({ numero_vpa: v.numero_vpa ?? null, numero_vpa_texte: v.numero_vpa_texte?.trim() || v.numero_vpa_libre?.trim() || null, date_vpa: v.date_vpa ?? null });
  const eligible = [...programmes, ...vpas].filter(v => v.patient_id === patientId && hasVpaNumber(v));
  eligible.sort((a, b) => Date.parse(b.updated_at || b.created_at) - Date.parse(a.updated_at || a.created_at) || Date.parse(b.created_at) - Date.parse(a.created_at));
  return normalize(eligible[0] ?? current);
}