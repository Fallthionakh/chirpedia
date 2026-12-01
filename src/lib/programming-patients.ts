type Consultation = { patient_id: string; deleted_at?: string | null };
type Programme = Consultation & { statut: string };

export function programmingPatientIds(consultations: Consultation[], programmes: Programme[]): Set<string> {
  const scheduled = new Set(programmes.filter(p => !p.deleted_at && ["programme", "reporte"].includes(p.statut)).map(p => p.patient_id));
  return new Set(consultations.filter(c => !c.deleted_at && !scheduled.has(c.patient_id)).map(c => c.patient_id));
}