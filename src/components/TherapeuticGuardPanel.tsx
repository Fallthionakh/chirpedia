import { useEffect, useMemo, useState } from "react";
import { ShieldCheck, ShieldAlert, AlertTriangle, Sparkles, Pill, ChevronDown, Loader2, Scale } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { localGuard, worstLevel, type GuardAlert, type GuardLevel } from "@/lib/therapeutic-guard";
import { analyserSecuriteTherapeutique, type AiGuardResult } from "@/lib/therapeutic-guard.functions";

type Active = { id: string; medicament: string | null; posologie: string | null; debut_at: string; duree_jours: number | null; type: string };
type PatientInfo = { atcd_allergiques: string | null; atcd_medicaux: string | null; atcd_medicamenteux: string | null; date_naissance: string | null; tranche_age: string | null; sexe: string };

const LEVEL_STYLE: Record<GuardLevel, string> = {
  ok: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  vigilance: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  danger: "border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-300",
};
const LEVEL_LABEL: Record<GuardLevel, string> = { ok: "Traitement compatible", vigilance: "Vigilance", danger: "Contre-indication / risque majeur" };

function ageText(p: PatientInfo | null) {
  if (!p) return null;
  if (p.date_naissance) {
    const ms = Date.now() - new Date(p.date_naissance).getTime();
    const months = Math.floor(ms / (30.44 * 864e5));
    return months < 24 ? `${months} mois` : `${Math.floor(months / 12)} ans`;
  }
  return p.tranche_age;
}

function routeBadge(text: string) {
  const t = text.toLowerCase();
  if (/\b(iv|ivd|intraveineu|perf)/.test(t)) return "IV";
  if (/\b(im|intramusc)/.test(t)) return "IM";
  if (/\b(sc|sous-cut)/.test(t)) return "SC";
  if (/(per os|oral|sirop|cp|comprim|gél)/.test(t)) return "Per os";
  return null;
}

export function TherapeuticGuardPanel({ patientId, pending, weight }: { patientId: string; pending: string[]; weight?: string }) {
  const [patient, setPatient] = useState<PatientInfo | null>(null);
  const [active, setActive] = useState<Active[]>([]);
  const [open, setOpen] = useState(false);
  const [ai, setAi] = useState<AiGuardResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [{ data: p }, { data: t }] = await Promise.all([
        supabase.from("patients").select("atcd_allergiques,atcd_medicaux,atcd_medicamenteux,date_naissance,tranche_age,sexe").eq("id", patientId).maybeSingle(),
        supabase.from("traitements").select("id,medicament,posologie,debut_at,duree_jours,type").eq("patient_id", patientId).is("deleted_at", null).is("suspended_at", null).order("debut_at", { ascending: false }).limit(60),
      ]);
      if (cancelled) return;
      setPatient((p ?? null) as PatientInfo | null);
      const now = Date.now();
      setActive(((t ?? []) as Active[]).filter((x) => x.medicament && new Date(x.debut_at).getTime() + (x.duree_jours ?? 1) * 864e5 >= now));
    })();
    return () => { cancelled = true; };
  }, [patientId]);

  const molecules = useMemo(() => [
    ...active.map((a) => a.medicament ?? ""),
    ...pending,
  ].map((s) => s.trim()).filter(Boolean), [active, pending]);

  const allergies = patient?.atcd_allergiques ?? "";
  const alerts: GuardAlert[] = useMemo(() => localGuard({ allergies, molecules }), [allergies, molecules]);
  const aiAlerts: GuardAlert[] = (ai?.alertes ?? []).filter((a) => a.niveau !== "ok").map((a) => ({ level: a.niveau, title: a.titre, detail: `${a.explication}${a.conduite ? ` — Conduite : ${a.conduite}` : ""}`, source: "ia" }));
  const all = [...alerts, ...aiAlerts];
  const level = worstLevel(all);
  const key = molecules.join("|");
  useEffect(() => { setAi(null); setAiError(null); }, [key]);

  const runAi = async () => {
    setAiLoading(true); setAiError(null);
    try {
      const w = Number(String(weight ?? "").replace(",", "."));
      const res = await analyserSecuriteTherapeutique({ data: {
        molecules, age: ageText(patient), sexe: patient?.sexe ?? null, poids: Number.isFinite(w) && w > 0 ? w : null,
        allergies: allergies || null, antecedents: [patient?.atcd_medicaux, patient?.atcd_medicamenteux].filter(Boolean).join(" ; ") || null,
      } });
      setAi(res); setOpen(true);
    } catch (e) { setAiError(e instanceof Error ? e.message : "Analyse impossible"); }
    finally { setAiLoading(false); }
  };

  const Icon = level === "ok" ? ShieldCheck : level === "vigilance" ? AlertTriangle : ShieldAlert;

  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className={`flex flex-wrap items-center gap-3 border-b px-4 py-3 transition-colors ${LEVEL_STYLE[level]}`}>
        <Icon className="h-5 w-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{LEVEL_LABEL[level]}{all.length > 0 && ` · ${all.length} alerte${all.length > 1 ? "s" : ""}`}</p>
          <p className="truncate text-xs opacity-90">
            {allergies ? <>Allergies : <strong>{allergies}</strong></> : "Aucune allergie connue dans le dossier"}
            {ageText(patient) && <> · {ageText(patient)}</>}{weight && <> · <Scale className="inline h-3 w-3" /> {weight} kg</>}
          </p>
        </div>
        <button type="button" onClick={runAi} disabled={aiLoading || molecules.length === 0}
          className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-background px-3 py-1.5 text-xs font-semibold text-primary shadow-sm transition hover:bg-primary/10 disabled:opacity-50">
          {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          {ai ? "Relancer l'analyse IA" : "Analyser la sécurité (IA)"}
        </button>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-label="Détails" className="rounded-full p-1 hover:bg-background/60">
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>

      {open && (
        <div className="space-y-3 p-4 animate-in fade-in slide-in-from-top-1">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Vue synoptique des traitements</p>
            {molecules.length === 0 ? <p className="text-sm text-muted-foreground">Aucun traitement actif ni en cours de prescription.</p> : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {active.map((a) => <MedCard key={a.id} name={a.medicament ?? ""} sub={a.posologie ?? ""} tag="En cours" since={a.debut_at} />)}
                {pending.filter(Boolean).map((m, i) => <MedCard key={`p${i}`} name={m} sub="" tag="Nouvelle prescription" />)}
              </div>
            )}
          </div>
          {all.length > 0 && (
            <ul className="space-y-1.5">
              {all.map((a, i) => (
                <li key={i} className={`rounded-lg border px-3 py-2 text-sm ${LEVEL_STYLE[a.level]}`}>
                  <span className="font-semibold">{a.source === "ia" ? "✨ " : ""}{a.title}</span> — {a.detail}
                </li>
              ))}
            </ul>
          )}
          {ai && <p className="rounded-lg bg-secondary/50 px-3 py-2 text-sm"><Sparkles className="mr-1 inline h-3.5 w-3.5 text-primary" />{ai.synthese}</p>}
          {aiError && <p className="text-sm text-destructive">{aiError}</p>}
          <p className="text-[11px] text-muted-foreground">Avis consultatif. Aucune donnée nominative n'est envoyée à l'IA. Le prescripteur reste seul décisionnaire.</p>
        </div>
      )}
    </section>
  );
}

function MedCard({ name, sub, tag, since }: { name: string; sub: string; tag: string; since?: string }) {
  const route = routeBadge(`${name} ${sub}`);
  return (
    <div className="rounded-lg border bg-background p-3 shadow-sm transition hover:shadow-md">
      <div className="flex items-start gap-2">
        <Pill className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold" title={name}>{name}</p>
          {sub && <p className="line-clamp-2 text-xs text-muted-foreground">{sub}</p>}
        </div>
        {route && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">{route}</span>}
      </div>
      <p className="mt-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">{tag}{since && ` · depuis le ${new Date(since).toLocaleDateString("fr-FR")}`}</p>
    </div>
  );
}
