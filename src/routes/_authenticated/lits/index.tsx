import { SearchableSelect } from "@/components/SearchableSelect";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { BedDouble, Plus, Pencil, Trash2, X, Power, ArrowRightLeft, ClipboardList, AlertTriangle, Sparkles, Wrench, CalendarDays, CheckCircle2, UserPlus } from "lucide-react";
import { PatientPicker, type PickedPatient } from "@/components/PatientPicker";
import { SmartSearch } from "@/components/SmartSearch";
import { bestScoreIndex, searchAndScore, type FieldSpec } from "@/lib/smart-search";
import { formatDate } from "@/lib/medical";
import { sortBedsByOccupancy } from "@/lib/bed-order";
import { BED_DENIED_MESSAGE, bedWriteApplied } from "@/lib/bed-access";
import { ConsignesDialog, fetchConsigneSummaries, type ConsigneSummary } from "@/components/ConsignesDialog";

function initials(prenom: string, nom: string) {
  return `${prenom.charAt(0)}${nom.charAt(0)}`.toUpperCase();
}

export const Route = createFileRoute("/_authenticated/lits/")({
  head: () => ({ meta: [
    { title: "Lits et actions de soins — CHIRPEDIA" },
    { name: "description", content: "Occupation des lits et suivi des consignes de soins des patients." },
    { property: "og:title", content: "Lits et actions de soins — CHIRPEDIA" },
    { property: "og:description", content: "Occupation des lits et suivi des consignes de soins des patients." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: LitsPage,
});

type Bed = { id: string; service: string; room: string | null; label: string; status: string; notes: string | null };
type OccRow = { id: string; lit: string | null; service: string | null; date_entree: string; patient: { id: string; prenom: string; nom: string; numero_dossier: string } | null };

function dureeSejour(dateEntree: string): { label: string; jours: number } {
  const entree = new Date(dateEntree).getTime();
  const now = Date.now();
  const jours = Math.max(1, Math.floor((now - entree) / 86400000) + 1);
  return { label: `${jours} j`, jours };
}

function LitsPage() {
  const [beds, setBeds] = useState<Bed[]>([]);
  const [occ, setOcc] = useState<OccRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [serviceFilter, setServiceFilter] = useState<string>("");
  const [editing, setEditing] = useState<Bed | null>(null);
  const [creating, setCreating] = useState(false);
  const [viewingHospId, setViewingHospId] = useState<string | null>(null);
  const [transferring, setTransferring] = useState<OccRow | null>(null);
  const [admitBed, setAdmitBed] = useState<Bed | null>(null);
  const [consigneFor, setConsigneFor] = useState<OccRow | null>(null);
  const [consigneTab, setConsigneTab] = useState<"actives" | "historique">("actives");
  const [summaries, setSummaries] = useState<Map<string, ConsigneSummary>>(new Map());
  const [reload, setReload] = useState(0);
  const [consigneReload, setConsigneReload] = useState(0);
  // Gestion des lits (créer, modifier, hors service, supprimer) : même règle que la base.
  const [canManage, setCanManage] = useState(false);

  useEffect(() => {
    void supabase.rpc("can_manage_beds").then(({ data }) => setCanManage(data === true));
  }, []);

  useEffect(() => {
    setLoading(true);
    (async () => {
      const [{ data: b }, { data: h }] = await Promise.all([
        supabase.from("beds").select("id,service,room,label,status,notes").order("service").order("label"),
        supabase.from("hospitalisations").select("id,lit,service,date_entree,patient:patients(id,prenom,nom,numero_dossier)").is("date_sortie", null).is("deleted_at", null).neq("hospitalization_status", "cloturee").not("lit", "is", null).neq("lit", "").not("service", "is", null).neq("service", ""),
      ]);
      setBeds((b ?? []) as Bed[]);
      setOcc((h ?? []) as unknown as OccRow[]);
      setLoading(false);
    })();
  }, [reload]);

  useEffect(() => {
    if (occ.length === 0) { setSummaries(new Map()); return; }
    void fetchConsigneSummaries(occ.map((o) => o.id)).then(setSummaries);
  }, [occ, consigneReload]);

  const services = useMemo(() => Array.from(new Set(beds.map((b) => b.service))).sort(), [beds]);
  const occMap = useMemo(() => {
    const m = new Map<string, OccRow>();
    occ.forEach((h) => { if (h.lit && h.service) m.set(`${h.service}::${h.lit}`, h); });
    return m;
  }, [occ]);

  const bedFields: FieldSpec<Bed>[] = useMemo(() => [
    { get: (b) => b.service, mode: "text", weight: 2 },
    { get: (b) => b.room, mode: "identifier" },
    { get: (b) => b.label, mode: "identifier", weight: 2 },
    { get: (b) => b.notes, mode: "text" },
    { get: (b) => { const o = occMap.get(`${b.service}::${b.label}`); return o?.patient ? `${o.patient.prenom} ${o.patient.nom}` : ""; }, mode: "text", weight: 3 },
    { get: (b) => { const o = occMap.get(`${b.service}::${b.label}`); return o?.patient?.numero_dossier ?? ""; }, mode: "identifier", weight: 2 },
  ], [occMap]);

  const filtered = useMemo(() => {
    const base = beds.filter((b) => !serviceFilter || b.service === serviceFilter);
    if (!q.trim()) return base;
    return searchAndScore(base, q, bedFields).map((s) => s.row);
  }, [beds, serviceFilter, q, bedFields]);

  // Lit le plus pertinent de la recherche (score strictement le plus élevé).
  const bestMatchId = useMemo(() => {
    if (!q.trim()) return null;
    const base = beds.filter((b) => !serviceFilter || b.service === serviceFilter);
    const scored = searchAndScore(base, q, bedFields);
    const idx = bestScoreIndex(scored);
    return idx >= 0 ? scored[idx].row.id : null;
  }, [beds, serviceFilter, q, bedFields]);

  // Lits occupés en haut, puis libres, puis hors service (ordre d'origine conservé sinon).
  const grouped = useMemo(() => {
    const m = new Map<string, Bed[]>();
    filtered.forEach((b) => { if (!m.has(b.service)) m.set(b.service, []); m.get(b.service)!.push(b); });
    return Array.from(m.entries()).map(
      ([service, list]) => [service, sortBedsByOccupancy(list, (b) => occMap.has(`${b.service}::${b.label}`))] as const,
    );
  }, [filtered, occMap]);

  const stats = (list: Bed[]) => {
    const total = list.length;
    const actifs = list.filter((b) => b.status === "actif");
    const occupes = actifs.filter((b) => occMap.has(`${b.service}::${b.label}`)).length;
    const libres = actifs.length - occupes;
    const hs = total - actifs.length;
    return { total, occupes, libres, hs };
  };

  const remove = async (b: Bed) => {
    if (!confirm(`Supprimer le lit ${b.label} (${b.service}) ?`)) return;
    const { data, error } = await supabase.from("beds").delete().eq("id", b.id).select("id");
    if (error) return toast.error(error.message);
    if (!bedWriteApplied(data)) return toast.error(BED_DENIED_MESSAGE);
    toast.success("Lit supprimé"); setReload((x) => x + 1);
  };
  const toggle = async (b: Bed) => {
    const next = b.status === "actif" ? "hors_service" : "actif";
    const { data, error } = await supabase.from("beds").update({ status: next }).eq("id", b.id).select("id");
    if (error) return toast.error(error.message);
    if (!bedWriteApplied(data)) return toast.error(BED_DENIED_MESSAGE);
    toast.success(next === "actif" ? "Lit réactivé" : "Lit mis hors service"); setReload((x) => x + 1);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Gestion des lits</h1>
          <p className="text-sm text-muted-foreground">Occupation en temps réel par service.</p>
        </div>
        {canManage && <button onClick={() => setCreating(true)} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus className="h-4 w-4" />Nouveau lit</button>}
      </div>

      <div className="flex flex-wrap gap-3">
        <SmartSearch
          value={q}
          onSubmit={setQ}
          placeholder="Rechercher lit, chambre, patient, n° dossier…"
          loading={loading}
          resultsCount={q.trim() ? filtered.length : undefined}
          containerClassName="flex-1 min-w-[240px] space-y-1.5"
        />

        <SearchableSelect value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value)} className="rounded-md border bg-card px-3 py-2 text-sm">
          <option value="">Tous services</option>
          {services.map((s) => <option key={s} value={s}>{s}</option>)}
        </SearchableSelect>
      </div>

      {!loading && beds.length > 0 && (() => {
        const total = beds.length;
        const actifs = beds.filter((b) => b.status === "actif");
        const occupes = actifs.filter((b) => occMap.has(`${b.service}::${b.label}`)).length;
        const libres = actifs.length - occupes;
        const hs = total - actifs.length;
        const taux = actifs.length > 0 ? Math.round((occupes / actifs.length) * 100) : 0;
        const hospitalises = occ
          .filter((o) => o.patient)
          .sort((a, b) => (a.service ?? "").localeCompare(b.service ?? "") || (a.lit ?? "").localeCompare(b.lit ?? ""));
        return (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Stat label="Total" value={total} />
              <Stat label="Libres" value={libres} tone="success" />
              <Stat label="Occupés" value={occupes} tone="destructive" />
              <Stat label="Hors service" value={hs} tone="muted" />
              <Stat label="Taux d'occupation" value={`${taux}%`} tone="primary" />
            </div>
            <div className="rounded-lg border bg-card shadow-sm">
              <div className="border-b px-5 py-3 font-semibold">Patients actuellement hospitalisés ({hospitalises.length})</div>
              {hospitalises.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted-foreground">Aucun patient hospitalisé.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2 text-left">Patient</th>
                        <th className="px-4 py-2 text-left">N° dossier</th>
                        <th className="px-4 py-2 text-left">Service</th>
                        <th className="px-4 py-2 text-left">Lit</th>
                        <th className="px-4 py-2 text-left">Entrée</th>
                        <th className="px-4 py-2 text-left">Durée</th>
                        <th className="px-4 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {hospitalises.map((o) => {
                        const d = dureeSejour(o.date_entree);
                        return (
                          <tr key={o.id} className="border-t">
                            <td className="px-4 py-2"><Link to="/patients/$id" params={{ id: o.patient!.id }} className="font-medium text-primary hover:underline">{o.patient!.prenom} {o.patient!.nom}</Link></td>
                            <td className="px-4 py-2 text-muted-foreground">{o.patient!.numero_dossier}</td>
                            <td className="px-4 py-2">{o.service ?? "—"}</td>
                            <td className="px-4 py-2">{o.lit ?? "—"}</td>
                            <td className="px-4 py-2 text-muted-foreground">{formatDate(o.date_entree)}</td>
                            <td className="px-4 py-2"><span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${d.jours > 7 ? "bg-warning/15 text-warning" : "bg-muted text-muted-foreground"}`}>{d.label}</span></td>
                            <td className="px-4 py-2 text-right"><Link to="/hospitalisations/$id" params={{ id: o.id }} className="text-[12px] text-primary hover:underline">Voir →</Link></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {loading && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {!loading && beds.length === 0 && (
        <div className="rounded-lg border bg-card p-10 text-center">
          <BedDouble className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Aucun lit défini. Cliquez sur « Nouveau lit » pour commencer.</p>
        </div>
      )}

      <div className="space-y-5">
        {grouped.map(([service, list]) => {
          const s = stats(list);
          return (
            <div key={service} className="rounded-lg border bg-card shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3">
                <h2 className="font-semibold">{service}</h2>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-secondary px-2 py-0.5">Total {s.total}</span>
                  <span className="rounded-full bg-success/15 px-2 py-0.5 text-success">Libres {s.libres}</span>
                  <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-destructive">Occupés {s.occupes}</span>
                  {s.hs > 0 && <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">Hors service {s.hs}</span>}
                </div>
              </div>
              <div className="grid gap-3 p-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {list.map((b) => {
                  const o = occMap.get(`${b.service}::${b.label}`);
                  const hs = b.status !== "actif";
                  const sum = o ? summaries.get(o.id) : undefined;
                  const alerte = (sum?.urgentes ?? 0) > 0 || (sum?.enRetard ?? 0) > 0;
                  const d = o ? dureeSejour(o.date_entree) : null;
                  return (
                    <div
                      key={b.id}
                      className={`group relative flex flex-col overflow-hidden rounded-xl border shadow-sm transition duration-200 ${
                        hs
                          ? "border-border bg-muted/40 opacity-75"
                          : o
                            ? "border-destructive/30 bg-gradient-to-br from-destructive/5 to-card hover:-translate-y-0.5 hover:shadow-lg"
                            : "border-success/40 bg-gradient-to-br from-success/10 to-card hover:-translate-y-0.5 hover:shadow-lg"
                      } ${o ? "cursor-pointer" : ""} ${b.id === bestMatchId ? "ring-2 ring-primary ring-offset-2 ring-offset-card font-semibold" : ""}`}
                      onClick={o ? (e) => { if ((e.target as HTMLElement).closest("button")) return; setViewingHospId(o.id); } : undefined}
                      role={o ? "button" : undefined}
                      title={o ? "Voir les infos de l'hospitalisation" : undefined}
                    >
                      <span className={`absolute inset-y-0 left-0 w-1 ${hs ? "bg-muted-foreground/40" : o ? (alerte ? "bg-destructive" : "bg-destructive/50") : "bg-success"}`} />
                      <div className="flex flex-1 flex-col gap-2.5 p-3 pl-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-sm font-semibold">
                              <BedDouble className="h-4 w-4 shrink-0 text-muted-foreground" />
                              Lit {b.label}
                            </div>
                            {b.room && <div className="mt-0.5 text-[11px] text-muted-foreground">Chambre {b.room}</div>}
                          </div>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${hs ? "bg-muted text-muted-foreground" : o ? "bg-destructive/15 text-destructive" : "bg-success/15 text-success"}`}>
                            {hs ? "Hors service" : o ? "Occupé" : "Libre"}
                          </span>
                        </div>

                        {o && o.patient && d && (
                          <div className="flex items-start gap-2.5">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                              {initials(o.patient.prenom, o.patient.nom)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium text-primary">{o.patient.prenom} {o.patient.nom}</div>
                              <div className="truncate text-[11px] text-muted-foreground">{o.patient.numero_dossier}</div>
                              <div className="mt-1 flex flex-wrap gap-1">
                                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                                  <CalendarDays className="h-3 w-3" />{formatDate(o.date_entree)}
                                </span>
                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${d.jours > 7 ? "bg-warning/15 text-warning" : "bg-muted text-muted-foreground"}`}>
                                  Séjour {d.label}
                                </span>
                              </div>
                            </div>
                          </div>
                        )}

                        {!o && !hs && (
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5 rounded-lg bg-success/10 px-2.5 py-2 text-[11px] font-medium text-success">
                              <Sparkles className="h-3.5 w-3.5" />
                              Prêt à accueillir un patient
                            </div>
                            <button
                              onClick={(e) => { e.stopPropagation(); setAdmitBed(b); }}
                              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-success px-2.5 py-2 text-[11px] font-semibold text-success-foreground transition hover:opacity-90"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              Accueil
                            </button>
                          </div>
                        )}
                        {hs && (
                          <div className="flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-2 text-[11px] font-medium text-muted-foreground">
                            <Wrench className="h-3.5 w-3.5" />
                            Indisponible — maintenance
                          </div>
                        )}

                        {b.notes && <div className="text-[11px] italic text-muted-foreground">{b.notes}</div>}

                        {o && (
                          <div className="grid grid-cols-3 gap-1">
                            <button
                              onClick={(e) => { e.stopPropagation(); setConsigneTab("actives"); setConsigneFor(o); }}
                              title="Actions à réaliser"
                              className={`flex flex-col items-center gap-0.5 rounded-lg border px-1 py-1.5 text-[10px] font-semibold transition ${
                                (sum?.total ?? 0) > 0
                                  ? "border-warning/40 bg-warning/10 text-warning hover:bg-warning/20"
                                  : "border-dashed text-muted-foreground hover:bg-accent"
                              }`}
                            >
                              <ClipboardList className="h-3.5 w-3.5" />
                              <span>{sum?.total ?? 0} à faire</span>
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); setConsigneTab("actives"); setConsigneFor(o); }}
                              title="Actions en retard"
                              className={`flex flex-col items-center gap-0.5 rounded-lg border px-1 py-1.5 text-[10px] font-semibold transition ${
                                (sum?.enRetard ?? 0) > 0
                                  ? "border-destructive/50 bg-destructive/15 text-destructive hover:bg-destructive/25 animate-pulse"
                                  : "border-dashed text-muted-foreground hover:bg-accent"
                              }`}
                            >
                              <AlertTriangle className="h-3.5 w-3.5" />
                              <span>{sum?.enRetard ?? 0} en retard</span>
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); setConsigneTab("historique"); setConsigneFor(o); }}
                              title="Soins réalisés · historique"
                              className={`flex flex-col items-center gap-0.5 rounded-lg border px-1 py-1.5 text-[10px] font-semibold transition ${
                                (sum?.faites ?? 0) > 0
                                  ? "border-success/40 bg-success/10 text-success hover:bg-success/20"
                                  : "border-dashed text-muted-foreground hover:bg-accent"
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{sum?.faites ?? 0} fait{(sum?.faites ?? 0) > 1 ? "s" : ""}</span>
                            </button>
                          </div>
                        )}

                        <div className={`mt-auto flex flex-wrap gap-1 pt-1 transition ${o ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"}`} onClick={(e) => e.stopPropagation()}>
                          {canManage && <button onClick={() => setEditing(b)} className="rounded-lg border px-2 py-1 text-[11px] hover:bg-accent" title="Modifier le lit"><Pencil className="h-3 w-3" /></button>}
                          {o && <button onClick={() => setTransferring(o)} className="rounded-lg border px-2 py-1 text-[11px] hover:bg-accent" title="Changer de lit"><ArrowRightLeft className="h-3 w-3" /></button>}
                          {canManage && <button onClick={() => toggle(b)} className="rounded-lg border px-2 py-1 text-[11px] hover:bg-accent" title={hs ? "Réactiver" : "Mettre hors service"}><Power className="h-3 w-3" /></button>}
                          {canManage && <button onClick={() => remove(b)} disabled={!!o} className="rounded-lg border px-2 py-1 text-[11px] text-destructive hover:bg-destructive/10 disabled:opacity-40" title={o ? "Lit occupé" : "Supprimer"}><Trash2 className="h-3 w-3" /></button>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {(creating || editing) && (
        <BedDialog bed={editing} onClose={() => { setCreating(false); setEditing(null); }} onSaved={() => { setCreating(false); setEditing(null); setReload((x) => x + 1); }} services={services} />
      )}
      {viewingHospId && <HospInfoDialog id={viewingHospId} onClose={() => setViewingHospId(null)} onTransfer={(occ) => { setViewingHospId(null); setTransferring(occ); }} onEditBed={(bed) => { setViewingHospId(null); setEditing(bed); }} canManage={canManage} beds={beds} />}
      {transferring && <TransferBedDialog hosp={transferring} onClose={() => setTransferring(null)} onSaved={() => { setTransferring(null); setReload((x) => x + 1); }} />}
      {admitBed && <AdmitDialog bed={admitBed} onClose={() => setAdmitBed(null)} onSaved={() => { setAdmitBed(null); setReload((x) => x + 1); }} />}
      {consigneFor && consigneFor.patient && (
        <ConsignesDialog
          patientId={consigneFor.patient.id}
          hospitalisationId={consigneFor.id}
          patientLabel={`${consigneFor.patient.prenom} ${consigneFor.patient.nom} · ${consigneFor.patient.numero_dossier}`}
          initialTab={consigneTab}
          bedLabel={consigneFor.lit}
          service={consigneFor.service}
          onClose={() => setConsigneFor(null)}
          onChanged={() => setConsigneReload((x) => x + 1)}
        />
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: "success" | "destructive" | "muted" | "primary" }) {
  const toneCls = tone === "success" ? "text-success" : tone === "destructive" ? "text-destructive" : tone === "primary" ? "text-primary" : tone === "muted" ? "text-muted-foreground" : "";
  return (
    <div className="rounded-lg border bg-card p-4 shadow-sm">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${toneCls}`}>{value}</div>
    </div>
  );
}

function BedDialog({ bed, onClose, onSaved, services }: { bed: Bed | null; onClose: () => void; onSaved: () => void; services: string[] }) {
  const [f, setF] = useState({ service: bed?.service ?? "", room: bed?.room ?? "", label: bed?.label ?? "", status: bed?.status ?? "actif", notes: bed?.notes ?? "" });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!f.service.trim() || !f.label.trim()) return toast.error("Unité et identifiant du lit requis");
    setSaving(true);
    const { data: u } = await supabase.auth.getUser();
    const payload = { service: f.service.trim(), room: f.room.trim() || null, label: f.label.trim(), status: f.status, notes: f.notes.trim() || null };
    const { data, error } = bed
      ? await supabase.from("beds").update(payload).eq("id", bed.id).select("id")
      : await supabase.from("beds").insert({ ...payload, created_by: u.user?.id }).select("id");
    setSaving(false);
    if (error) return toast.error(error.code === "42501" ? BED_DENIED_MESSAGE : error.message);
    if (!bedWriteApplied(data)) return toast.error(BED_DENIED_MESSAGE);
    toast.success(bed ? "Lit modifié" : "Lit créé"); onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-lg bg-card p-5 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold">{bed ? "Modifier le lit" : "Nouveau lit"}</h3>
          <button onClick={onClose} className="rounded p-1 hover:bg-accent"><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium">Unité *</span>
            <input list="services-list" value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            <datalist id="services-list">{services.map((s) => <option key={s} value={s} />)}</datalist>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="mb-1 block text-xs font-medium">Chambre</span><input value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
            <label className="block"><span className="mb-1 block text-xs font-medium">Lit *</span><input value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="ex. A, 1, 12B" className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium">Statut</span>
            <SearchableSelect value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
              <option value="actif">Actif</option>
              <option value="hors_service">Hors service</option>
            </SearchableSelect>
          </label>
          <label className="block"><span className="mb-1 block text-xs font-medium">Notes</span><textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" /></label>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-md border px-4 py-2 text-sm">Annuler</button>
          <button onClick={save} disabled={saving} className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-60">{saving ? "…" : "Enregistrer"}</button>
        </div>
      </div>
    </div>
  );
}

type HospFull = {
  id: string; date_entree: string; date_sortie: string | null; service: string | null; lit: string | null;
  motif: string | null; diagnostic_entree: string | null; diagnostic_sortie: string | null; observations: string | null;
  devenir: string | null; devenir_commentaire: string | null;
  patient: { id: string; prenom: string; nom: string; numero_dossier: string; telephone_parent: string | null } | null;
};

function HospInfoDialog({ id, onClose, onTransfer, onEditBed, canManage, beds }: { id: string; onClose: () => void; onTransfer: (occ: OccRow) => void; onEditBed: (bed: Bed) => void; canManage: boolean; beds: Bed[] }) {
  const [h, setH] = useState<HospFull | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("hospitalisations")
        .select("id,date_entree,date_sortie,service,lit,motif,diagnostic_entree,diagnostic_sortie,observations,devenir,devenir_commentaire,patient:patients(id,prenom,nom,numero_dossier,telephone_parent)")
        .eq("id", id).maybeSingle();
      setH((data ?? null) as unknown as HospFull | null);
      setLoading(false);
    })();
  }, [id]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-xl rounded-lg bg-card p-5 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold">Hospitalisation en cours</h3>
          <button onClick={onClose} className="rounded p-1 hover:bg-accent"><X className="h-4 w-4" /></button>
        </div>
        {loading && <p className="text-sm text-muted-foreground">Chargement…</p>}
        {!loading && !h && <p className="text-sm text-muted-foreground">Introuvable.</p>}
        {h && (
          <div className="space-y-3 text-sm">
            {h.patient && (
              <div className="rounded-md border bg-muted/30 p-3">
                <div className="font-semibold text-base">{h.patient.prenom} {h.patient.nom}</div>
                <div className="text-xs text-muted-foreground">N° dossier {h.patient.numero_dossier}{h.patient.telephone_parent ? ` · ${h.patient.telephone_parent}` : ""}</div>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Info label="Service" value={h.service} />
              <Info label="Lit" value={h.lit} />
              <Info label="Date d'entrée" value={formatDate(h.date_entree)} />
              <Info label="Date de sortie" value={h.date_sortie ? formatDate(h.date_sortie) : "—"} />
            </div>
            <Info label="Motif" value={h.motif} block />
            <Info label="Diagnostic d'entrée" value={h.diagnostic_entree} block />
            {h.diagnostic_sortie && <Info label="Diagnostic de sortie" value={h.diagnostic_sortie} block />}
            {h.observations && <Info label="Observations" value={h.observations} block />}
            {h.devenir && <Info label="Devenir" value={`${h.devenir}${h.devenir_commentaire ? ` — ${h.devenir_commentaire}` : ""}`} block />}
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {canManage && h.service && h.lit && (() => {
                const currentBed = beds.find((b) => b.service === h.service && b.label === h.lit);
                return currentBed ? (
                  <button onClick={() => onEditBed(currentBed)} className="rounded-md border px-3 py-1.5 text-xs hover:bg-accent inline-flex items-center gap-1"><Pencil className="h-3 w-3" />Modifier le lit</button>
                ) : null;
              })()}
              <button
                onClick={() => onTransfer({ id: h.id, lit: h.lit, service: h.service, date_entree: h.date_entree, patient: h.patient })}
                className="rounded-md border px-3 py-1.5 text-xs hover:bg-accent inline-flex items-center gap-1"
              ><ArrowRightLeft className="h-3 w-3" />Changer de lit</button>
              {h.patient && <Link to="/patients/$id" params={{ id: h.patient.id }} className="rounded-md border px-3 py-1.5 text-xs hover:bg-accent">Dossier patient</Link>}
              <Link to="/hospitalisations/$id" params={{ id: h.id }} className="rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground hover:bg-primary/90">Ouvrir l'hospitalisation</Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Info({ label, value, block }: { label: string; value: string | null; block?: boolean }) {
  if (!value) return <div><div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div><div className="text-muted-foreground">—</div></div>;
  return (
    <div className={block ? "col-span-2" : ""}>
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="whitespace-pre-wrap">{value}</div>
    </div>
  );
}

function TransferBedDialog({ hosp, onClose, onSaved }: { hosp: OccRow; onClose: () => void; onSaved: () => void }) {
  const [beds, setBeds] = useState<Bed[]>([]);
  const [occupied, setOccupied] = useState<Set<string>>(new Set());
  const [service, setService] = useState(hosp.service ?? "");
  const [lit, setLit] = useState("");
  const [motif, setMotif] = useState("");
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      const [{ data: bs }, { data: hs }] = await Promise.all([
        supabase.from("beds").select("id,service,room,label,status,notes").eq("status", "actif").order("service").order("label"),
        supabase.from("hospitalisations").select("id,lit,service").is("date_sortie", null).is("deleted_at", null).neq("hospitalization_status", "cloturee"),
      ]);
      setBeds((bs ?? []) as Bed[]);
      const occ = new Set<string>();
      ((hs ?? []) as { id: string; lit: string | null; service: string | null }[])
        .filter((h) => h.id !== hosp.id && h.lit && h.service)
        .forEach((h) => occ.add(`${h.service}::${h.lit}`));
      setOccupied(occ);
      setLoaded(true);
    })();
  }, [hosp.id]);

  const services = useMemo(() => Array.from(new Set(beds.map((b) => b.service))).sort(), [beds]);
  const availableBeds = useMemo(
    () => beds.filter((b) => b.service === service && !occupied.has(`${b.service}::${b.label}`)),
    [beds, service, occupied],
  );

  const save = async () => {
    if (!service.trim() || !lit.trim()) return toast.error("Service et lit cibles requis");
    if (service === hosp.service && lit === hosp.lit) return toast.error("Ce patient est déjà dans ce lit");
    setSaving(true);
    const { data: moved, error } = await supabase.from("hospitalisations").update({ service, lit }).eq("id", hosp.id).select("id");
    if (error) {
      setSaving(false);
      return toast.error(error.code === "23505" ? "Ce lit vient d'être occupé par un autre patient. Choisissez un autre lit." : error.message);
    }
    // Une modification refusée ne renvoie aucune ligne : ne jamais annoncer un transfert qui n'a pas eu lieu.
    if (!bedWriteApplied(moved)) { setSaving(false); return toast.error("Droits insuffisants pour changer ce patient de lit. Aucun changement n'a été enregistré."); }
    await supabase.rpc("log_audit", {
      _action: "bed_transfer",
      _module: "hospitalisations",
      _row_id: hosp.id,
      _details: { from_service: hosp.service, from_lit: hosp.lit, to_service: service, to_lit: lit, motif: motif.trim() || null },
    });
    setSaving(false);
    toast.success("Patient transféré");
    onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-lg bg-card p-5 shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold inline-flex items-center gap-2"><ArrowRightLeft className="h-4 w-4" />Changer de lit</h3>
          <button onClick={onClose} className="rounded p-1 hover:bg-accent"><X className="h-4 w-4" /></button>
        </div>
        <div className="mb-3 rounded-md border bg-muted/30 p-3 text-sm">
          {hosp.patient && <div className="font-medium">{hosp.patient.prenom} {hosp.patient.nom} <span className="text-xs text-muted-foreground">· {hosp.patient.numero_dossier}</span></div>}
          <div className="text-xs text-muted-foreground mt-1">Actuellement : {hosp.service ?? "—"} · Lit {hosp.lit ?? "—"}</div>
        </div>
        {!loaded ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : (
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium">Service cible *</span>
              <SearchableSelect value={service} onChange={(e) => { setService(e.target.value); setLit(""); }} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                <option value="">— Choisir un service —</option>
                {services.map((s) => <option key={s} value={s}>{s}</option>)}
              </SearchableSelect>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium">Lit cible *</span>
              <SearchableSelect value={lit} onChange={(e) => setLit(e.target.value)} disabled={!service} className="w-full rounded-md border bg-background px-3 py-2 text-sm disabled:opacity-60">
                <option value="">— Choisir un lit disponible —</option>
                {availableBeds.map((b) => (
                  <option key={b.id} value={b.label}>{b.room ? `Ch. ${b.room} · ` : ""}Lit {b.label}</option>
                ))}
              </SearchableSelect>
              {service && availableBeds.length === 0 && <p className="mt-1 text-[11px] text-muted-foreground">Aucun lit disponible dans ce service.</p>}
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium">Motif du transfert</span>
              <textarea value={motif} onChange={(e) => setMotif(e.target.value)} rows={2} placeholder="Optionnel" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            </label>
          </div>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-md border px-4 py-2 text-sm">Annuler</button>
          <button onClick={save} disabled={saving || !loaded} className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-60">{saving ? "…" : "Transférer"}</button>
        </div>
      </div>
    </div>
  );
}

type PendingAdmission = {
  id: string;
  date_entree: string;
  motif: string | null;
  diagnostic_entree: string | null;
  type_sejour: string | null;
  patient: { id: string; prenom: string; nom: string; numero_dossier: string; telephone_parent: string | null } | null;
};

function AdmitDialog({ bed, onClose, onSaved }: { bed: Bed; onClose: () => void; onSaved: () => void }) {
  const [tab, setTab] = useState<"attente" | "autre">("attente");
  const [pending, setPending] = useState<PendingAdmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [patient, setPatient] = useState<PickedPatient | null>(null);
  const [f, setF] = useState({
    date_entree: new Date().toISOString().slice(0, 10),
    motif: "",
    diagnostic_entree: "",
    type_sejour: "hospitalisation" as "hospitalisation" | "observation",
  });

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("hospitalisations")
        .select("id,date_entree,motif,diagnostic_entree,type_sejour,patient:patients!inner(id,prenom,nom,numero_dossier,telephone_parent)")
        .eq("pending_admission", true)
        .is("deleted_at", null)
        .order("date_entree", { ascending: false });
      setPending(((data ?? []) as unknown) as PendingAdmission[]);
      setLoading(false);
    })();
  }, []);

  const hasActiveStay = async (patientId: string) => {
    const { data } = await supabase
      .from("hospitalisations")
      .select("id")
      .eq("patient_id", patientId)
      .is("date_sortie", null)
      .is("deleted_at", null)
      .neq("hospitalization_status", "cloturee")
      .eq("pending_admission", false)
      .limit(1)
      .maybeSingle();
    return !!data;
  };

  const install = async (p: PendingAdmission) => {
    setSaving(true);
    const { error } = await supabase
      .from("hospitalisations")
      .update({ service: bed.service, lit: bed.label, pending_admission: false })
      .eq("id", p.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(`Patient installé dans le lit ${bed.label}`);
    onSaved();
  };

  const createStay = async () => {
    if (!patient) return toast.error("Choisissez un patient");
    if (!f.date_entree) return toast.error("Date d'entrée requise");
    setSaving(true);
    if (await hasActiveStay(patient.id)) {
      setSaving(false);
      return toast.error("Ce patient a déjà un séjour en cours");
    }
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("hospitalisations").insert({
      patient_id: patient.id,
      date_entree: f.date_entree,
      service: bed.service,
      lit: bed.label,
      motif: f.motif.trim() || null,
      diagnostic_entree: f.diagnostic_entree.trim() || null,
      type_sejour: f.type_sejour,
      pending_admission: false,
      created_by: u.user?.id,
    });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(`Patient accueilli dans le lit ${bed.label}`);
    onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-lg bg-card shadow-lg" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div>
            <h3 className="inline-flex items-center gap-2 font-semibold"><UserPlus className="h-4 w-4 text-success" />Accueillir un patient</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">{bed.service} · {bed.room ? `Chambre ${bed.room} · ` : ""}Lit {bed.label}</p>
          </div>
          <button onClick={onClose} className="rounded p-1 hover:bg-accent"><X className="h-4 w-4" /></button>
        </div>

        <div className="flex gap-1 border-b px-5 py-2">
          <button onClick={() => setTab("attente")} className={`rounded-lg px-3 py-1.5 text-xs font-medium ${tab === "attente" ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`}>
            En attente d'admission{pending.length ? ` (${pending.length})` : ""}
          </button>
          <button onClick={() => setTab("autre")} className={`rounded-lg px-3 py-1.5 text-xs font-medium ${tab === "autre" ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`}>
            Désigner un autre patient
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {tab === "attente" ? (
            <>
              {loading && <p className="text-sm text-muted-foreground">Chargement…</p>}
              {!loading && pending.length === 0 && (
                <div className="rounded-xl border border-dashed p-8 text-center">
                  <BedDouble className="mx-auto mb-2 h-7 w-7 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">Aucun patient en attente d'admission.</p>
                  <button onClick={() => setTab("autre")} className="mt-3 rounded-md border px-3 py-1.5 text-xs hover:bg-accent">Désigner un patient</button>
                </div>
              )}
              <ul className="space-y-2">
                {pending.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-3 rounded-xl border p-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium">{p.patient ? `${p.patient.prenom} ${p.patient.nom}` : "—"}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {p.patient?.numero_dossier}
                        {p.patient?.telephone_parent ? ` · ${p.patient.telephone_parent}` : ""}
                        {` · demandé le ${formatDate(p.date_entree)}`}
                      </div>
                      {(p.diagnostic_entree || p.motif) && (
                        <div className="mt-1 text-[11px] text-muted-foreground">{p.diagnostic_entree ?? p.motif}</div>
                      )}
                    </div>
                    <button
                      onClick={() => install(p)}
                      disabled={saving}
                      className="shrink-0 rounded-lg bg-success px-3 py-1.5 text-[11px] font-semibold text-success-foreground hover:opacity-90 disabled:opacity-50"
                    >
                      Installer dans ce lit
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="space-y-3">
              <PatientPicker value={patient} onChange={setPatient} showHospitalisationInfo />
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium">Date d'entrée *</span>
                  <input type="date" value={f.date_entree} onChange={(e) => setF({ ...f, date_entree: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium">Type de séjour</span>
                  <SearchableSelect value={f.type_sejour} onChange={(e) => setF({ ...f, type_sejour: e.target.value as "hospitalisation" | "observation" })} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                    <option value="hospitalisation">Hospitalisation</option>
                    <option value="observation">Mise en observation</option>
                  </SearchableSelect>
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-xs font-medium">Motif</span>
                <input value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium">Diagnostic d'entrée</span>
                <input value={f.diagnostic_entree} onChange={(e) => setF({ ...f, diagnostic_entree: e.target.value })} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
              </label>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t px-5 py-3">
          <button onClick={onClose} className="rounded-md border px-4 py-2 text-sm">Fermer</button>
          {tab === "autre" && (
            <button onClick={createStay} disabled={saving || !patient} className="rounded-md bg-success px-4 py-2 text-sm font-medium text-success-foreground disabled:opacity-60">
              {saving ? "…" : "Accueillir dans ce lit"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
