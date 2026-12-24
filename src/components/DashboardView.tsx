import { WhatsAppBouton } from "@/components/WhatsAppEnvoi";
import { SearchableSelect } from "@/components/SearchableSelect";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Users, Stethoscope, BedDouble, Scissors, ChevronLeft, ChevronRight, Plus, X, CalendarPlus, Download, UserPlus, Printer, Ticket, Pencil, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SmartSearch } from "@/components/SmartSearch";
import { searchAndScore, type FieldSpec } from "@/lib/smart-search";
import { formatDate } from "@/lib/medical";
import { ymd, moisGrille, MOIS_FR, JOURS_FR } from "@/lib/agenda";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useSoftDeleteCtx } from "@/components/DeleteReasonDialog";
import { telechargerTicketRdv, imprimerTicketRdv, telechargerPlancheTickets, imprimerPlancheTickets, type RdvTicket } from "@/lib/rdv-ticket-pdf";
import { PatientsCellDialog, type CellPatient } from "@/components/PatientsCellDialog";
import { RdvActionsDialog } from "@/components/RdvActionsDialog";
import { AideContent } from "@/components/AideContent";


const LIMITE_RDV_JOUR = 30;

type Periode = "jour" | "semaine" | "mois" | "annee";
function debutPeriode(p: Periode): Date {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  if (p === "jour") return d;
  if (p === "semaine") { d.setDate(d.getDate() - 7); return d; }
  if (p === "mois") { d.setMonth(d.getMonth() - 1); return d; }
  d.setFullYear(d.getFullYear() - 1); return d;
}

type Rdv = {
  id: string; patient_id: string; date_rdv: string; heure_rdv: string | null;
  motif: string | null; type: string; statut: string; commentaire: string | null;
  sous_motif?: string | null;
  patient: { id: string; prenom: string; nom: string; numero_dossier: string } | null;
};

type AgendaView = "jour" | "semaine" | "mois";

export function Dashboard({ section = "dashboard" }: { section?: "dashboard" | "agenda" }) {
  const [periode, setPeriode] = useState<Periode>("mois");
  const [stats, setStats] = useState({ patients: 0, consultations: 0, hospitalisations: 0, interventions: 0 });
  const [activite, setActivite] = useState<{ premier: string | null; dernier: string | null; total: number }>({ premier: null, dernier: null, total: 0 });

  useEffect(() => {
    const since = debutPeriode(periode).toISOString();
    (async () => {
      const [p, c, h, i] = await Promise.all([
        supabase.from("patients").select("id", { count: "exact", head: true }).is("deleted_at", null).gte("created_at", since),
        supabase.from("consultations").select("id", { count: "exact", head: true }).is("deleted_at", null).gte("created_at", since),
        supabase.from("hospitalisations").select("id", { count: "exact", head: true }).is("deleted_at", null).gte("created_at", since),
        supabase.from("interventions").select("id", { count: "exact", head: true }).is("deleted_at", null).gte("created_at", since),
      ]);
      setStats({ patients: p.count ?? 0, consultations: c.count ?? 0, hospitalisations: h.count ?? 0, interventions: i.count ?? 0 });
    })();
  }, [periode]);

  useEffect(() => {
    (async () => {
      const [prem, dern, tot] = await Promise.all([
        supabase.from("patients").select("date_enregistrement").is("deleted_at", null).order("date_enregistrement", { ascending: true }).limit(1).maybeSingle(),
        supabase.from("patients").select("date_enregistrement").is("deleted_at", null).order("date_enregistrement", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("patients").select("id", { count: "exact", head: true }).is("deleted_at", null),
      ]);

      setActivite({
        premier: (prem.data?.date_enregistrement as string | undefined) ?? null,
        dernier: (dern.data?.date_enregistrement as string | undefined) ?? null,
        total: tot.count ?? 0,
      });
    })();
  }, []);

  const moyennes = useMemo(() => {
    if (!activite.premier || !activite.dernier || activite.total === 0) return null;
    const d1 = new Date(activite.premier).getTime();
    const d2 = new Date(activite.dernier).getTime();
    const jours = Math.max(1, Math.round((d2 - d1) / 86_400_000) + 1);
    const parJour = activite.total / jours;
    return {
      jour: parJour,
      semaine: parJour * 7,
      mois: parJour * 30.44,
      annee: parJour * 365.25,
    };
  }, [activite]);

  type CardKey = "patients" | "consultations" | "hospitalisations" | "interventions";
  const cards: { key: CardKey; label: string; value: number; icon: typeof Users; color: string; to: "/patients" | "/consultations" | "/hospitalisations" | "/interventions" }[] = [
    { key: "patients", label: "Patients enregistrés", value: stats.patients, icon: Users, color: "text-primary bg-primary/10", to: "/patients" },
    { key: "consultations", label: "Consultations", value: stats.consultations, icon: Stethoscope, color: "text-success bg-success/10", to: "/consultations" },
    { key: "hospitalisations", label: "Hospitalisations", value: stats.hospitalisations, icon: BedDouble, color: "text-chart-3 bg-chart-3/10", to: "/hospitalisations" },
    { key: "interventions", label: "Interventions", value: stats.interventions, icon: Scissors, color: "text-chart-4 bg-chart-4/10", to: "/interventions" },
  ];

  // Drill-down : liste des patients composant le chiffre d'une pastille
  const [drill, setDrill] = useState<{ open: boolean; title: string; to: typeof cards[number]["to"] | null; loading: boolean; rows: CellPatient[] }>({ open: false, title: "", to: null, loading: false, rows: [] });

  const libellePeriode = periode === "annee" ? "année" : periode;

  const ouvrirDrill = async (c: typeof cards[number]) => {
    if (c.value === 0) return;
    setDrill({ open: true, title: `${c.label} — ${libellePeriode}`, to: c.to, loading: true, rows: [] });
    const since = debutPeriode(periode).toISOString();
    let rows: CellPatient[] = [];
    if (c.key === "patients") {
      const { data } = await supabase
        .from("patients")
        .select("id,prenom,nom,numero_dossier,created_at")
        .is("deleted_at", null)
        .gte("created_at", since)
        .order("created_at", { ascending: false });
      rows = (data ?? []).map((r) => ({ id: r.id, prenom: r.prenom, nom: r.nom, numero_dossier: r.numero_dossier, date: r.created_at }));
    } else {
      const { data } = await supabase
        .from(c.key)
        .select("created_at,patient:patients(id,prenom,nom,numero_dossier)")
        .is("deleted_at", null)
        .gte("created_at", since)
        .order("created_at", { ascending: false });
      rows = ((data ?? []) as unknown as { created_at: string; patient: { id: string; prenom: string; nom: string; numero_dossier: string } | null }[])
        .filter((r) => r.patient)
        .map((r) => ({ id: r.patient!.id, prenom: r.patient!.prenom, nom: r.patient!.nom, numero_dossier: r.patient!.numero_dossier, date: r.created_at }));
    }
    setDrill((d) => (d.open ? { ...d, loading: false, rows } : d));
  };


  // Agenda
  const today = new Date();
  const [annee, setAnnee] = useState(today.getFullYear());
  const [mois, setMois] = useState(today.getMonth());
  const [rdvMois, setRdvMois] = useState<Rdv[]>([]);
  const [dateSel, setDateSel] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [vue, setVue] = useState<AgendaView>("mois");
  const [ancrage, setAncrage] = useState<string>(ymd(today));
  const grille = useMemo(() => moisGrille(annee, mois), [annee, mois]);

  useEffect(() => {
    const debut = ymd(new Date(annee, mois, 1));
    const fin = ymd(new Date(annee, mois + 1, 0));
    (async () => {
      const { data } = await supabase.from("rendez_vous").select("id,patient_id,date_rdv,heure_rdv,motif,type,statut,commentaire,sous_motif,patient:patients(id,prenom,nom,numero_dossier)").gte("date_rdv", debut).lte("date_rdv", fin).order("heure_rdv", { ascending: true });
      setRdvMois((data ?? []) as unknown as Rdv[]);
    })();
  }, [annee, mois, reload]);

  const compteParJour = useMemo(() => {
    const m = new Map<string, number>();
    rdvMois.forEach((r) => { if (r.statut !== "annule") m.set(r.date_rdv, (m.get(r.date_rdv) ?? 0) + 1); });
    return m;
  }, [rdvMois]);

  const rdvJour = useMemo(() => rdvMois.filter((r) => r.date_rdv === dateSel), [rdvMois, dateSel]);
  const [imprGroup, setImprGroup] = useState(false);
  const [rdvAction, setRdvAction] = useState<Rdv | null>(null);

  // Jours de la semaine ancrée (lundi-dimanche)
  const joursSemaine = useMemo(() => {
    const d = new Date(ancrage);
    const dow = (d.getDay() + 6) % 7;
    const lundi = new Date(d); lundi.setDate(d.getDate() - dow);
    return Array.from({ length: 7 }, (_, i) => { const x = new Date(lundi); x.setDate(lundi.getDate() + i); return x; });
  }, [ancrage]);

  const naviguer = (dir: -1 | 1) => {
    if (vue === "mois") {
      const d = new Date(annee, mois + dir, 1);
      setAnnee(d.getFullYear()); setMois(d.getMonth());
    } else if (vue === "semaine") {
      const d = new Date(ancrage); d.setDate(d.getDate() + dir * 7);
      setAncrage(ymd(d)); setAnnee(d.getFullYear()); setMois(d.getMonth());
    } else {
      const d = new Date(ancrage); d.setDate(d.getDate() + dir);
      setAncrage(ymd(d)); setAnnee(d.getFullYear()); setMois(d.getMonth());
    }
  };
  const allerAujourdhui = () => {
    const d = new Date();
    setAnnee(d.getFullYear()); setMois(d.getMonth()); setAncrage(ymd(d));
  };

  const titreAgenda = vue === "mois"
    ? `${MOIS_FR[mois]} ${annee}`
    : vue === "semaine"
      ? `Semaine du ${formatDate(ymd(joursSemaine[0]))}`
      : formatDate(ancrage);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{section === "agenda" ? "Agenda" : "Tableau de bord"}</h1>
          <p className="text-sm text-muted-foreground">{section === "agenda" ? "Rendez-vous et charge des journées." : "Activité du service sur la période sélectionnée."}</p>
        </div>
        <div className={`flex rounded-md border bg-card p-1 text-sm ${section === "agenda" ? "hidden" : ""}`}>
          {(["jour", "semaine", "mois", "annee"] as Periode[]).map((p) => (
            <button key={p} onClick={() => setPeriode(p)} className={`rounded px-3 py-1.5 capitalize transition ${periode === p ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>{p === "annee" ? "Année" : p}</button>
          ))}
        </div>
      </div>

      {section === "dashboard" && (<>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <button
            key={c.label}
            type="button"
            onClick={() => ouvrirDrill(c)}
            disabled={c.value === 0}
            className="rounded-lg border bg-card p-5 text-left shadow-sm transition hover:border-primary/50 hover:shadow-md disabled:cursor-default disabled:hover:border-border disabled:hover:shadow-sm"
          >
            <div className="flex items-start justify-between">
              <div className={`flex h-10 w-10 items-center justify-center rounded-md ${c.color}`}><c.icon className="h-5 w-5" /></div>
            </div>
            <div className="mt-4 text-3xl font-semibold">{c.value}</div>
            <div className="text-sm text-muted-foreground">{c.label}</div>
          </button>
        ))}
      </div>

      <PatientsCellDialog
        open={drill.open}
        onOpenChange={(v) => setDrill((d) => ({ ...d, open: v }))}
        title={drill.title}
        patients={drill.rows}
        loading={drill.loading}
        footer={drill.to ? (
          <Button asChild variant="secondary" className="h-auto min-h-9 whitespace-normal border border-primary/20 bg-primary/10 font-bold text-primary shadow-none hover:bg-primary/20">
            <Link to={drill.to} onClick={() => setDrill((d) => ({ ...d, open: false }))}>
              Voir la liste complète <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      />



      <div className="rounded-lg border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Activité d'enregistrement des patients</h2>
          <span className="text-xs text-muted-foreground">{activite.total.toLocaleString("fr-FR")} patient{activite.total > 1 ? "s" : ""} au total</span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="rounded-md border bg-background p-3">
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Premier</div>
            <div className="mt-1 text-lg font-semibold">{activite.premier ? formatDate(activite.premier) : "—"}</div>
          </div>
          <div className="rounded-md border bg-background p-3">
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Dernier</div>
            <div className="mt-1 text-lg font-semibold">{activite.dernier ? formatDate(activite.dernier) : "—"}</div>
          </div>
          <div className="rounded-md border bg-primary/5 p-3">
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Moy. / jour</div>
            <div className="mt-1 text-2xl font-semibold text-primary">{moyennes ? moyennes.jour.toFixed(1) : "—"}</div>
          </div>
          <div className="rounded-md border bg-primary/5 p-3">
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Moy. / semaine</div>
            <div className="mt-1 text-2xl font-semibold text-primary">{moyennes ? moyennes.semaine.toFixed(1) : "—"}</div>
          </div>
          <div className="rounded-md border bg-primary/5 p-3">
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Moy. / mois</div>
            <div className="mt-1 text-2xl font-semibold text-primary">{moyennes ? moyennes.mois.toFixed(0) : "—"}</div>
          </div>
          <div className="rounded-md border bg-primary/5 p-3">
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Moy. / année</div>
            <div className="mt-1 text-2xl font-semibold text-primary">{moyennes ? moyennes.annee.toFixed(0) : "—"}</div>
          </div>
        </div>
      </div>

      </>)}

      {section === "dashboard" && <AideContent embedded />}

      {section === "agenda" && (<>
      {(() => {
        const nAnc = compteParJour.get(ancrage) ?? 0;
        const restantAnc = Math.max(0, LIMITE_RDV_JOUR - nAnc);
        const pctAnc = Math.min(100, Math.round((nAnc / LIMITE_RDV_JOUR) * 100));
        const teinteAnc = nAnc > LIMITE_RDV_JOUR ? "Surcapacité" : nAnc >= 21 ? "Charge élevée" : nAnc >= 10 ? "Charge normale" : "Capacité disponible";
        const rdvJourAnc = rdvMois
          .filter((r) => r.date_rdv === ancrage && r.statut !== "annule")
          .sort((a, b) => (a.heure_rdv ?? "99").localeCompare(b.heure_rdv ?? "99"));
        const initiales = (p: Rdv["patient"]) => p ? `${(p.prenom?.[0] ?? "").toUpperCase()}${(p.nom?.[0] ?? "").toUpperCase()}` : "??";
        return (
          <div className="w-full [font-family:'Epilogue',sans-serif]">
            {/* Header Bento — pleine largeur */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#064e3b]/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-card">
              <div className="flex min-w-0 items-center gap-4">
                <h2 className="shrink-0 text-lg font-extrabold tracking-tight text-[#064e3b] [font-family:'Urbanist',sans-serif] dark:text-emerald-200">Agenda Chirurgical</h2>
                <div className="hidden items-center gap-1.5 rounded-xl bg-[#f5f0e0] p-1 dark:bg-white/5 md:flex">
                  {(["mois", "semaine", "jour"] as AgendaView[]).map((v) => (
                    <button key={v} onClick={() => setVue(v)} className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize transition ${vue === v ? "bg-white text-[#064e3b] shadow-sm dark:bg-emerald-500/20 dark:text-emerald-100" : "text-[#0d7a5f]/70 hover:text-[#064e3b] dark:text-white/60"}`}>{v}</button>
                  ))}
                </div>
                <span className="hidden truncate text-xs text-[#0d7a5f]/70 dark:text-white/50 md:inline">{titreAgenda} · Limite {LIMITE_RDV_JOUR}/j</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={allerAujourdhui} className="rounded-xl border border-[#064e3b]/20 px-3 py-1.5 text-xs font-semibold text-[#064e3b] transition hover:bg-[#f5f0e0] dark:border-white/15 dark:text-emerald-100 dark:hover:bg-white/5">Aujourd'hui</button>
                <button onClick={() => naviguer(-1)} className="rounded-xl border border-[#064e3b]/10 p-1.5 text-[#064e3b] transition hover:bg-[#f5f0e0] dark:border-white/10 dark:text-emerald-100 dark:hover:bg-white/5"><ChevronLeft className="h-4 w-4" /></button>
                <button onClick={() => naviguer(1)} className="rounded-xl border border-[#064e3b]/10 p-1.5 text-[#064e3b] transition hover:bg-[#f5f0e0] dark:border-white/10 dark:text-emerald-100 dark:hover:bg-white/5"><ChevronRight className="h-4 w-4" /></button>
                <button onClick={() => setDateSel(ymd(new Date()))} className="inline-flex items-center gap-1.5 rounded-xl bg-[#064e3b] px-4 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#0d7a5f]"><Plus className="h-3.5 w-3.5" />Nouveau RDV</button>
                <button onClick={() => setImprGroup(true)} className="inline-flex items-center gap-1.5 rounded-xl border border-[#064e3b]/10 px-2.5 py-1.5 text-xs font-semibold text-[#064e3b] transition hover:bg-[#f5f0e0] dark:border-white/10 dark:text-emerald-100 dark:hover:bg-white/5"><Ticket className="h-3.5 w-3.5" />Impr.</button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              {/* Calendar Bento */}
              <div className="rounded-3xl border border-[#064e3b]/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-card md:col-span-8">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-base font-bold text-[#064e3b] [font-family:'Urbanist',sans-serif] dark:text-emerald-200">{titreAgenda}</h3>
                  <div className="flex items-center gap-1 rounded-xl bg-[#f5f0e0] p-1 md:hidden dark:bg-white/5">
                    {(["mois", "semaine", "jour"] as AgendaView[]).map((v) => (
                      <button key={v} onClick={() => setVue(v)} className={`rounded-lg px-2 py-0.5 text-[11px] font-semibold capitalize ${vue === v ? "bg-white text-[#064e3b] shadow-sm" : "text-[#0d7a5f]/70"}`}>{v}</button>
                    ))}
                  </div>
                </div>

                {vue === "mois" && (
                  <div className="overflow-hidden rounded-2xl border border-[#064e3b]/5">
                    <div className="grid grid-cols-7 gap-px bg-[#064e3b]/5">
                      {JOURS_FR.map((j, i) => (
                        <div key={j} className={`bg-[#f5f0e0] py-2 text-center text-[10px] font-bold uppercase tracking-wider dark:bg-white/5 ${i >= 5 ? "text-[#064e3b] dark:text-emerald-200" : "text-[#0d7a5f]/70 dark:text-white/60"}`}>{j}</div>
                      ))}
                      {grille.map((d) => {
                        const key = ymd(d);
                        const horsMois = d.getMonth() !== mois;
                        const auj = ymd(new Date()) === key;
                        const n = compteParJour.get(key) ?? 0;
                        const restant = Math.max(0, LIMITE_RDV_JOUR - n);
                        const surch = n > LIMITE_RDV_JOUR;
                        return (
                          <button key={key} onClick={() => { setAncrage(key); setDateSel(key); }} className={`group relative flex min-h-[84px] flex-col justify-between p-2 text-left transition ${horsMois ? "bg-[#f5f0e0]/40 text-[#064e3b]/25 dark:bg-white/[.02] dark:text-white/20" : auj ? "bg-[#064e3b]/5 ring-2 ring-inset ring-[#064e3b]/30 dark:bg-emerald-500/10 dark:ring-emerald-400/40" : "bg-white hover:bg-[#f5f0e0]/40 dark:bg-card dark:hover:bg-white/5"}`}>
                            <div className="flex items-start justify-between">
                              <span className={`text-sm ${auj ? "font-extrabold text-[#064e3b] dark:text-emerald-100" : horsMois ? "font-medium" : "font-bold text-[#064e3b] dark:text-emerald-200"}`}>{d.getDate()}</span>
                              {auj && <span className="rounded-full bg-[#064e3b] px-1.5 py-0.5 text-[8px] font-bold uppercase text-white dark:bg-emerald-500">Auj</span>}
                              {!auj && n > 0 && !horsMois && <span className={`h-1.5 w-1.5 rounded-full ${surch ? "bg-red-500" : n >= 21 ? "bg-[#c9a84c]" : "bg-[#0d7a5f]"}`} />}
                            </div>
                            {!horsMois && (n > 0 || auj) && (
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <div className="h-3 w-1 rounded-full bg-[#0d7a5f]" />
                                  <span className="text-[10px] font-bold text-[#064e3b] dark:text-emerald-100">{n} Fixés</span>
                                </div>
                                {surch ? (
                                  <div className="rounded bg-red-50 px-1 text-[9px] font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300">+{n - LIMITE_RDV_JOUR} Surcharge</div>
                                ) : (
                                  <div className="flex items-center gap-1.5">
                                    <div className={`h-3 w-1 rounded-full ${n >= 21 ? "bg-[#c9a84c]" : "bg-[#0d7a5f]/40"}`} />
                                    <span className={`text-[10px] font-bold ${n >= 21 ? "text-[#c9a84c]" : "text-[#0d7a5f]/70"} dark:text-emerald-100/70`}>{restant} Libres</span>
                                  </div>
                                )}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {vue === "semaine" && (
                  <div className="grid grid-cols-7 gap-2">
                    {joursSemaine.map((d, i) => {
                      const key = ymd(d);
                      const auj = ymd(new Date()) === key;
                      const n = compteParJour.get(key) ?? 0;
                      const restant = Math.max(0, LIMITE_RDV_JOUR - n);
                      const surch = n > LIMITE_RDV_JOUR;
                      return (
                        <button key={key} onClick={() => { setAncrage(key); setDateSel(key); }} className={`flex min-h-[130px] flex-col rounded-2xl border p-3 text-left transition hover:border-[#0d7a5f]/40 ${auj ? "border-[#064e3b]/30 bg-[#064e3b]/5 dark:border-emerald-400/40 dark:bg-emerald-500/10" : "border-[#064e3b]/10 bg-white dark:border-white/10 dark:bg-card"}`}>
                          <div className={`text-[10px] font-bold uppercase tracking-wider ${i >= 5 ? "text-[#064e3b] dark:text-emerald-200" : "text-[#0d7a5f]/60 dark:text-white/60"}`}>{JOURS_FR[i]}</div>
                          <div className="mt-1 text-3xl font-extrabold leading-none text-[#064e3b] [font-family:'Urbanist',sans-serif] dark:text-emerald-100">{d.getDate()}</div>
                          <div className="text-[10px] text-[#0d7a5f]/60 dark:text-white/50">{MOIS_FR[d.getMonth()].slice(0, 3)}</div>
                          <div className="mt-auto space-y-1 pt-2">
                            <div className="flex items-center gap-1.5"><div className="h-3 w-1 rounded-full bg-[#0d7a5f]" /><span className="text-[11px] font-bold text-[#064e3b] dark:text-emerald-100">{n} Fixés</span></div>
                            {surch ? (
                              <div className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300">+{n - LIMITE_RDV_JOUR} Surch.</div>
                            ) : (
                              <div className="flex items-center gap-1.5"><div className={`h-3 w-1 rounded-full ${n >= 21 ? "bg-[#c9a84c]" : "bg-[#0d7a5f]/40"}`} /><span className={`text-[11px] font-bold ${n >= 21 ? "text-[#c9a84c]" : "text-[#0d7a5f]/70"} dark:text-emerald-100/70`}>{restant} Libres</span></div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {vue === "jour" && (() => {
                  const key = ancrage;
                  const rdvs = rdvMois.filter((r) => r.date_rdv === key && r.statut !== "annule").sort((a, b) => (a.heure_rdv ?? "99").localeCompare(b.heure_rdv ?? "99"));
                  return (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between rounded-2xl border border-[#064e3b]/10 bg-[#f5f0e0]/40 p-4 dark:border-white/10 dark:bg-white/5">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#0d7a5f]/70 dark:text-white/60">{formatDate(key)}</div>
                          <div className="mt-0.5 text-3xl font-extrabold text-[#064e3b] [font-family:'Urbanist',sans-serif] dark:text-emerald-100">{new Date(key).getDate()} {MOIS_FR[new Date(key).getMonth()]}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#0d7a5f]/70 dark:text-white/60">RDV du jour</div>
                          <div className="text-2xl font-extrabold text-[#064e3b] [font-family:'Urbanist',sans-serif] dark:text-emerald-100">{nAnc}<span className="text-base text-[#0d7a5f]/50">/{LIMITE_RDV_JOUR}</span></div>
                        </div>
                      </div>
                      {rdvs.length === 0 && (
                        <button onClick={() => setDateSel(key)} className="w-full rounded-2xl border border-dashed border-[#064e3b]/20 py-6 text-sm text-[#0d7a5f]/70 hover:bg-[#f5f0e0]/40 dark:border-white/15 dark:text-white/60">Aucun rendez-vous — cliquez pour ajouter</button>
                      )}
                      {rdvs.map((r) => (
                        <button key={r.id} onClick={() => setDateSel(key)} className="group flex w-full items-center gap-3 rounded-2xl border border-[#064e3b]/10 bg-white p-3 text-left transition hover:bg-[#f5f0e0]/40 dark:border-white/10 dark:bg-card dark:hover:bg-white/5">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0d7a5f]/10 text-sm font-bold text-[#0d7a5f]">{initiales(r.patient)}</div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-[#064e3b] dark:text-emerald-100">{r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—"}</p>
                            <p className="truncate text-[11px] text-[#0d7a5f]/70 dark:text-white/50">{r.type}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs font-bold text-[#064e3b] dark:text-emerald-100">{r.heure_rdv?.slice(0, 5) ?? "—"}</p>
                            <p className="text-[10px] font-medium capitalize text-[#c9a84c]">{r.statut}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>

              {/* Sidebar Bento */}
              <div className="flex flex-col gap-4 md:col-span-4">
                {/* Charge du jour */}
                <div className="rounded-3xl bg-[#064e3b] p-5 text-white shadow-md dark:bg-emerald-950">
                  <h4 className="mb-3 text-[10px] font-bold uppercase tracking-widest text-white/60 [font-family:'Urbanist',sans-serif]">Charge du jour</h4>
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-4xl font-extrabold [font-family:'Urbanist',sans-serif]">{nAnc}<span className="text-lg font-bold text-white/50">/{LIMITE_RDV_JOUR}</span></p>
                      <p className="mt-1 text-[11px] font-medium text-[#c9a84c]">{teinteAnc}</p>
                    </div>
                    <div className="relative grid h-14 w-14 place-items-center">
                      <svg viewBox="0 0 36 36" className="absolute inset-0 h-14 w-14 -rotate-90"><circle cx="18" cy="18" r="15.9155" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="3" /><circle cx="18" cy="18" r="15.9155" fill="none" stroke={nAnc > LIMITE_RDV_JOUR ? "#ef4444" : "#c9a84c"} strokeWidth="3" strokeDasharray={`${pctAnc}, 100`} strokeLinecap="round" /></svg>
                      <span className="relative text-[10px] font-bold">{pctAnc}%</span>
                    </div>
                  </div>
                  <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div className={`h-full ${nAnc > LIMITE_RDV_JOUR ? "bg-red-500" : nAnc >= 21 ? "bg-[#c9a84c]" : "bg-[#0d7a5f]"}`} style={{ width: `${pctAnc}%` }} />
                  </div>
                </div>

                {/* Prochains RDV */}
                <div className="flex-1 rounded-3xl border border-[#064e3b]/10 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-card">
                  <div className="mb-4 flex items-center justify-between">
                    <h4 className="text-base font-bold text-[#064e3b] [font-family:'Urbanist',sans-serif] dark:text-emerald-200">Prochains RDV</h4>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[#f5f0e0] px-2 py-1 text-[10px] font-semibold text-[#0d7a5f] dark:bg-white/5 dark:text-emerald-200">{formatDate(ancrage)}</span>
                      <button
                        type="button"
                        title="Exporter ticket de caisse"
                        onClick={() => {
                          if (!rdvJourAnc.length) { toast.info("Aucun rendez-vous ce jour"); return; }
                          telechargerPlancheTickets(rdvJourAnc.map((r) => ({ id: r.id, date_rdv: r.date_rdv, heure_rdv: r.heure_rdv, motif: r.motif, type: r.type, patient: r.patient })), ancrage);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#0d7a5f]/20 bg-[#0d7a5f]/10 px-2 py-1 text-[10px] font-semibold text-[#0d7a5f] transition hover:bg-[#0d7a5f]/20 dark:border-emerald-400/20 dark:text-emerald-200"
                      >
                        <Ticket className="h-3 w-3" />Exporter ticket de caisse
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {rdvJourAnc.length === 0 && (
                      <div className="rounded-2xl border border-dashed border-[#064e3b]/15 py-6 text-center text-xs text-[#0d7a5f]/60 dark:border-white/10 dark:text-white/50">Aucun rendez-vous ce jour</div>
                    )}
                    {rdvJourAnc.slice(0, 6).map((r) => (
                      <div key={r.id} className="group flex w-full items-center gap-3 rounded-2xl p-2.5 text-left transition hover:bg-[#f5f0e0] dark:hover:bg-white/5">
                        <button onClick={() => setDateSel(ancrage)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0d7a5f]/10 text-xs font-bold text-[#0d7a5f]">{initiales(r.patient)}</div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-[#064e3b] dark:text-emerald-100">{r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—"}</p>
                            <p className="truncate text-[10px] text-[#0d7a5f]/70 dark:text-white/50">{r.type}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-[11px] font-bold text-[#064e3b] dark:text-emerald-100">{r.heure_rdv?.slice(0, 5) ?? "—"}</p>
                            <p className="text-[9px] font-medium capitalize text-[#c9a84c]">{r.statut}</p>
                          </div>
                        </button>
                        <button
                          type="button"
                          title="Modifier (valider, reporter, annuler, supprimer)"
                          onClick={(e) => { e.stopPropagation(); setRdvAction(r); }}
                          className="shrink-0 rounded-lg border border-[#064e3b]/15 p-1.5 text-[#0d7a5f] transition hover:bg-white dark:border-white/10 dark:text-emerald-200 dark:hover:bg-white/10"
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={2.5} />
                        </button>
                      </div>
                    ))}

                    {rdvJourAnc.length > 6 && (
                      <button onClick={() => setDateSel(ancrage)} className="w-full rounded-xl py-2 text-[11px] font-semibold text-[#0d7a5f] hover:bg-[#f5f0e0] dark:hover:bg-white/5">Voir les {rdvJourAnc.length - 6} autres →</button>
                    )}
                  </div>
                </div>

                {/* Légende */}
                <div className="rounded-3xl border border-[#064e3b]/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-card">
                  <h5 className="mb-3 text-[10px] font-bold uppercase tracking-wider text-[#064e3b]/60 dark:text-emerald-200/70 [font-family:'Urbanist',sans-serif]">Légende de charge</h5>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[#0d7a5f]" /><span className="text-[10px] font-medium text-[#064e3b] dark:text-emerald-100">Fixés</span></div>
                    <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[#0d7a5f]/40" /><span className="text-[10px] font-medium text-[#064e3b] dark:text-emerald-100">Libres (0-20)</span></div>
                    <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-[#c9a84c]" /><span className="text-[10px] font-medium text-[#064e3b] dark:text-emerald-100">Libres (21-30)</span></div>
                    <div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-red-500" /><span className="text-[10px] font-medium text-[#064e3b] dark:text-emerald-100">Surcharge</span></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}


      <ListeRendezVous rdvsMois={rdvMois} annee={annee} mois={mois} onChange={() => setReload((x) => x + 1)} />
      </>)}

      {dateSel && <DialogJour dateISO={dateSel} rdvs={rdvJour} nbActifsJour={compteParJour.get(dateSel) ?? 0} onClose={() => setDateSel(null)} onChange={() => setReload((x) => x + 1)} />}
      {imprGroup && <ImpressionGroupeeDialog onClose={() => setImprGroup(false)} />}
      <RdvActionsDialog rdv={rdvAction} onClose={() => setRdvAction(null)} onChange={() => setReload((x) => x + 1)} />
    </div>
  );
}


function DialogJour({ dateISO, rdvs, nbActifsJour, onClose, onChange }: { dateISO: string; rdvs: Rdv[]; nbActifsJour: number; onClose: () => void; onChange: () => void }) {
  const [mode, setMode] = useState<"liste" | "nouveau">(rdvs.length === 0 ? "nouveau" : "liste");
  const actifs = rdvs.filter((r) => r.statut !== "annule");

  const telecharger = () => {
    const doc = new jsPDF();
    doc.setFontSize(14); doc.text(`Rendez-vous — ${formatDate(dateISO)}`, 14, 15);
    autoTable(doc, {
      startY: 22,
      head: [["Heure", "Patient", "N° dossier", "Type", "Motif", "Statut"]],
      body: rdvs.map((r) => [r.heure_rdv?.slice(0, 5) ?? "", r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—", r.patient?.numero_dossier ?? "", r.type, r.motif ?? "", r.statut]),
      styles: { fontSize: 9 }, headStyles: { fillColor: [30, 64, 175] },
    });
    doc.save(`rendez_vous_${dateISO}.pdf`);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{formatDate(dateISO)} — {actifs.length} rendez-vous</DialogTitle>
        </DialogHeader>
        {mode === "liste" ? (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {rdvs.length === 0 && <p className="text-sm text-muted-foreground">Aucun rendez-vous.</p>}
            {rdvs.map((r) => <RdvCard key={r.id} rdv={r} onChange={onChange} />)}
            <div className="mt-2 flex flex-wrap gap-2">
              <button onClick={() => setMode("nouveau")} className="inline-flex flex-1 items-center justify-center gap-2 rounded-md border border-dashed py-2 text-sm hover:bg-accent"><Plus className="h-4 w-4" />Nouveau RDV</button>
              <Link to="/patients/nouveau" search={{ rdv_date: dateISO }} className="inline-flex flex-1 items-center justify-center gap-2 rounded-md border border-dashed py-2 text-sm hover:bg-accent"><UserPlus className="h-4 w-4" />Nouveau patient</Link>
              {rdvs.length > 0 && <button onClick={telecharger} className="inline-flex items-center gap-2 rounded-md border py-2 px-3 text-sm hover:bg-accent"><Download className="h-4 w-4" />PDF</button>}
            </div>
          </div>
        ) : (
          <NouveauRdv dateISO={dateISO} nbActifsJour={nbActifsJour} onCancel={() => (rdvs.length ? setMode("liste") : onClose())} onCreated={() => { onChange(); setMode("liste"); }} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function RdvCard({ rdv, onChange }: { rdv: Rdv; onChange: () => void }) {
  const navigate = useNavigate();
  const ask = useSoftDeleteCtx();
  const [menu, setMenu] = useState(false);
  const [reprog, setReprog] = useState(false);
  const [newDate, setNewDate] = useState(rdv.date_rdv);

  const annuler = async () => {
    const { error } = await supabase.from("rendez_vous").update({ statut: "annule" }).eq("id", rdv.id);
    if (error) return toast.error(error.message);
    toast.success("Rendez-vous annulé"); onChange();
  };
  const supprimer = () => {
    ask("rendez_vous", rdv.id, {
      label: `RDV ${rdv.patient?.prenom ?? ""} ${rdv.patient?.nom ?? ""} – ${formatDate(rdv.date_rdv)}`,
      onDone: onChange,
    });
  };
  const reprogrammer = async () => {
    const { error } = await supabase.from("rendez_vous").update({ date_rdv: newDate, statut: "reporte" }).eq("id", rdv.id);
    if (error) return toast.error(error.message);
    toast.success("Reprogrammé"); setReprog(false); onChange();
  };
  const aller = (to: "/consultations/nouveau" | "/hospitalisations/nouveau" | "/interventions/nouveau") => {
    if (rdv.patient) navigate({ to, search: { patient_id: rdv.patient.id } });
  };

  const ticket: RdvTicket = { id: rdv.id, date_rdv: rdv.date_rdv, heure_rdv: rdv.heure_rdv, motif: rdv.motif, type: rdv.type, patient: rdv.patient };

  return (
    <div className={`rounded-md border p-3 ${rdv.statut === "annule" ? "opacity-50" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {rdv.heure_rdv && <span className="rounded bg-secondary px-2 py-0.5 text-xs font-mono">{rdv.heure_rdv.slice(0, 5)}</span>}
            <button onClick={() => setMenu((m) => !m)} className="font-medium hover:text-primary">{rdv.patient?.prenom} {rdv.patient?.nom}</button>
            <span className="text-xs text-muted-foreground">{rdv.patient?.numero_dossier}</span>
            <RdvStatutBadge rdv={rdv} />
          </div>
          <div className="mt-1 text-xs text-muted-foreground">{rdv.type} {rdv.motif ? `· ${rdv.motif}` : ""}</div>
          {menu && (
            <div className="mt-2 flex flex-wrap gap-2">
              <button onClick={() => aller("/consultations/nouveau")} className="rounded border px-2 py-1 text-xs hover:bg-accent">→ Consultation</button>
              <button onClick={() => aller("/hospitalisations/nouveau")} className="rounded border px-2 py-1 text-xs hover:bg-accent">→ Hospitalisation</button>
              <button onClick={() => aller("/interventions/nouveau")} className="rounded border px-2 py-1 text-xs hover:bg-accent">→ Intervention</button>
            </div>
          )}
          {reprog && (
            <div className="mt-2 flex items-center gap-2">
              <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className="rounded border px-2 py-1 text-sm" />
              <button onClick={reprogrammer} className="rounded bg-primary px-2 py-1 text-xs text-primary-foreground">OK</button>
              <button onClick={() => setReprog(false)} className="rounded border px-2 py-1 text-xs">Annuler</button>
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <button onClick={() => telechargerTicketRdv(ticket)} title="Ticket PDF 6×5 cm" className="rounded border px-2 py-0.5 text-xs hover:bg-accent inline-flex items-center gap-1"><Download className="h-3 w-3" />PDF</button>
          <button onClick={() => imprimerTicketRdv(ticket)} title="Imprimer ticket" className="rounded border px-2 py-0.5 text-xs hover:bg-accent inline-flex items-center gap-1"><Printer className="h-3 w-3" />Imp.</button>
          {rdv.statut !== "annule" && <button onClick={annuler} className="rounded border px-2 py-0.5 text-xs hover:bg-accent">Annuler</button>}
          <button onClick={() => setReprog((r) => !r)} className="rounded border px-2 py-0.5 text-xs hover:bg-accent">Reprogr.</button>
          <button onClick={supprimer} className="rounded border px-2 py-0.5 text-xs text-destructive hover:bg-destructive/10"><X className="h-3 w-3" /></button>
        </div>
      </div>
    </div>
  );
}

function RdvStatutBadge({ rdv }: { rdv: Rdv }) {
  const today = ymd(new Date());
  if (rdv.statut === "annule") return <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium">Annulé</span>;
  if (rdv.statut === "reporte") return <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-700">Reporté</span>;
  if (rdv.date_rdv === today) return <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-medium text-primary">Du jour</span>;
  if (rdv.date_rdv < today) return <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-[10px] font-medium text-destructive">Dépassé</span>;
  return <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700">Programmé</span>;
}

function ImpressionGroupeeDialog({ onClose }: { onClose: () => void }) {
  const [debut, setDebut] = useState(ymd(new Date()));
  const [fin, setFin] = useState(ymd(new Date()));
  const [loading, setLoading] = useState(false);
  const [liste, setListe] = useState<RdvTicket[]>([]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!debut || !fin || debut > fin) { setListe([]); return; }
      setLoading(true);
      const { data, error } = await supabase.from("rendez_vous")
        .select("id,date_rdv,heure_rdv,motif,type,patient:patients(prenom,nom,numero_dossier)")
        .gte("date_rdv", debut).lte("date_rdv", fin)
        .neq("statut", "annule")
        .order("date_rdv", { ascending: true }).order("heure_rdv", { ascending: true });
      if (cancelled) return;
      setLoading(false);
      if (error) { toast.error(error.message); setListe([]); return; }
      setListe((data ?? []) as unknown as RdvTicket[]);
    };
    const t = setTimeout(run, 150);
    return () => { cancelled = true; clearTimeout(t); };
  }, [debut, fin]);

  const dl = () => { if (!liste.length) { toast.info("Aucun rendez-vous sur la période"); return; } telechargerPlancheTickets(liste, `${debut}_${fin}`); };
  const pr = () => { if (!liste.length) { toast.info("Aucun rendez-vous sur la période"); return; } imprimerPlancheTickets(liste); };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Impression groupée · tickets 6×5 cm</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="mb-1 block text-xs font-medium">Du</span><input type="date" value={debut} onChange={(e) => { setDebut(e.target.value); if (e.target.value > fin) setFin(e.target.value); }} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          <label className="block"><span className="mb-1 block text-xs font-medium">Au</span><input type="date" value={fin} onChange={(e) => setFin(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
        </div>

        <div className="rounded-md border">
          <div className="flex items-center justify-between border-b bg-muted/40 px-3 py-2 text-xs font-medium">
            <span>Aperçu de la planche</span>
            <span className="text-muted-foreground">{loading ? "Chargement…" : `${liste.length} rendez-vous`}</span>
          </div>
          <div className="max-h-72 overflow-auto">
            {loading ? (
              <div className="p-4 text-center text-xs text-muted-foreground">Chargement…</div>
            ) : liste.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted-foreground">Aucun rendez-vous sur la période.</div>
            ) : (
              <table className="w-full text-xs">
                <thead className="bg-background text-left text-muted-foreground">
                  <tr>
                    <th className="px-3 py-1.5 font-medium">Date</th>
                    <th className="px-3 py-1.5 font-medium">Heure</th>
                    <th className="px-3 py-1.5 font-medium">Patient</th>
                    <th className="px-3 py-1.5 font-medium">N°</th>
                    <th className="px-3 py-1.5 font-medium">Type</th>
                    <th className="px-3 py-1.5 font-medium">Motif</th>
                  </tr>
                </thead>
                <tbody>
                  {liste.map((r) => (
                    <tr key={r.id} className="border-t even:bg-muted/30">
                      <td className="px-3 py-1.5">{formatDate(r.date_rdv)}</td>
                      <td className="px-3 py-1.5">{r.heure_rdv ? r.heure_rdv.slice(0, 5) : "—"}</td>
                      <td className="px-3 py-1.5">{r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—"}</td>
                      <td className="px-3 py-1.5 text-muted-foreground">{r.patient?.numero_dossier ?? "—"}</td>
                      <td className="px-3 py-1.5"><span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">{r.type}</span></td>
                      <td className="px-3 py-1.5 max-w-[220px] truncate" title={r.motif ?? ""}>{r.motif ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <p className="text-xs text-muted-foreground">Une planche A4 de tickets 6×5 cm à découper et remettre aux patients.</p>
        <DialogFooter>
          <button onClick={onClose} className="rounded-md border px-4 py-2 text-sm">Fermer</button>
          <button onClick={pr} disabled={loading || !liste.length} className="inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm hover:bg-accent disabled:opacity-60"><Printer className="h-4 w-4" />Imprimer</button>
          <button onClick={dl} disabled={loading || !liste.length} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-60"><Download className="h-4 w-4" />PDF{liste.length ? ` (${liste.length})` : ""}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


function NouveauRdv({ dateISO, nbActifsJour, onCancel, onCreated }: { dateISO: string; nbActifsJour: number; onCancel: () => void; onCreated: () => void }) {
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [heure, setHeure] = useState("");
  const [motif, setMotif] = useState("");
  const [type, setType] = useState<"consultation" | "hospitalisation" | "intervention" | "autre">("consultation");
  const [saving, setSaving] = useState(false);
  const [confirmForce, setConfirmForce] = useState(false);

  const insert = async () => {
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("rendez_vous").insert({ patient_id: patient!.id, date_rdv: dateISO, heure_rdv: heure || null, motif: motif || null, type, created_by: u.user?.id });
    if (!error && type === "intervention") {
      await supabase.from("programmation_interventions").insert({
        patient_id: patient!.id, date_prevue: dateISO, heure_prevue: heure || null,
        type_intervention: motif || "À préciser", created_by: u.user?.id,
      });
    }
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(type === "intervention" ? "Rendez-vous ajouté + programme opératoire" : "Rendez-vous ajouté"); onCreated();
  };

  const save = async () => {
    if (!patient) return toast.error("Sélectionnez un patient");
    if (nbActifsJour >= LIMITE_RDV_JOUR) {
      setConfirmForce(true);
      return;
    }
    await insert();
  };

  return (
    <div className="space-y-3">
      <div className="text-sm font-medium flex items-center gap-2"><CalendarPlus className="h-4 w-4" />Nouveau rendez-vous · {formatDate(dateISO)}</div>
      {nbActifsJour >= LIMITE_RDV_JOUR && (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-400">
          ⚠ La limite de {LIMITE_RDV_JOUR} rendez-vous pour ce jour est atteinte ({nbActifsJour} actuellement).
        </div>
      )}
      <PatientPicker value={patient} onChange={setPatient} />
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className="mb-1 block text-xs font-medium">Heure</span><input type="time" value={heure} onChange={(e) => setHeure(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Type</span>
          <SearchableSelect value={type} onChange={(e) => setType(e.target.value as typeof type)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
            <option value="consultation">Consultation</option><option value="hospitalisation">Hospitalisation</option><option value="intervention">Intervention</option><option value="autre">Autre</option>
          </SearchableSelect>
        </label>
      </div>
      <label className="block"><span className="mb-1 block text-xs font-medium">Motif</span><input value={motif} onChange={(e) => setMotif(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
      <DialogFooter>
        <button onClick={onCancel} className="rounded-md border px-4 py-2 text-sm">Annuler</button>
        <button onClick={save} disabled={saving} className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-60">{saving ? "…" : "Ajouter rendez-vous"}</button>
      </DialogFooter>

      <AlertDialog open={confirmForce} onOpenChange={setConfirmForce}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Limite atteinte</AlertDialogTitle>
            <AlertDialogDescription>
              La limite de {LIMITE_RDV_JOUR} rendez-vous pour le {formatDate(dateISO)} est atteinte ({nbActifsJour} actuellement). Voulez-vous quand même ajouter ce rendez-vous ?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={async () => { setConfirmForce(false); await insert(); }}>Forcer l'ajout</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ================= Liste des rendez-vous sous l'agenda =================

type FiltreListe = "jour" | "semaine" | "mois" | "date" | "intervalle";

function ListeRendezVous({ rdvsMois, annee, mois, onChange }: { rdvsMois: Rdv[]; annee: number; mois: number; onChange: () => void }) {
  const [filtre, setFiltre] = useState<FiltreListe>("mois");
  const [q, setQ] = useState("");
  const [sousMotif, setSousMotif] = useState<"tous" | "suivi" | "programmation" | "au_besoin" | "sans">("tous");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [reprogOpen, setReprogOpen] = useState(false);
  const [reprogDate, setReprogDate] = useState(ymd(new Date()));
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [rowReprog, setRowReprog] = useState<{ id: string; date: string } | null>(null);
  const [dateChoisie, setDateChoisie] = useState(ymd(new Date()));
  const [intervalleDebut, setIntervalleDebut] = useState(ymd(new Date()));
  const [intervalleFin, setIntervalleFin] = useState(ymd(new Date()));
  const [extraRdvs, setExtraRdvs] = useState<Rdv[]>([]);


  const bornes = useMemo(() => {
    const now = new Date();
    if (filtre === "jour") { const j = ymd(now); return { debut: j, fin: j }; }
    if (filtre === "semaine") {
      const d = new Date(now); const dow = (d.getDay() + 6) % 7;
      const debut = new Date(d); debut.setDate(d.getDate() - dow);
      const fin = new Date(debut); fin.setDate(debut.getDate() + 6);
      return { debut: ymd(debut), fin: ymd(fin) };
    }
    if (filtre === "date") return { debut: dateChoisie, fin: dateChoisie };
    if (filtre === "intervalle") {
      const d = intervalleDebut, f = intervalleFin;
      return d <= f ? { debut: d, fin: f } : { debut: f, fin: d };
    }
    return { debut: ymd(new Date(annee, mois, 1)), fin: ymd(new Date(annee, mois + 1, 0)) };
  }, [filtre, annee, mois, dateChoisie, intervalleDebut, intervalleFin]);

  const moisDebut = ymd(new Date(annee, mois, 1));
  const moisFin = ymd(new Date(annee, mois + 1, 0));
  const besoinFetch = bornes.debut < moisDebut || bornes.fin > moisFin;

  useEffect(() => {
    let cancelled = false;
    if (!besoinFetch) { setExtraRdvs([]); return; }
    (async () => {
      const { data } = await supabase
        .from("rendez_vous")
        .select("id,patient_id,date_rdv,heure_rdv,motif,type,statut,commentaire,sous_motif,patient:patients(id,prenom,nom,numero_dossier)")
        .gte("date_rdv", bornes.debut).lte("date_rdv", bornes.fin);
      if (cancelled) return;
      setExtraRdvs((data as unknown as Rdv[]) ?? []);
    })();
    return () => { cancelled = true; };
  }, [besoinFetch, bornes.debut, bornes.fin]);

  const source = besoinFetch ? extraRdvs : rdvsMois;

  const rdvFields: FieldSpec<Rdv>[] = useMemo(() => [
    { get: (r) => r.patient?.nom, mode: "text", weight: 3 },
    { get: (r) => r.patient?.prenom, mode: "text", weight: 3 },
    { get: (r) => r.patient?.numero_dossier, mode: "identifier", weight: 3 },
    { get: (r) => r.motif, mode: "text", weight: 2 },
    { get: (r) => r.type, mode: "text" },
    { get: (r) => r.sous_motif, mode: "text" },
  ], []);

  const liste = useMemo(() => {
    const base = source
      .filter((r) => r.date_rdv >= bornes.debut && r.date_rdv <= bornes.fin)
      .filter((r) => {
        if (sousMotif === "tous") return true;
        if (sousMotif === "sans") return !r.sous_motif;
        return r.sous_motif === sousMotif;
      });
    const searched = q.trim() ? searchAndScore(base, q, rdvFields).map((s) => s.row) : base;
    return searched.sort((a, b) => (a.date_rdv + (a.heure_rdv ?? "")).localeCompare(b.date_rdv + (b.heure_rdv ?? "")));
  }, [source, bornes, q, sousMotif, rdvFields]);


  const allChecked = liste.length > 0 && liste.every((r) => selected.has(r.id));
  const toggleAll = () => {
    if (allChecked) setSelected(new Set());
    else setSelected(new Set(liste.map((r) => r.id)));
  };
  const toggle = (id: string) => {
    const s = new Set(selected);
    if (s.has(id)) s.delete(id); else s.add(id);
    setSelected(s);
  };

  const exportPdfLigne = (r: Rdv) => {
    const ticket: RdvTicket = { id: r.id, date_rdv: r.date_rdv, heure_rdv: r.heure_rdv, motif: r.motif, type: r.type, patient: r.patient };
    telechargerTicketRdv(ticket);
  };
  const exportPdfSelection = () => {
    const tickets: RdvTicket[] = liste.filter((r) => selected.has(r.id)).map((r) => ({ id: r.id, date_rdv: r.date_rdv, heure_rdv: r.heure_rdv, motif: r.motif, type: r.type, patient: r.patient }));
    if (!tickets.length) return;
    telechargerPlancheTickets(tickets, `${bornes.debut}_${bornes.fin}`);
  };

  const annulerLigne = async (id: string) => {
    const { error } = await supabase.from("rendez_vous").update({ statut: "annule" }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Rendez-vous annulé"); onChange();
  };
  const annulerSelection = async () => {
    const ids = Array.from(selected);
    if (!ids.length) return;
    const { error } = await supabase.from("rendez_vous").update({ statut: "annule" }).in("id", ids);
    if (error) return toast.error(error.message);
    toast.success(`${ids.length} rendez-vous annulés`); setSelected(new Set()); setConfirmCancel(false); onChange();
  };
  const reprogrammerLigne = async () => {
    if (!rowReprog) return;
    const { error } = await supabase.from("rendez_vous").update({ date_rdv: rowReprog.date, statut: "reporte" }).eq("id", rowReprog.id);
    if (error) return toast.error(error.message);
    toast.success("Reprogrammé"); setRowReprog(null); onChange();
  };
  const reprogrammerSelection = async () => {
    const ids = Array.from(selected);
    if (!ids.length) return;
    const { error } = await supabase.from("rendez_vous").update({ date_rdv: reprogDate, statut: "reporte" }).in("id", ids);
    if (error) return toast.error(error.message);
    toast.success(`${ids.length} rendez-vous reprogrammés`); setSelected(new Set()); setReprogOpen(false); onChange();
  };

  return (
    <div className="rounded-lg border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4">
        <div className="flex items-center gap-3">
          <h2 className="font-semibold">Liste des rendez-vous</h2>
          <span className="text-xs text-muted-foreground">{liste.length} résultat{liste.length > 1 ? "s" : ""}</span>
          <WhatsAppBouton
            modele="rdv"
            titre="Rappeler les rendez-vous par WhatsApp"
            candidats={liste.filter((r) => r.statut !== "annule").map((r) => ({ patientId: r.patient_id, date: r.date_rdv, heure: r.heure_rdv, contexte: `RDV ${formatDate(r.date_rdv)}${r.heure_rdv ? " à " + r.heure_rdv.slice(0, 5) : ""}${r.motif ? " · " + r.motif : ""}` }))}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border bg-background p-0.5 text-xs">
            {(["jour", "semaine", "mois", "date", "intervalle"] as FiltreListe[]).map((f) => (
              <button key={f} onClick={() => setFiltre(f)} className={`rounded px-3 py-1 capitalize ${filtre === f ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>{f}</button>
            ))}
          </div>
          {filtre === "date" && (
            <input type="date" value={dateChoisie} onChange={(e) => setDateChoisie(e.target.value)} className="rounded-md border bg-background px-2 py-1 text-xs" />
          )}
          {filtre === "intervalle" && (
            <div className="flex items-center gap-1 text-xs">
              <span className="text-muted-foreground">Du</span>
              <input type="date" value={intervalleDebut} onChange={(e) => setIntervalleDebut(e.target.value)} className="rounded-md border bg-background px-2 py-1" />
              <span className="text-muted-foreground">au</span>
              <input type="date" value={intervalleFin} onChange={(e) => setIntervalleFin(e.target.value)} className="rounded-md border bg-background px-2 py-1" />
            </div>
          )}
          <SearchableSelect value={sousMotif} onChange={(e) => setSousMotif(e.target.value as typeof sousMotif)} className="rounded-md border bg-background px-2 py-1 text-xs" title="Filtrer par motif">
            <option value="tous">Motif : tous</option>
            <option value="suivi">Suivi</option>
            <option value="programmation">Programmation</option>
            <option value="au_besoin">Au besoin</option>
            <option value="sans">Sans motif</option>
          </SearchableSelect>
          <SmartSearch
            value={q}
            onSubmit={setQ}
            placeholder="Rechercher patient, n° dossier, motif…"
            containerClassName="w-56 space-y-1"
            className="w-full rounded-md border bg-background pl-7 pr-7 py-1 text-xs outline-none focus:border-ring focus:ring-2 focus:ring-ring"
          />

        </div>
      </div>


      {selected.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-primary/5 px-5 py-2">
          <span className="text-xs font-medium">{selected.size} sélectionné{selected.size > 1 ? "s" : ""}</span>
          <div className="flex flex-wrap gap-2">
            <button onClick={exportPdfSelection} className="inline-flex items-center gap-1 rounded border bg-background px-2 py-1 text-xs hover:bg-accent"><Ticket className="h-3 w-3" />Exporter ticket de caisse</button>
            <button onClick={() => setReprogOpen(true)} className="inline-flex items-center gap-1 rounded border bg-background px-2 py-1 text-xs hover:bg-accent"><CalendarPlus className="h-3 w-3" />Reprogrammer</button>
            <button onClick={() => setConfirmCancel(true)} className="inline-flex items-center gap-1 rounded border bg-background px-2 py-1 text-xs text-destructive hover:bg-destructive/10"><X className="h-3 w-3" />Annuler</button>
            <button onClick={() => setSelected(new Set())} className="rounded border bg-background px-2 py-1 text-xs hover:bg-accent">Désélectionner</button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th className="w-8 px-3 py-2 text-left"><input type="checkbox" checked={allChecked} onChange={toggleAll} /></th>
              <th className="px-3 py-2 text-left">Date</th>
              <th className="px-3 py-2 text-left">Heure</th>
              <th className="px-3 py-2 text-left">Patient</th>
              <th className="px-3 py-2 text-left">N° dossier</th>
              <th className="px-3 py-2 text-left">Type</th>
              <th className="px-3 py-2 text-left">Motif RDV</th>
              <th className="px-3 py-2 text-left">Motif</th>

              <th className="px-3 py-2 text-left">Statut</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {liste.length === 0 && (
              <tr><td colSpan={10} className="px-3 py-6 text-center text-xs text-muted-foreground">Aucun rendez-vous sur cette période.</td></tr>
            )}
            {liste.map((r) => (
              <tr key={r.id} className={`border-t ${r.statut === "annule" ? "opacity-50" : ""}`}>
                <td className="px-3 py-2"><input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)} /></td>
                <td className="px-3 py-2 whitespace-nowrap">{formatDate(r.date_rdv)}</td>
                <td className="px-3 py-2 font-mono text-xs">{r.heure_rdv?.slice(0, 5) ?? "—"}</td>
                <td className="px-3 py-2">{r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—"}</td>
                <td className="px-3 py-2 text-xs text-muted-foreground">{r.patient?.numero_dossier ?? ""}</td>
                <td className="px-3 py-2 text-xs">{r.type}</td>
                <td className="px-3 py-2 text-xs">{r.sous_motif ? (r.sous_motif === "au_besoin" ? "Au besoin" : r.sous_motif.charAt(0).toUpperCase() + r.sous_motif.slice(1)) : "—"}</td>
                <td className="px-3 py-2 text-xs">{r.motif ?? ""}</td>
                <td className="px-3 py-2"><RdvStatutBadge rdv={r} /></td>

                <td className="px-3 py-2">
                  <div className="flex flex-wrap justify-end gap-1">
                    <button onClick={() => exportPdfLigne(r)} title="Exporter PDF" className="rounded border px-1.5 py-0.5 text-xs hover:bg-accent"><Download className="h-3 w-3" /></button>
                    <button onClick={() => setRowReprog({ id: r.id, date: r.date_rdv })} title="Reprogrammer" className="rounded border px-1.5 py-0.5 text-xs hover:bg-accent"><CalendarPlus className="h-3 w-3" /></button>
                    {r.statut !== "annule" && (
                      <button onClick={() => annulerLigne(r.id)} title="Annuler" className="rounded border px-1.5 py-0.5 text-xs text-destructive hover:bg-destructive/10"><X className="h-3 w-3" /></button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Reprog ligne */}
      <Dialog open={!!rowReprog} onOpenChange={(o) => !o && setRowReprog(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Reprogrammer le rendez-vous</DialogTitle></DialogHeader>
          <label className="block"><span className="mb-1 block text-xs font-medium">Nouvelle date</span>
            <input type="date" value={rowReprog?.date ?? ""} onChange={(e) => setRowReprog(rowReprog ? { ...rowReprog, date: e.target.value } : null)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <DialogFooter>
            <button onClick={() => setRowReprog(null)} className="rounded-md border px-4 py-2 text-sm">Annuler</button>
            <button onClick={reprogrammerLigne} className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">Valider</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reprog groupée */}
      <Dialog open={reprogOpen} onOpenChange={setReprogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Reprogrammer {selected.size} rendez-vous</DialogTitle></DialogHeader>
          <label className="block"><span className="mb-1 block text-xs font-medium">Nouvelle date (appliquée à tous)</span>
            <input type="date" value={reprogDate} onChange={(e) => setReprogDate(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <DialogFooter>
            <button onClick={() => setReprogOpen(false)} className="rounded-md border px-4 py-2 text-sm">Annuler</button>
            <button onClick={reprogrammerSelection} className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">Valider</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm annulation groupée */}
      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Annuler {selected.size} rendez-vous ?</AlertDialogTitle>
            <AlertDialogDescription>Cette action passera tous les rendez-vous sélectionnés au statut « annulé ».</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Retour</AlertDialogCancel>
            <AlertDialogAction onClick={annulerSelection}>Confirmer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
