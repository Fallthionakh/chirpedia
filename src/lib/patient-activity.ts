import { supabase } from "@/integrations/supabase/client";
import { actionIsDone, readConsigneActions } from "@/lib/consigne-actions";

export type ActivityKind =
  | "consultation"
  | "traitement"
  | "constantes"
  | "examen"
  | "prescription"
  | "consigne";

export type ActivityEvent = {
  id: string;
  kind: ActivityKind;
  at: string; // ISO
  title: string;
  detail?: string | null;
  status?: "ok" | "retard" | "manque" | "attente" | null;
  /** Destination ouverte au clic */
  to?: string;
  params?: Record<string, string>;
};

export const ACTIVITY_LABEL: Record<ActivityKind, string> = {
  consultation: "Consultation",
  traitement: "Traitement",
  constantes: "Constantes",
  examen: "Examen",
  prescription: "Prescription",
  consigne: "Consigne",
};

function fmtNum(v: unknown) {
  return v === null || v === undefined || v === "" ? null : String(v);
}

/** Journal chronologique de tout ce qui a été fait pour un patient. */
export async function fetchPatientActivity(
  patientId: string,
  hospitalisationId?: string | null,
): Promise<ActivityEvent[]> {
  const events: ActivityEvent[] = [];

  const [cons, execs, exams, presc, consignes, hosps] = await Promise.all([
    supabase
      .from("consultations")
      .select("id,date_consultation,motif,diagnostic_principal,created_at")
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .order("date_consultation", { ascending: false })
      .limit(100),
    supabase
      .from("traitement_executions")
      .select(
        "id,scheduled_at,done_at,statut,observation,executant_nom,motif_retard,traitement:traitements!inner(id,patient_id,hospitalisation_id,medicament,type,posologie,deleted_at)",
      )
      .eq("traitement.patient_id", patientId)
      .order("scheduled_at", { ascending: false })
      .limit(200),
    supabase
      .from("examens")
      .select("id,date_examen,titre,type,description")
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .order("date_examen", { ascending: false })
      .limit(100),
    supabase
      .from("prescriptions")
      .select("id,date_prescription,type,examens,diagnostic_principal,prescripteur_nom")
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .order("date_prescription", { ascending: false })
      .limit(100),
    supabase
      .from("patient_consignes")
      .select("id,contenu,type,statut,done_at,done_nom,created_at,hospitalisation_id,actions")
      .eq("patient_id", patientId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("hospitalisations")
      .select("id")
      .eq("patient_id", patientId)
      .is("deleted_at", null),
  ]);

  const hospIds = (hosps.data ?? []).map((h) => h.id);
  let surv: { id: string; hospitalisation_id: string; observation_date: string; systolic_bp: number | null; diastolic_bp: number | null; temperature: number | null; pulse: number | null; respiratory_rate: number | null; poids: number | null; observations: string | null }[] = [];
  if (hospIds.length > 0) {
    const { data } = await supabase
      .from("hospital_surveillance")
      .select("id,hospitalisation_id,observation_date,systolic_bp,diastolic_bp,temperature,pulse,respiratory_rate,poids,observations")
      .in("hospitalisation_id", hospIds)
      .is("deleted_at", null)
      .order("observation_date", { ascending: false })
      .limit(200);
    surv = (data ?? []) as typeof surv;
  }

  (cons.data ?? []).forEach((c) => {
    events.push({
      id: `cons-${c.id}`,
      kind: "consultation",
      at: c.created_at ?? `${c.date_consultation}T08:00:00`,
      title: c.motif?.trim() || "Consultation",
      detail: c.diagnostic_principal,
      to: "/consultations/$id",
      params: { id: c.id },
    });
  });

  (execs.data ?? []).forEach((e) => {
    const t = e.traitement as unknown as { id: string; hospitalisation_id: string | null; medicament: string | null; type: string; posologie: string | null; deleted_at: string | null } | null;
    if (!t || t.deleted_at) return;
    if (!e.done_at && e.statut === "planifiee") return; // seulement ce qui a été fait / régularisé
    const status: ActivityEvent["status"] =
      e.statut === "faite" ? "ok" : e.statut === "non_administree" ? "manque" : e.done_at ? "retard" : "attente";
    const parts = [t.posologie, e.executant_nom ? `par ${e.executant_nom}` : null, e.motif_retard, e.observation].filter(Boolean);
    events.push({
      id: `exec-${e.id}`,
      kind: "traitement",
      at: e.done_at ?? e.scheduled_at,
      title: t.medicament?.trim() || (t.type === "acte" ? "Acte infirmier" : t.type === "perfusion" ? "Perfusion" : "Traitement"),
      detail: parts.join(" · ") || null,
      status,
      ...(t.hospitalisation_id ? { to: "/hospitalisations/$id", params: { id: t.hospitalisation_id } } : {}),
    });
  });

  surv.forEach((s) => {
    const vals = [
      s.systolic_bp && s.diastolic_bp ? `TA ${s.systolic_bp}/${s.diastolic_bp}` : null,
      fmtNum(s.temperature) ? `T° ${s.temperature}` : null,
      fmtNum(s.pulse) ? `Pouls ${s.pulse}` : null,
      fmtNum(s.respiratory_rate) ? `FR ${s.respiratory_rate}` : null,
      fmtNum(s.poids) ? `Poids ${s.poids} kg` : null,
    ].filter(Boolean);
    events.push({
      id: `surv-${s.id}`,
      kind: "constantes",
      at: s.observation_date,
      title: "Prise de constantes",
      detail: [vals.join(" · "), s.observations].filter(Boolean).join(" — ") || null,
      to: "/hospitalisations/$id",
      params: { id: s.hospitalisation_id },
    });
  });

  (exams.data ?? []).forEach((x) => {
    events.push({
      id: `exam-${x.id}`,
      kind: "examen",
      at: `${x.date_examen}T09:00:00`,
      title: x.titre || String(x.type),
      detail: x.description,
      to: "/patients/$id",
      params: { id: patientId },
    });
  });

  (presc.data ?? []).forEach((p) => {
    const items = Array.isArray(p.examens) ? (p.examens as string[]) : [];
    events.push({
      id: `presc-${p.id}`,
      kind: "prescription",
      at: `${p.date_prescription}T09:00:00`,
      title: items.length > 0 ? `${items.length} examen(s) demandé(s)` : `Prescription ${p.type}`,
      detail: [items.join(", "), p.prescripteur_nom ? `Prescripteur : ${p.prescripteur_nom}` : null].filter(Boolean).join(" · ") || null,
      to: "/patients/$id",
      params: { id: patientId },
    });
  });

  (consignes.data ?? []).forEach((c) => {
    const actions = readConsigneActions(c);
    const completed = actions.filter(actionIsDone);
    events.push({
      id: `cons-a-${c.id}`,
      kind: "consigne",
      at: c.done_at ?? c.created_at,
      title: c.contenu,
      detail: `${completed.length}/${actions.length} actions effectuées${c.done_nom ? ` · Faite par ${c.done_nom}` : ""}${completed.length ? ` · ${completed.map(a => `${a.text}${a.done_nom ? ` (${a.done_nom})` : ""}`).join(" ; ")}` : ""}`,
      status: c.statut === "faite" ? "ok" : c.statut === "a_faire" ? "attente" : null,
      ...(c.hospitalisation_id ? { to: "/hospitalisations/$id", params: { id: c.hospitalisation_id } } : {}),
    });
  });

  void hospitalisationId;
  return events.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}
