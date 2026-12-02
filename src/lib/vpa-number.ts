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

export function vpaLabel(v: VpaNumber): string {
  const t = v.numero_vpa_texte?.trim() || v.numero_vpa_libre?.trim();
  if (t) return t;
  return v.numero_vpa != null ? `N°${v.numero_vpa}` : "";
}

export type VpaDisplay = { primary: VpaNumber; others: string[] };

// Affichage d'une ligne : le numéro déjà saisi sur la ligne n'est jamais remplacé ;
// à défaut, le dernier numéro du patient. Les autres numéros distincts du patient
// sont listés (du plus récent au plus ancien) pour repérer une saisie multiple.
export function vpaDisplay(current: VpaNumber, patientId: string, programmes: VpaNumberSource[], vpas: VpaNumberSource[]): VpaDisplay {
  const own = hasVpaNumber(current);
  const latest = resolveVpaNumber(current, patientId, "", null, programmes, vpas);
  const primary: VpaNumber = own
    ? { numero_vpa: current.numero_vpa ?? null, numero_vpa_texte: current.numero_vpa_texte?.trim() || current.numero_vpa_libre?.trim() || null, date_vpa: current.date_vpa ?? null }
    : latest;
  const main = vpaLabel(primary).toLowerCase();
  const eligible = [...programmes, ...vpas].filter(v => v.patient_id === patientId && hasVpaNumber(v));
  eligible.sort((a, b) => Date.parse(b.updated_at || b.created_at) - Date.parse(a.updated_at || a.created_at));
  const others: string[] = [];
  for (const v of eligible) {
    const l = vpaLabel(v);
    if (l && l.toLowerCase() !== main && !others.some(o => o.toLowerCase() === l.toLowerCase())) others.push(l);
  }
  return { primary, others };
}
