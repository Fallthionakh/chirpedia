import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/medical";
import { Plus, Scissors, Search, CalendarPlus, Download, Eye, Pencil, X, Check } from "lucide-react";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";

const interventionsSearch = z.object({
  tab: fallback(z.enum(["programme", "realisees"]), "programme").default("programme"),
  q: fallback(z.string(), "").default(""),
  debut: fallback(z.string(), "").default(""),
  fin: fallback(z.string(), "").default(""),
  statut: fallback(z.string(), "tous").default("tous"),
  type: fallback(z.string(), "").default(""),
  chir: fallback(z.string(), "").default(""),
  evo: fallback(z.string(), "tous").default("tous"),
});

export const Route = createFileRoute("/_authenticated/interventions/")({
  head: () => ({ meta: [{ title: "Interventions — CHIRPED" }] }),
  validateSearch: zodValidator(interventionsSearch),
  component: List,
});

function buildBackUrl(search: { tab: string; q: string; debut: string; fin: string; statut: string; type: string; chir: string; evo: string }) {
  const params = new URLSearchParams();
  Object.entries(search).forEach(([k, v]) => { if (v && v !== "tous") params.set(k, String(v)); });
  const qs = params.toString();
  return `/interventions${qs ? `?${qs}` : ""}`;
}

type Row = { id: string; date_operatoire: string; type_intervention: string | null; chirurgien: string | null; evolution: string | null; patient: { id: string; prenom: string; nom: string; numero_dossier: string; ancien_numero_dossier: string | null; telephone_parent: string | null } | null };

type Prog = {
  id: string; patient_id: string; date_prevue: string; heure_prevue: string | null;
  type_intervention: string; chirurgien: string | null; salle: string | null; statut: string; commentaire: string | null;
  numero_vpa: number | null; date_vpa: string | null; responsable_vpa: string | null; note: string | null;
  patient: { id: string; prenom: string; nom: string; numero_dossier: string; ancien_numero_dossier: string | null } | null;
};

function List() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/interventions" });
  const tab = search.tab;
  const q = search.q;
  const debut = search.debut;
  const fin = search.fin;
  const typeF = search.type;
  const chirF = search.chir;
  const evoF = search.evo;
  const setTab = (t: "programme" | "realisees") => navigate({ search: (s: typeof search) => ({ ...s, tab: t }) });
  const setQ = (v: string) => navigate({ search: (s: typeof search) => ({ ...s, q: v }) });
  const setDebut = (v: string) => navigate({ search: (s: typeof search) => ({ ...s, debut: v }) });
  const setFin = (v: string) => navigate({ search: (s: typeof search) => ({ ...s, fin: v }) });
  const setTypeF = (v: string) => navigate({ search: (s: typeof search) => ({ ...s, type: v }) });
  const setChirF = (v: string) => navigate({ search: (s: typeof search) => ({ ...s, chir: v }) });
  const setEvoF = (v: string) => navigate({ search: (s: typeof search) => ({ ...s, evo: v }) });
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [progDialog, setProgDialog] = useState(false);
  const [progEdit, setProgEdit] = useState<Prog | null>(null);
  const [reload, setReload] = useState(0);
  const backUrl = buildBackUrl(search);

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(async () => {
      let req = supabase.from("interventions")
        .select("id,date_operatoire,type_intervention,chirurgien,evolution,patient:patients!inner(id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent)")
        .order("date_operatoire", { ascending: false })
        .limit(500);
      if (debut) req = req.gte("date_operatoire", debut);
      if (fin) req = req.lte("date_operatoire", fin);
      if (typeF.trim()) req = req.ilike("type_intervention", `%${typeF.trim()}%`);
      if (chirF.trim()) req = req.ilike("chirurgien", `%${chirF.trim()}%`);
      if (evoF !== "tous") req = req.eq("evolution", evoF);
      const { data } = await req;
      let list = (data ?? []) as unknown as Row[];
      const term = q.trim().toLowerCase();
      if (term) list = list.filter((i) => i.patient && [i.patient.prenom, i.patient.nom, i.patient.numero_dossier, i.patient.ancien_numero_dossier, i.patient.telephone_parent].filter(Boolean).some((v) => v!.toLowerCase().includes(term)));
      setItems(list);
      setLoading(false);
    }, 200);
    return () => clearTimeout(t);
  }, [q, debut, fin, typeF, chirF, evoF]);

  const resetF = () => navigate({ search: (s: typeof search) => ({ ...s, debut: "", fin: "", type: "", chir: "", evo: "tous" }) });
  const hasF = !!debut || !!fin || !!typeF || !!chirF || evoF !== "tous";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Interventions chirurgicales</h1>
          <p className="text-sm text-muted-foreground">Programme opératoire et historique.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => { setProgEdit(null); setProgDialog(true); }} className="inline-flex items-center gap-2 rounded-md border bg-card px-4 py-2 text-sm font-medium hover:bg-accent"><CalendarPlus className="h-4 w-4" />Programmer</button>
          <Link to="/interventions/nouveau" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Nouvelle intervention</Link>
        </div>
      </div>

      <div className="flex gap-1 border-b">
        <button onClick={() => setTab("programme")} className={`border-b-2 px-4 py-2 text-sm font-medium ${tab === "programme" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>Programme opératoire</button>
        <button onClick={() => setTab("realisees")} className={`border-b-2 px-4 py-2 text-sm font-medium ${tab === "realisees" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>Interventions réalisées</button>
      </div>

      {tab === "programme" ? (
        <ProgrammeSection reload={reload} onReload={() => setReload((x) => x + 1)} onEdit={(p) => { setProgEdit(p); setProgDialog(true); }} />
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher patient (nom, prénom, n° dossier, téléphone)…" className="w-full rounded-md border bg-card py-2.5 pl-9 pr-3 text-sm" />
          </div>
          <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
            <label className="block"><span className="mb-1 block text-xs font-medium">Du</span><input type="date" value={debut} onChange={(e) => setDebut(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium">Au</span><input type="date" value={fin} onChange={(e) => setFin(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium">Type</span><input value={typeF} onChange={(e) => setTypeF(e.target.value)} placeholder="contient…" className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium">Chirurgien</span><input value={chirF} onChange={(e) => setChirF(e.target.value)} placeholder="contient…" className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium">Évolution</span>
              <select value={evoF} onChange={(e) => setEvoF(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm">
                <option value="tous">Toutes</option><option value="favorable">Favorable</option><option value="defavorable">Défavorable</option>
              </select>
            </label>
            {hasF && <button onClick={resetF} className="rounded-md border px-3 py-2 text-sm hover:bg-accent">Réinitialiser</button>}
          </div>
          <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Chirurgien</th><th className="px-4 py-3">Évolution</th></tr></thead>
              <tbody className="divide-y">
                {loading && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">Chargement…</td></tr>}
                {!loading && items.length === 0 && <tr><td colSpan={5} className="p-10 text-center text-muted-foreground"><Scissors className="mx-auto mb-2 h-6 w-6" />Aucune intervention.</td></tr>}
                {items.map((i) => {
                  const target = i.patient ? `/patients/${i.patient.id}?tab=interventions&intervention_id=${i.id}&back=${encodeURIComponent(backUrl)}` : "#";
                  return (
                    <tr key={i.id} className="cursor-pointer hover:bg-accent/40" onClick={() => i.patient && navigate({ to: "/patients/$id", params: { id: i.patient.id }, search: { tab: "interventions", intervention_id: i.id, back: backUrl } })}>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <a href={target} onClick={(e) => e.preventDefault()} className="font-medium text-primary hover:underline">{formatDate(i.date_operatoire)}</a>
                      </td>
                      <td className="px-4 py-3">{i.patient ? (<><span className="font-medium text-primary hover:underline">{i.patient.prenom} {i.patient.nom}</span><div className="text-xs font-mono text-muted-foreground">{i.patient.numero_dossier}{i.patient.ancien_numero_dossier && <span className="ml-2">· ancien : {i.patient.ancien_numero_dossier}</span>}</div></>) : "—"}</td>
                      <td className="px-4 py-3">{i.type_intervention ?? "—"}</td>
                      <td className="px-4 py-3 text-muted-foreground">{i.chirurgien ?? "—"}</td>
                      <td className="px-4 py-3">
                        {i.evolution === "favorable" && <span className="rounded-full bg-success/15 px-2 py-0.5 text-xs text-success">Favorable</span>}
                        {i.evolution === "defavorable" && <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-xs text-destructive">Défavorable</span>}
                        {!i.evolution && "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {progDialog && <ProgrammerDialog initial={progEdit} onClose={() => setProgDialog(false)} onSaved={() => { setProgDialog(false); setReload((x) => x + 1); }} />}
    </div>
  );
}

function ProgrammeSection({ reload, onReload, onEdit }: { reload: number; onReload: () => void; onEdit: (p: Prog) => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const in30 = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
  const [debut, setDebut] = useState(today);
  const [fin, setFin] = useState(in30);
  const [statutF, setStatutF] = useState<string>("tous");
  const [rows, setRows] = useState<Prog[]>([]);
  const [voir, setVoir] = useState<Prog | null>(null);

  useEffect(() => {
    (async () => {
      let req = supabase.from("programmation_interventions").select("id,patient_id,date_prevue,heure_prevue,type_intervention,chirurgien,salle,statut,commentaire,numero_vpa,date_vpa,responsable_vpa,note,patient:patients(id,prenom,nom,numero_dossier,ancien_numero_dossier)").gte("date_prevue", debut).lte("date_prevue", fin).order("date_prevue").order("heure_prevue");
      if (statutF !== "tous") req = req.eq("statut", statutF as "programme" | "annule" | "reporte" | "realise");
      const { data } = await req;
      setRows((data ?? []) as unknown as Prog[]);
    })();
  }, [debut, fin, statutF, reload]);

  const annuler = async (p: Prog) => {
    const motif = window.prompt("Motif d'annulation :", p.commentaire ?? "");
    if (motif === null) return;
    if (!motif.trim()) return toast.error("Motif requis");
    const note = `[Annulation] ${motif.trim()}${p.note ? `\n${p.note}` : ""}`;
    const { error } = await supabase.from("programmation_interventions").update({ statut: "annule", note }).eq("id", p.id);
    if (error) return toast.error(error.message);
    toast.success("Annulé"); onReload();
  };
  const marquerRealise = async (p: Prog) => {
    const motif = window.prompt("Motif / observation (marquer effectué) :", "");
    if (motif === null) return;
    if (!motif.trim()) return toast.error("Motif requis");
    const note = `[Effectué] ${motif.trim()}${p.note ? `\n${p.note}` : ""}`;
    const { error } = await supabase.from("programmation_interventions").update({ statut: "realise", note }).eq("id", p.id);
    if (error) return toast.error(error.message);
    toast.success("Marqué effectué"); onReload();
  };

  const computeStatut = (p: Prog) => {
    if (p.statut === "realise" || p.statut === "annule") return p.statut;
    const today = new Date().toISOString().slice(0, 10);
    if (p.date_prevue < today) return "en_retard";
    return p.statut;
  };

  const pdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(14); doc.text("Programme opératoire — CHIRPED", 14, 15);
    doc.setFontSize(10); doc.text(`Période : ${formatDate(debut)} → ${formatDate(fin)}`, 14, 22);
    autoTable(doc, {
      startY: 28,
      head: [["Date", "Heure", "Patient", "N° dossier", "Type", "Chirurgien", "Salle", "Statut"]],
      body: rows.map((r) => [formatDate(r.date_prevue), r.heure_prevue?.slice(0, 5) ?? "", r.patient ? `${r.patient.prenom} ${r.patient.nom}` : "—", r.patient?.numero_dossier ?? "", r.type_intervention, r.chirurgien ?? "", r.salle ?? "", r.statut]),
      styles: { fontSize: 9 }, headStyles: { fillColor: [30, 64, 175] },
    });
    doc.save(`programme_operatoire_${debut}_${fin}.pdf`);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4">
        <label className="block"><span className="mb-1 block text-xs font-medium">Du</span><input type="date" value={debut} onChange={(e) => setDebut(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Au</span><input type="date" value={fin} onChange={(e) => setFin(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" /></label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Statut</span>
          <select value={statutF} onChange={(e) => setStatutF(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="tous">Tous</option><option value="programme">Programmé</option><option value="reporte">Reporté</option><option value="annule">Annulé</option><option value="realise">Réalisé</option>
          </select>
        </label>
        <div className="ml-auto"><button onClick={pdf} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Download className="h-4 w-4" />Télécharger PDF</button></div>
      </div>
      <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Heure</th><th className="px-4 py-3">Patient</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Chirurgien</th><th className="px-4 py-3">Salle</th><th className="px-4 py-3">Statut</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
          <tbody className="divide-y">
            {rows.length === 0 && <tr><td colSpan={8} className="p-8 text-center text-muted-foreground">Aucune intervention programmée sur cette période.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className={`hover:bg-accent/40 ${r.statut === "annule" ? "opacity-50" : ""}`}>
                <td className="px-4 py-3 whitespace-nowrap">{formatDate(r.date_prevue)}</td>
                <td className="px-4 py-3 font-mono text-xs">{r.heure_prevue?.slice(0, 5) ?? "—"}</td>
                <td className="px-4 py-3">{r.patient ? (<><Link to="/patients/$id" params={{ id: r.patient.id }} className="font-medium text-primary hover:underline">{r.patient.prenom} {r.patient.nom}</Link><div className="text-xs font-mono text-muted-foreground">{r.patient.numero_dossier}{r.patient.ancien_numero_dossier && <span className="ml-2">· ancien : {r.patient.ancien_numero_dossier}</span>}</div></>) : "—"}</td>
                <td className="px-4 py-3">{r.type_intervention}</td>
                <td className="px-4 py-3 text-muted-foreground">{r.chirurgien ?? "—"}</td>
                <td className="px-4 py-3 text-muted-foreground">{r.salle ?? "—"}</td>
                <td className="px-4 py-3"><StatutBadge s={computeStatut(r)} /></td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <button onClick={() => setVoir(r)} title="Voir" className="rounded p-1 hover:bg-accent"><Eye className="h-4 w-4" /></button>
                    {r.statut !== "realise" && r.statut !== "annule" && <button onClick={() => onEdit(r)} title="Modifier" className="rounded p-1 hover:bg-accent"><Pencil className="h-4 w-4" /></button>}
                    {r.statut !== "realise" && r.statut !== "annule" && <button onClick={() => marquerRealise(r)} title="Marquer effectué" className="rounded p-1 hover:bg-accent text-success"><Check className="h-4 w-4" /></button>}
                    {r.statut !== "annule" && r.statut !== "realise" && <button onClick={() => annuler(r)} title="Annuler" className="rounded p-1 hover:bg-accent text-amber-600"><X className="h-4 w-4" /></button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {voir && (
        <Dialog open onOpenChange={(o) => !o && setVoir(null)}>
          <DialogContent>
            <DialogHeader><DialogTitle>Détail de la programmation</DialogTitle></DialogHeader>
            <div className="space-y-2 text-sm">
              <div><b>Patient :</b> {voir.patient?.prenom} {voir.patient?.nom} ({voir.patient?.numero_dossier})</div>
              <div><b>Date :</b> {formatDate(voir.date_prevue)} {voir.heure_prevue ? `à ${voir.heure_prevue.slice(0, 5)}` : ""}</div>
              <div><b>Type :</b> {voir.type_intervention}</div>
              <div><b>Chirurgien :</b> {voir.chirurgien ?? "—"}</div>
              <div><b>Salle :</b> {voir.salle ?? "—"}</div>
              <div><b>Statut :</b> <StatutBadge s={voir.statut} /></div>
              {(voir.numero_vpa != null || voir.date_vpa || voir.responsable_vpa) && (
                <div className="rounded-md bg-secondary/40 p-2">
                  <b>VPA :</b> N° {voir.numero_vpa ?? "—"} · {voir.date_vpa ? formatDate(voir.date_vpa) : "—"} · {voir.responsable_vpa ?? "—"}
                </div>
              )}
              {voir.commentaire && <div><b>Commentaire :</b> {voir.commentaire}</div>}
              {voir.note && <div><b>Note :</b> {voir.note}</div>}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function StatutBadge({ s }: { s: string }) {
  const map: Record<string, string> = {
    programme: "bg-primary/15 text-primary", reporte: "bg-amber-500/15 text-amber-700", annule: "bg-muted text-muted-foreground", realise: "bg-success/15 text-success", en_retard: "bg-destructive/15 text-destructive",
  };
  const labels: Record<string, string> = { programme: "Programmé", reporte: "Reporté", annule: "Annulé", realise: "Réalisé", en_retard: "En retard" };
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${map[s] ?? ""}`}>{labels[s] ?? s}</span>;
}

function ProgrammerDialog({ initial, onClose, onSaved }: { initial: Prog | null; onClose: () => void; onSaved: () => void }) {
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [date, setDate] = useState(initial?.date_prevue ?? new Date().toISOString().slice(0, 10));
  const [heure, setHeure] = useState(initial?.heure_prevue?.slice(0, 5) ?? "");
  const [type, setType] = useState(initial?.type_intervention ?? "");
  const [chirurgien, setChirurgien] = useState(initial?.chirurgien ?? "");
  const [salle, setSalle] = useState(initial?.salle ?? "");
  const [commentaire, setCommentaire] = useState(initial?.commentaire ?? "");
  const [numeroVpa, setNumeroVpa] = useState<string>(initial?.numero_vpa != null ? String(initial.numero_vpa) : "");
  const [dateVpa, setDateVpa] = useState(initial?.date_vpa ?? "");
  const [responsableVpa, setResponsableVpa] = useState(initial?.responsable_vpa ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [types, setTypes] = useState<string[]>([]);
  const [typeOpen, setTypeOpen] = useState(false);
  const [typeQ, setTypeQ] = useState("");
  const [saving, setSaving] = useState(false);
  const typeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("types_interventions").select("nom").order("nom");
      setTypes((data ?? []).map((d) => d.nom));
    })();
    if (initial) {
      (async () => {
        const { data } = await supabase.from("patients").select("id,prenom,nom,numero_dossier,ancien_numero_dossier,telephone_parent").eq("id", initial.patient_id).maybeSingle();
        if (data) setPatient(data as PickedPatient);
      })();
    }
  }, [initial]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (typeRef.current && !typeRef.current.contains(e.target as Node)) setTypeOpen(false); };
    document.addEventListener("mousedown", onDoc); return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const filteredTypes = useMemo(() => {
    const q = typeQ.trim().toLowerCase();
    return q ? types.filter((t) => t.toLowerCase().includes(q)) : types;
  }, [types, typeQ]);
  const canAddType = typeQ.trim() && !types.some((t) => t.toLowerCase() === typeQ.trim().toLowerCase());

  const ajouterType = async () => {
    const nom = typeQ.trim(); if (!nom) return;
    const { error } = await supabase.from("types_interventions").insert({ nom });
    if (error) return toast.error(error.message);
    setTypes((t) => [...t, nom].sort()); setType(nom); setTypeQ(""); setTypeOpen(false);
  };

  const save = async () => {
    if (!patient) return toast.error("Sélectionnez un patient");
    if (!type.trim()) return toast.error("Indiquez le type d'intervention");
    setSaving(true);
    const payload = {
      patient_id: patient.id, date_prevue: date, heure_prevue: heure || null,
      type_intervention: type.trim(), chirurgien: chirurgien || null, salle: salle || null,
      commentaire: commentaire || null,
      numero_vpa: numeroVpa.trim() ? Number(numeroVpa) : null,
      date_vpa: dateVpa || null,
      responsable_vpa: responsableVpa.trim() || null,
      note: note.trim() || null,
    };
    let error;
    if (initial) ({ error } = await supabase.from("programmation_interventions").update(payload).eq("id", initial.id));
    else {
      const { data: u } = await supabase.auth.getUser();
      ({ error } = await supabase.from("programmation_interventions").insert({ ...payload, created_by: u.user?.id }));
    }
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(initial ? "Modifié" : "Programmé"); onSaved();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>{initial ? "Modifier la programmation" : "Programmer une intervention"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <PatientPicker value={patient} onChange={setPatient} />
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="mb-1 block text-xs font-medium">Date *</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium">Heure</span><input type="time" value={heure} onChange={(e) => setHeure(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          </div>
          <div ref={typeRef}>
            <span className="mb-1 block text-xs font-medium">Type d'intervention *</span>
            <div className="rounded-md border bg-background">
              <input value={type ? type : typeQ} onChange={(e) => { setType(""); setTypeQ(e.target.value); setTypeOpen(true); }} onFocus={() => setTypeOpen(true)} placeholder="Sélectionner ou saisir…" className="w-full bg-transparent px-3 py-2 text-sm outline-none" />
              {typeOpen && (
                <div className="max-h-48 overflow-y-auto border-t">
                  {filteredTypes.map((t) => (<button type="button" key={t} onClick={() => { setType(t); setTypeQ(""); setTypeOpen(false); }} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-accent">{t}</button>))}
                  {filteredTypes.length === 0 && !canAddType && <div className="px-3 py-2 text-xs text-muted-foreground">Aucun résultat.</div>}
                  {canAddType && <button type="button" onClick={ajouterType} className="block w-full px-3 py-2 text-left text-sm text-primary hover:bg-accent">+ Ajouter « {typeQ.trim()} »</button>}
                </div>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="mb-1 block text-xs font-medium">Chirurgien</span><input value={chirurgien} onChange={(e) => setChirurgien(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium">Salle</span><input value={salle} onChange={(e) => setSalle(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          </div>
          <div className="rounded-md border bg-secondary/30 p-3">
            <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Visite pré-anesthésique (VPA)</div>
            <div className="grid grid-cols-3 gap-3">
              <label className="block"><span className="mb-1 block text-xs font-medium">N° VPA</span><input type="number" min={0} value={numeroVpa} onChange={(e) => setNumeroVpa(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
              <label className="block"><span className="mb-1 block text-xs font-medium">Date VPA</span><input type="date" value={dateVpa} onChange={(e) => setDateVpa(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
              <label className="block"><span className="mb-1 block text-xs font-medium">Responsable VPA</span><input value={responsableVpa} onChange={(e) => setResponsableVpa(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
            </div>
          </div>
          <label className="block"><span className="mb-1 block text-xs font-medium">Commentaire</span><textarea value={commentaire} onChange={(e) => setCommentaire(e.target.value)} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          <label className="block"><span className="mb-1 block text-xs font-medium">Note</span><textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
        </div>
        <DialogFooter>
          <button onClick={onClose} className="rounded-md border px-4 py-2 text-sm">Annuler</button>
          <button onClick={save} disabled={saving} className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-60">{saving ? "…" : initial ? "Enregistrer" : "Programmer"}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
