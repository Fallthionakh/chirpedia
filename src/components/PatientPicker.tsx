import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Search, X } from "lucide-react";
import { sexeLabel, calculerAge, trancheLabel } from "@/lib/medical";
import { searchAndScore } from "@/lib/smart-search";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { toast } from "sonner";
import { programmingPatientIds } from "@/lib/programming-patients";

export type PickedPatient = {
  id: string; prenom: string; nom: string; numero_dossier: string; ancien_numero_dossier: string | null;
  telephone_parent: string | null; sexe?: string | null; date_naissance?: string | null; tranche_age?: string | null;
  adresse?: string | null; personne_a_contacter?: string | null; telephone_urgence?: string | null;
  couverture_medicale?: string | null; atcd_allergiques?: string | null;
};

export const PATIENT_PICKER_COLUMNS = "id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent,telephone_urgence,sexe,date_naissance,tranche_age,adresse,personne_a_contacter,couverture_medicale,atcd_allergiques";

function patientMeta(p: PickedPatient): string {
  const parts: string[] = [];
  if (p.sexe) parts.push(sexeLabel(p.sexe));
  if (p.date_naissance) parts.push(calculerAge(p.date_naissance));
  else if (p.tranche_age === "inconnu") parts.push("Âge inconnu");
  else if (p.tranche_age) { const l = trancheLabel(p.tranche_age); if (l) parts.push(l); }
  if (p.telephone_parent) parts.push(`☎ ${p.telephone_parent}`);
  return parts.join(" · ");
}

export function PatientPicker({ value, onChange, label = "Patient *", excludeIds, includeIds, showHospitalisationInfo = false, priorityIds, programmingOnly = false }: { programmingOnly?: boolean; priorityIds?: string[]; value: PickedPatient | null; onChange: (p: PickedPatient | null) => void; label?: string; excludeIds?: string[]; includeIds?: string[]; showHospitalisationInfo?: boolean }) {
  const [q, setQ] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [items, setItems] = useState<PickedPatient[]>([]);
  const [hospiInfo, setHospiInfo] = useState<Record<string, { active: boolean; date: string; service: string | null }>>({});
  const [open, setOpen] = useState(false);
  const [prioSet, setPrioSet] = useState<Set<string>>(new Set());
  const ref = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (value) return;
    if (includeIds && includeIds.length === 0) { setItems([]); return; }
    let cancelled = false;
    (async () => {
      const term = submitted.trim();
      let eligible: Set<string> | null = null;
      if (programmingOnly) {
        const [consultations, programmes, hospitalisations, attente] = await Promise.all([
          fetchAllRows((from, to) => supabase.from("consultations").select("patient_id").is("deleted_at", null).order("id").range(from, to)),
          fetchAllRows((from, to) => supabase.from("programmation_interventions").select("patient_id,statut").is("deleted_at", null).in("statut", ["programme", "reporte"]).order("id").range(from, to)),
          fetchAllRows((from, to) => supabase.from("hospitalisations").select("patient_id").is("deleted_at", null).order("id").range(from, to)),
          fetchAllRows((from, to) => supabase.from("attente_programmation").select("patient_id").eq("statut", "en_attente").order("id").range(from, to)),
        ]);
        if (cancelled) return;
        if (consultations.error || programmes.error || hospitalisations.error || attente.error) { setItems([]); toast.error("Impossible de vérifier les patients à programmer"); return; }
        eligible = programmingPatientIds(consultations.data ?? [], programmes.data ?? [], [...(hospitalisations.data ?? []), ...(attente.data ?? [])]);
        if (!eligible.size) { setItems([]); return; }
      }
      const cols = PATIENT_PICKER_COLUMNS;
      let req = supabase.from("patients").select(cols).is("deleted_at", null).order("date_enregistrement", { ascending: false }).order("id");
      if (includeIds && includeIds.length) req = req.in("id", includeIds);
      const { data, error } = term || programmingOnly ? await fetchAllRows((from, to) => req.range(from, to)) : await req.limit(50);
      if (cancelled) return;
      if (error) { toast.error("Impossible de rechercher les patients"); return; }
      let list = (data ?? []) as (PickedPatient & { telephone_urgence?: string | null })[];
      if (eligible) list = list.filter(p => eligible.has(p.id));
      if (excludeIds && excludeIds.length) list = list.filter((p) => !excludeIds.includes(p.id));
      if (term) {
        const scored = searchAndScore(list, term, [
          { get: (r) => r.prenom, weight: 2 },
          { get: (r) => r.nom, weight: 2 },
          { get: (r) => r.numero_dossier, mode: "identifier", weight: 3 },
          { get: (r) => r.ancien_numero_dossier, mode: "identifier", weight: 2 },
          { get: (r) => r.telephone_parent, mode: "identifier" },
          { get: (r) => r.telephone_urgence, mode: "identifier" },
        ]);
        list = scored.map((s) => s.row);
      }

      // Enrichir avec l'info hospitalisation (en cours ou plus récente) et remonter ces patients en tête.
      if (showHospitalisationInfo && list.length) {
        const ids = list.map((p) => p.id);
        const { data: hs } = await supabase
          .from("hospitalisations")
          .select("patient_id,date_entree,date_sortie,hospitalization_status,pending_admission,service")
          .in("patient_id", ids)
          .is("deleted_at", null)
          .order("date_entree", { ascending: false });
        const map: Record<string, { active: boolean; date: string; service: string | null }> = {};
        for (const h of (hs ?? []) as { patient_id: string; date_entree: string; date_sortie: string | null; hospitalization_status: string | null; pending_admission: boolean | null; service: string | null }[]) {
          const active = !h.date_sortie && h.hospitalization_status !== "cloturee" && !h.pending_admission;
          const prev = map[h.patient_id];
          if (!prev) map[h.patient_id] = { active, date: h.date_entree, service: h.service };
          else if (active && !prev.active) map[h.patient_id] = { active, date: h.date_entree, service: h.service };
        }
        setHospiInfo(map);
        list = [...list].sort((a, b) => {
          const score = (id: string) => { const x = map[id]; return x ? (x.active ? Number.MAX_SAFE_INTEGER : new Date(x.date).getTime()) : -1; };
          return score(b.id) - score(a.id);
        });
      } else if (!showHospitalisationInfo) {
        setHospiInfo({});
      }

      if (priorityIds && priorityIds.length) {
        const pr = new Set(priorityIds);
        if (!term) {
          const missing = priorityIds.filter((id) => !list.some((p) => p.id === id)).slice(0, 200);
          if (missing.length) {
            const { data: extra } = await supabase.from("patients").select(cols).in("id", missing);
            list = [...((extra ?? []) as typeof list), ...list];
          }
        }
        list = [...list.filter((p) => pr.has(p.id)), ...list.filter((p) => !pr.has(p.id))];
        setPrioSet(pr);
      }
      if (!cancelled) setItems(list);
    })();
    return () => { cancelled = true; };
  }, [submitted, value, excludeIds, includeIds, showHospitalisationInfo, priorityIds, programmingOnly]);


  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div ref={ref}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {value ? (
        <div className="flex items-center justify-between rounded-md border bg-background px-3 py-2">
          <div className="text-sm">
            <div className="font-medium">{value.prenom} {value.nom}</div>
            <div className="text-xs font-mono text-muted-foreground">{value.numero_dossier}{value.ancien_numero_dossier ? ` · ancien ${value.ancien_numero_dossier}` : ""}</div>
            {patientMeta(value) && <div className="text-xs text-muted-foreground">{patientMeta(value)}</div>}
            {(value.adresse || value.personne_a_contacter || value.telephone_urgence || value.couverture_medicale || value.atcd_allergiques) && (
              <div className="mt-1.5 space-y-0.5 border-t pt-1.5 text-xs text-muted-foreground">
                {value.adresse && <div><span className="font-medium text-foreground">Adresse :</span> {value.adresse}</div>}
                {value.personne_a_contacter && <div><span className="font-medium text-foreground">Contact :</span> {value.personne_a_contacter}</div>}
                {value.telephone_urgence && <div><span className="font-medium text-foreground">Téléphone urgence :</span> {value.telephone_urgence}</div>}
                {value.couverture_medicale && <div><span className="font-medium text-foreground">Couverture :</span> {value.couverture_medicale}</div>}
                {value.atcd_allergiques && <div className="text-destructive"><span className="font-medium">Allergies :</span> {value.atcd_allergiques}</div>}
              </div>
            )}
          </div>
          <button type="button" onClick={() => onChange(null)} className="rounded p-1 hover:bg-accent"><X className="h-4 w-4" /></button>
        </div>
      ) : (
        <div className="rounded-md border bg-background">
          <div className="relative flex items-center">
            <button
              type="button"
              onClick={() => { setSubmitted(q.trim()); setOpen(true); }}
              aria-label="Lancer la recherche"
              className="absolute left-2 rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
            <input
              value={q}
              onChange={(e) => {
                const v = e.target.value;
                setQ(v);
                if (debounceRef.current) clearTimeout(debounceRef.current);
                debounceRef.current = setTimeout(() => setSubmitted(v.trim()), 300);
              }}
              onFocus={() => setOpen(true)}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); if (debounceRef.current) clearTimeout(debounceRef.current); setSubmitted(q.trim()); setOpen(true); }
                else if (e.key === "Escape") { e.preventDefault(); setQ(""); setSubmitted(""); }
              }}
              onBlur={() => { if (q.trim() !== submitted) setSubmitted(q.trim()); }}
              placeholder="Nom, prénom, n° dossier, téléphone…"
              className="w-full bg-transparent py-2 pl-8 pr-3 text-sm outline-none"
            />
          </div>

          {open && (
            <div className="max-h-72 overflow-y-auto border-t">
              {items.length === 0 && <div className="px-3 py-2 text-sm text-muted-foreground">Aucun patient.</div>}
              {items.map((p) => {
                const hi = hospiInfo[p.id];
                return (
                <button type="button" key={p.id} onClick={() => { onChange(p); setOpen(false); setQ(""); setSubmitted(""); }} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-accent">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{p.prenom} {p.nom}{prioSet.has(p.id) && <span className="ml-2 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-medium text-primary">Programmé</span>}</div>
                    <div className="text-xs text-muted-foreground">N° {p.numero_dossier}{p.ancien_numero_dossier ? ` · ancien ${p.ancien_numero_dossier}` : ""}</div>
                    {patientMeta(p) && <div className="text-xs text-muted-foreground">{patientMeta(p)}</div>}
                    {hi && (
                      <div className={`text-xs ${hi.active ? "text-destructive font-medium" : "text-muted-foreground"}`}>
                        {hi.active ? "Hospitalisation en cours" : "Dernière hospi."} · {new Date(hi.date).toLocaleDateString("fr-FR")}{hi.service ? ` · ${hi.service}` : ""}
                      </div>
                    )}
                  </div>
                  {hi && (
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${hi.active ? "bg-destructive/15 text-destructive" : "bg-muted text-muted-foreground"}`}>
                      {hi.active ? "En cours" : "Ancien hospi."}
                    </span>
                  )}
                </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
