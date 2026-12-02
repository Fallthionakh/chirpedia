type Source = { patient_id: string; deleted_at?: string | null };
type Programme = Source & { statut: string };

// Patients pouvant être programmés : consultés, hospitalisés ou en attente de
// programmation, sans programme actif (programmé ou reporté).
export function programmingPatientIds(consultations: Source[], programmes: Programme[], others: Source[] = []): Set<string> {
  const scheduled = new Set(programmes.filter(p => !p.deleted_at && ["programme", "reporte"].includes(p.statut)).map(p => p.patient_id));
  return new Set([...consultations, ...others].filter(c => !c.deleted_at && !scheduled.has(c.patient_id)).map(c => c.patient_id));
}
