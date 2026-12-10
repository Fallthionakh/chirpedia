import { upperName } from "@/lib/patient-name";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, CalendarDays, ChevronLeft, ChevronRight, Download, Flag, List, Pencil, Plus, Trash2, UserX, Check, RotateCcw, Eye } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ABSENCE_LABELS, CRENEAUX, CRENEAU_HEURES, STATUT_GARDE_LABELS, agentColorIndex, agentDisplayName, dayLabel, gardeStats, monthDays,
  periodRange, preferredGardeMonth, senegalHolidays, unavailableOn, type Periode,
} from "@/lib/rh";
import { downloadGardeCalendarPdf } from "@/lib/rh-garde-pdf";

type Agent = { id: string; prenom: string; nom: string; actif: boolean };
type Absence = { agent_id: string; type: string; date_debut: string; date_fin: string };
type Garde = { id: string; agent_id: string; date_garde: string; creneau: string; statut: string; motif: string | null };
type JourSpecial = { id: string; date_jour: string; type: string; libelle: string };
type ArchiveRow = { id: string; mois: string; libelle: string; created_at: string; snapshot: { gardes: Omit<Garde, "id">[]; names: Record<string, string> } };

const ABS_BADGE: Record<string, "softWarning" | "softInfo" | "softDanger" | "softNeutral"> = { conge: "softInfo", permission: "softWarning", absence: "softDanger", retard: "softNeutral" };
const STATUT_BADGE: Record<string, "softNeutral" | "softSuccess" | "softDanger"> = { programmee: "softNeutral", effectuee: "softSuccess", absent: "softDanger" };

export function GardesPanel({ agents, absences, canEdit = false, canEditAgents = false }: { agents: Agent[]; absences: Absence[]; canEdit?: boolean; canEditAgents?: boolean }) {
  const qc = useQueryClient();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [view, setView] = useState<"calendrier" | "liste" | "reporting">("calendrier");
  const days = monthDays(ym.y, ym.m);
  const ids = agents.map((a) => a.id);
  const name = useMemo(() => new Map(agents.map((a) => [a.id, agentDisplayName(a)])), [agents]);
  const colorOf = (id: string) => ({ background: `var(--agent-${agentColorIndex(ids, id)})`, color: "var(--agent-ink)" });
  const actifs = agents.filter((a) => a.actif).sort((a, b) => (name.get(a.id) ?? "").localeCompare(name.get(b.id) ?? ""));

  const gardesQuery = useQuery({ queryKey: ["rh-gardes", ym], queryFn: async () => {
    const { data, error } = await supabase.from("rh_gardes").select("*").gte("date_garde", (days[0] ?? "")).lte("date_garde", (days[days.length - 1] ?? "")).order("date_garde");
    if (error) throw error; return data as Garde[];
  } });
  const gardes = gardesQuery.data ?? [];
  const latestGardeQuery = useQuery({ queryKey: ["rh-garde-latest-month"], queryFn: async () => {
    const { data, error } = await supabase.from("rh_gardes").select("date_garde").order("date_garde", { ascending: false }).limit(1).maybeSingle();
    if (error) throw error; return data;
  } });
  const latestGarde = latestGardeQuery.data;
  const autoOpenedMonth = useRef(false);
  useEffect(() => {
    if (autoOpenedMonth.current || gardesQuery.isPending) return;
    if (gardes.length > 0) {
      autoOpenedMonth.current = true;
      return;
    }
    if (latestGardeQuery.isPending) return;
    const preferred = preferredGardeMonth(ym, 0, latestGarde?.date_garde);
    autoOpenedMonth.current = true;
    if (preferred.y !== ym.y || preferred.m !== ym.m) setYm(preferred);
  }, [gardes.length, gardesQuery.isPending, latestGarde?.date_garde, latestGardeQuery.isPending, ym]);
  const { data: speciaux = [] } = useQuery({ queryKey: ["rh-jours-speciaux"], queryFn: async () => {
    const { data, error } = await supabase.from("rh_jours_speciaux").select("*").order("date_jour");
    if (error) throw error; return data as JourSpecial[];
  } });
  const refresh = () => qc.invalidateQueries({ queryKey: ["rh-gardes"] });
  const monthName = new Date(ym.y, ym.m, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }).toUpperCase();
  const shift = (d: number) => setYm(({ y, m }) => { const t = new Date(y, m + d, 1); return { y: t.getFullYear(), m: t.getMonth() }; });

  const [absentFor, setAbsentFor] = useState<Garde | null>(null);
  const [editFor, setEditFor] = useState<Garde | null>(null);
  const [renameFor, setRenameFor] = useState<Agent | null>(null);
  const [archivesOpen, setArchivesOpen] = useState(false);
  const [joursOpen, setJoursOpen] = useState(false);

  const add = async (date: string, creneau: string, agentId: string) => {
    if (!canEdit) return;
    const off = unavailableOn(date, absences).get(agentId);
    if (off) return toast.error(`${name.get(agentId)} est indisponible (${ABSENCE_LABELS[off]})`);
    const { error } = await supabase.from("rh_gardes").insert({ agent_id: agentId, date_garde: date, creneau });
    if (error) return toast.error(error.code === "23505" ? "Agent déjà sur ce créneau" : error.message);
    refresh();
  };
  const move = async (g: Garde, date: string, creneau: string) => {
    if (!canEdit) return;
    if (g.date_garde === date && g.creneau === creneau) return;
    const off = unavailableOn(date, absences).get(g.agent_id);
    if (off) return toast.error(`${name.get(g.agent_id)} est indisponible (${ABSENCE_LABELS[off]})`);
    const { error } = await supabase.from("rh_gardes").update({ date_garde: date, creneau }).eq("id", g.id);
    if (error) return toast.error(error.code === "23505" ? "Agent déjà sur ce créneau" : error.message);
    refresh();
  };
  const remove = async (g: Garde) => {
    if (!canEdit) return;
    if (!confirm(`Retirer ${name.get(g.agent_id)} du ${dayLabel(g.date_garde)} (${g.creneau}) ?`)) return;
    const { error } = await supabase.from("rh_gardes").delete().eq("id", g.id);
    if (error) return toast.error(error.message); refresh();
  };
  const setStatut = async (g: Garde, statut: string, motif: string | null = null) => {
    if (!canEdit) return;
    const { error } = await supabase.from("rh_gardes").update({ statut, motif }).eq("id", g.id);
    if (error) return toast.error(error.message); refresh();
  };

  const onDrop = (date: string, creneau: string) => (e: DragEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const gid = e.dataTransfer.getData("garde"); const aid = e.dataTransfer.getData("agent");
    if (gid) { const g = gardes.find((x) => x.id === gid); if (g) void move(g, date, creneau); }
    else if (aid) void add(date, creneau, aid);
  };

  const snapshot = () => ({ gardes: gardes.map(({ id: _id, ...r }) => r), names: Object.fromEntries(gardes.map((g) => [g.agent_id, name.get(g.agent_id) ?? ""])) });
  const archive = async (libelle: string) => {
    if (!canEdit) return;
    const { error } = await supabase.from("rh_garde_archives").insert({ mois: (days[0] ?? "").slice(0, 7), libelle, snapshot: snapshot() });
    if (error) toast.error(error.message); else { toast.success("Version archivée"); qc.invalidateQueries({ queryKey: ["rh-garde-archives"] }); }
  };

  const downloadPdf = async () => {
    if (!gardes.length) {
      toast.error(`Aucune garde en ${monthName}. Ouvrez le mois du planning avant l'export.`);
      return;
    }
    try {
      await downloadGardeCalendarPdf({
        monthName,
        monthKey: (days[0] ?? "").slice(0, 7),
        days,
        gardes,
        names: Object.fromEntries(name),
        specialDays: speciaux,
      });
      if (canEdit) void archive("Téléchargement PDF");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Le PDF n'a pas pu être créé");
    }
  };

  const mGardes = gardes;
  const total = gardeStats(mGardes, (days[0] ?? ""), (days[days.length - 1] ?? ""));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-3 shadow-sm">
        <Button variant="outline" size="icon" onClick={() => shift(-1)} aria-label="Mois précédent"><ChevronLeft className="h-4 w-4" /></Button>
        <span className="min-w-44 text-center font-semibold">{monthName}</span>
        <Button variant="outline" size="icon" onClick={() => shift(1)} aria-label="Mois suivant"><ChevronRight className="h-4 w-4" /></Button>
        <div className="mx-2 flex rounded-full bg-muted p-1">
          {([["calendrier", CalendarDays, "Calendrier"], ["liste", List, "Liste"], ["reporting", Flag, "Reporting"]] as const).map(([k, I, l]) => (
            <button key={k} onClick={() => setView(k)} className={`flex items-center gap-1 rounded-full px-3 py-1 text-sm ${view === k ? "bg-background font-semibold shadow-sm" : "text-muted-foreground"}`}><I className="h-4 w-4" />{l}</button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          {canEdit && <Button variant="outline" size="sm" onClick={() => setJoursOpen(true)}><Flag className="h-4 w-4" /> Fériés & grèves</Button>}
          {canEdit && <Button variant="outline" size="sm" onClick={() => archive("Version manuelle")}><Archive className="h-4 w-4" /> Archiver</Button>}
          <Button variant="outline" size="sm" onClick={() => setArchivesOpen(true)}><Eye className="h-4 w-4" /> Versions</Button>
          <Button size="sm" onClick={downloadPdf}><Download className="h-4 w-4" /> PDF</Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {actifs.map((a) => {
          const s = total.get(a.id);
          return (
            <span key={a.id} draggable={canEdit} onDragStart={(e) => e.dataTransfer.setData("agent", a.id)} style={colorOf(a.id)} title={canEdit ? "Glissez sur un créneau pour affecter" : "Gardes de cet agent"}
              className="group flex cursor-grab items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold shadow-sm">
              {name.get(a.id)}
              <span className="rounded-full bg-background/70 px-1.5 font-normal">{s?.gardes ?? 0} g · {s?.permanences ?? 0} p{s?.nonEffectuees ? ` · ${s.nonEffectuees} abs` : ""}</span>
              {canEditAgents && <button onClick={() => setRenameFor(a)} aria-label={`Modifier le nom de ${name.get(a.id)}`} className="opacity-60 hover:opacity-100"><Pencil className="h-3 w-3" /></button>}
            </span>
          );
        })}
      </div>

      {view === "calendrier" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {days.map((d) => {
            const off = unavailableOn(d, absences);
            const sp = speciaux.filter((s) => s.date_jour === d);
            const we = [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
            return (
              <div key={d} className={`rounded-2xl border p-2 text-xs shadow-sm ${sp.length ? "border-destructive/30 bg-destructive/5" : we ? "bg-muted/40" : "bg-card"}`}>
                <div className="mb-1 flex flex-wrap items-center gap-1"><p className="font-semibold">{dayLabel(d)}</p>
                  {sp.map((s) => <Badge key={s.id} variant={s.type === "ferie" ? "softInfo" : "softDanger"} className="text-[10px]">{s.type === "ferie" ? "Férié" : "Grève"}{s.libelle ? ` · ${s.libelle}` : ""}</Badge>)}
                </div>
                {CRENEAUX.map((c) => {
                  const assigned = gardes.filter((g) => g.date_garde === d && g.creneau === c);
                  return (
                    <div key={c} onDragOver={(e) => e.preventDefault()} onDrop={onDrop(d, c)} className="mb-1.5 rounded-xl border border-dashed p-1.5 transition hover:border-primary/50">
                      <div className="mb-1 flex items-center justify-between"><span className="font-medium text-muted-foreground">{c}</span>
                        {canEdit && <Popover><PopoverTrigger asChild><button aria-label={`Ajouter au ${dayLabel(d)} ${c}`} className="rounded-full p-0.5 hover:bg-muted"><Plus className="h-3 w-3" /></button></PopoverTrigger>
                          <PopoverContent className="max-h-80 w-64 overflow-auto">
                            <p className="mb-2 text-sm font-semibold">{dayLabel(d)} — {c}</p>
                            {actifs.map((a) => { const on = assigned.some((g) => g.agent_id === a.id); const why = off.get(a.id); return (
                              <label key={a.id} className={`flex items-center gap-2 py-1 text-sm ${why && !on ? "opacity-50" : ""}`}>
                                <Checkbox checked={on} disabled={!!why && !on} onCheckedChange={(v) => { if (v) void add(d, c, a.id); else { const g = assigned.find((x) => x.agent_id === a.id); if (g) void remove(g); } }} />
                                <span className="h-2.5 w-2.5 rounded-full" style={colorOf(a.id)} /><span className="flex-1">{name.get(a.id)}</span>
                                {why && <Badge variant={ABS_BADGE[why]}>{ABSENCE_LABELS[why]}</Badge>}
                              </label>); })}
                          </PopoverContent></Popover>}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {assigned.map((g) => (
                          <Popover key={g.id}><PopoverTrigger asChild>
                            <span role="button" tabIndex={0} draggable={canEdit} onDragStart={(e) => e.dataTransfer.setData("garde", g.id)} style={colorOf(g.agent_id)}
                              className={`cursor-grab rounded-full px-2 py-0.5 font-semibold ${g.statut === "absent" ? "line-through opacity-60" : ""}`}>
                              {g.statut === "effectuee" && "✓ "}{name.get(g.agent_id)}
                            </span>
                          </PopoverTrigger>
                            <GardeMenu canEdit={canEdit} g={g} label={name.get(g.agent_id) ?? ""} onEdit={() => setEditFor(g)} onAbsent={() => setAbsentFor(g)} onDone={() => setStatut(g, "effectuee")} onReset={() => setStatut(g, "programmee")} onRemove={() => remove(g)} />
                          </Popover>
                        ))}
                        {!assigned.length && <span className="text-muted-foreground">{canEdit ? "Glissez un nom ici" : "—"}</span>}
                      </div>
                    </div>
                  );
                })}
                {off.size > 0 && <p className="mt-1 text-[11px] text-muted-foreground">Indisponibles : {[...off.keys()].map((id) => name.get(id)).join(", ")}</p>}
              </div>
            );
          })}
        </div>
      )}

      {view === "liste" && (
        <div className="overflow-x-auto rounded-2xl border bg-card shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="p-2">Date</th><th className="p-2">Créneau</th><th className="p-2">Agent</th><th className="p-2">Heures</th><th className="p-2">Statut</th><th className="p-2">Motif</th><th className="p-2 text-right">Actions</th></tr></thead>
            <tbody>
              {gardes.map((g) => (
                <tr key={g.id} className="border-t">
                  <td className="p-2 font-medium">{dayLabel(g.date_garde)}</td><td className="p-2">{g.creneau}</td>
                  <td className="p-2"><span className="rounded-full px-2 py-0.5 text-xs font-semibold" style={colorOf(g.agent_id)}>{name.get(g.agent_id)}</span></td>
                  <td className="p-2">{CRENEAU_HEURES[g.creneau]} h</td>
                  <td className="p-2"><Badge variant={STATUT_BADGE[g.statut]}>{STATUT_GARDE_LABELS[g.statut]}</Badge></td>
                  <td className="p-2 text-muted-foreground">{g.motif}</td>
                  <td className="p-2">{canEdit && <div className="flex justify-end gap-1">
                    <Button size="icon" variant="ghost" aria-label="Marquer effectuée" onClick={() => setStatut(g, "effectuee")}><Check className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label="Marquer absent" onClick={() => setAbsentFor(g)}><UserX className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label="Modifier" onClick={() => setEditFor(g)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" aria-label="Supprimer" onClick={() => remove(g)}><Trash2 className="h-4 w-4" /></Button>
                  </div>}</td>
                </tr>
              ))}
              {!gardes.length && <tr><td colSpan={7} className="p-4 text-center text-muted-foreground">Aucune garde ce mois-ci.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {view === "reporting" && <Reporting agents={actifs} name={name} colorOf={colorOf} />}

      <AbsentDialog g={absentFor} onClose={() => setAbsentFor(null)} onSave={async (m) => { if (absentFor) await setStatut(absentFor, "absent", m); setAbsentFor(null); }} />
      <EditDialog g={editFor} agents={actifs} name={name} onClose={() => setEditFor(null)} onSave={async (v) => {
        if (!canEdit || !editFor) return;
        const { error } = await supabase.from("rh_gardes").update(v).eq("id", editFor.id);
        if (error) return toast.error(error.code === "23505" ? "Agent déjà sur ce créneau" : error.message);
        setEditFor(null); refresh();
      }} />
      {canEditAgents && <RenameDialog a={renameFor} onClose={() => setRenameFor(null)} onSaved={() => { setRenameFor(null); qc.invalidateQueries({ queryKey: ["rh-agents"] }); qc.invalidateQueries({ queryKey: ["rh-calendar-roster"] }); }} />}
      <ArchivesDialog canEdit={canEdit} open={archivesOpen} onClose={() => setArchivesOpen(false)} mois={(days[0] ?? "").slice(0, 7)} currentSnapshot={snapshot} onRestored={refresh} />
      {canEdit && <JoursDialog open={joursOpen} onClose={() => setJoursOpen(false)} year={ym.y} speciaux={speciaux} />}
    </div>
  );
}

function GardeMenu({ canEdit, g, label, onEdit, onAbsent, onDone, onReset, onRemove }: { canEdit: boolean; g: Garde; label: string; onEdit: () => void; onAbsent: () => void; onDone: () => void; onReset: () => void; onRemove: () => void }) {
  return (
    <PopoverContent className="w-56 p-2">
      <p className="px-2 pb-1 text-sm font-semibold">{label}</p>
      <p className="px-2 pb-2 text-xs text-muted-foreground">{dayLabel(g.date_garde)} · {g.creneau} · {STATUT_GARDE_LABELS[g.statut]}{g.motif ? ` — ${g.motif}` : ""}</p>
      {canEdit && <div className="grid gap-1">
        <Button size="sm" variant="ghost" className="justify-start" onClick={onDone}><Check className="h-4 w-4" /> Marquer effectuée</Button>
        <Button size="sm" variant="ghost" className="justify-start" onClick={onAbsent}><UserX className="h-4 w-4" /> Marquer absent…</Button>
        {g.statut !== "programmee" && <Button size="sm" variant="ghost" className="justify-start" onClick={onReset}><RotateCcw className="h-4 w-4" /> Remettre programmée</Button>}
        <Button size="sm" variant="ghost" className="justify-start" onClick={onEdit}><Pencil className="h-4 w-4" /> Modifier / remplacer</Button>
        <Button size="sm" variant="ghost" className="justify-start text-destructive" onClick={onRemove}><Trash2 className="h-4 w-4" /> Retirer</Button>
      </div>}
    </PopoverContent>
  );
}

function AbsentDialog({ g, onClose, onSave }: { g: Garde | null; onClose: () => void; onSave: (motif: string) => void }) {
  const [m, setM] = useState("");
  return (
    <Dialog open={!!g} onOpenChange={(o) => { if (!o) { onClose(); setM(""); } }}><DialogContent>
      <DialogHeader><DialogTitle>Marquer absent</DialogTitle></DialogHeader>
      <Label>Motif *</Label><Input value={m} onChange={(e) => setM(e.target.value)} placeholder="Maladie, imprévu, grève…" />
      <DialogFooter><Button onClick={() => { if (!m.trim()) return toast.error("Le motif est obligatoire"); onSave(m.trim()); setM(""); }}>Enregistrer</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}

function EditDialog({ g, agents, name, onClose, onSave }: { g: Garde | null; agents: Agent[]; name: Map<string, string>; onClose: () => void; onSave: (v: { agent_id: string; date_garde: string; creneau: string }) => void }) {
  const [v, setV] = useState<{ agent_id: string; date_garde: string; creneau: string } | null>(null);
  const cur = v ?? (g ? { agent_id: g.agent_id, date_garde: g.date_garde, creneau: g.creneau } : null);
  return (
    <Dialog open={!!g} onOpenChange={(o) => { if (!o) { onClose(); setV(null); } }}><DialogContent>
      <DialogHeader><DialogTitle>Modifier la garde</DialogTitle></DialogHeader>
      {cur && <div className="grid gap-3">
        <div><Label>Agent</Label><select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={cur.agent_id} onChange={(e) => setV({ ...cur, agent_id: e.target.value })}>{agents.map((a) => <option key={a.id} value={a.id}>{name.get(a.id)}</option>)}</select></div>
        <div><Label>Date</Label><Input type="date" value={cur.date_garde} onChange={(e) => setV({ ...cur, date_garde: e.target.value })} /></div>
        <div><Label>Créneau</Label><select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={cur.creneau} onChange={(e) => setV({ ...cur, creneau: e.target.value })}>{CRENEAUX.map((c) => <option key={c}>{c}</option>)}</select></div>
      </div>}
      <DialogFooter><Button onClick={() => { if (cur) onSave(cur); setV(null); }}>Enregistrer</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}

function RenameDialog({ a, onClose, onSaved }: { a: Agent | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<{ prenom: string; nom: string } | null>(null);
  const cur = f ?? (a ? { prenom: a.prenom, nom: a.nom } : null);
  return (
    <Dialog open={!!a} onOpenChange={(o) => { if (!o) { onClose(); setF(null); } }}><DialogContent>
      <DialogHeader><DialogTitle>Modifier le nom</DialogTitle></DialogHeader>
      {cur && <div className="grid grid-cols-2 gap-3">
        <div><Label>Prénom *</Label><Input value={cur.prenom} onChange={(e) => setF({ ...cur, prenom: upperName(e.target.value) })} /></div>
        <div><Label>Nom</Label><Input value={cur.nom} onChange={(e) => setF({ ...cur, nom: upperName(e.target.value) })} /></div>
      </div>}
      <DialogFooter><Button onClick={async () => {
        if (!a || !cur?.prenom.trim()) return toast.error("Prénom obligatoire");
        const { error } = await supabase.from("rh_agents").update({ prenom: cur.prenom.trim(), nom: cur.nom.trim() }).eq("id", a.id);
        if (error) return toast.error(error.message); setF(null); onSaved();
      }}>Enregistrer</Button></DialogFooter>
    </DialogContent></Dialog>
  );
}

function Reporting({ agents, name, colorOf }: { agents: Agent[]; name: Map<string, string>; colorOf: (id: string) => React.CSSProperties }) {
  const [kind, setKind] = useState<Periode>("mois");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [from, to] = periodRange(kind, date);
  const { data: gardes = [] } = useQuery({ queryKey: ["rh-gardes-report", from, to], queryFn: async () => {
    const { data, error } = await supabase.from("rh_gardes").select("agent_id,date_garde,creneau,statut").gte("date_garde", from).lte("date_garde", to).limit(5000);
    if (error) throw error; return data;
  } });
  const stats = gardeStats(gardes, from, to);
  const rows = agents.map((a) => stats.get(a.id) ?? { agent_id: a.id, gardes: 0, heures: 0, nonEffectuees: 0, permanences: 0, heuresPermanence: 0, permanencesNonEffectuees: 0 });
  const sum = (k: keyof (typeof rows)[number]) => rows.reduce((s, r) => s + (r[k] as number), 0);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex rounded-full bg-muted p-1">{(["semaine", "mois", "annee"] as const).map((k) => <button key={k} onClick={() => setKind(k)} className={`rounded-full px-3 py-1 text-sm ${kind === k ? "bg-background font-semibold shadow-sm" : "text-muted-foreground"}`}>{k === "annee" ? "Année" : k === "mois" ? "Mois" : "Semaine"}</button>)}</div>
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" />
        <span className="text-sm text-muted-foreground">Du {from} au {to}</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {([["Gardes", sum("gardes")], ["Heures", `${sum("heures")} h`], ["Non effectuées", sum("nonEffectuees")], ["Permanences 16H/8H", sum("permanences")], ["Heures permanence", `${sum("heuresPermanence")} h`], ["Permanences non effectuées", sum("permanencesNonEffectuees")]] as const).map(([l, v]) => (
          <div key={l} className="rounded-2xl border bg-card p-3 shadow-sm"><p className="text-xs text-muted-foreground">{l}</p><p className="text-xl font-semibold">{v}</p></div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-2xl border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="p-2">Agent</th><th className="p-2">Gardes</th><th className="p-2">Heures</th><th className="p-2">Non effectuées</th><th className="p-2">Permanences</th><th className="p-2">Heures perm.</th><th className="p-2">Perm. non effectuées</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.agent_id} className="border-t">
              <td className="p-2"><span className="rounded-full px-2 py-0.5 text-xs font-semibold" style={colorOf(r.agent_id)}>{name.get(r.agent_id)}</span></td>
              <td className="p-2">{r.gardes}</td><td className="p-2">{r.heures} h</td>
              <td className="p-2">{r.nonEffectuees ? <Badge variant="softDanger">{r.nonEffectuees}</Badge> : 0}</td>
              <td className="p-2">{r.permanences}</td><td className="p-2">{r.heuresPermanence} h</td>
              <td className="p-2">{r.permanencesNonEffectuees ? <Badge variant="softDanger">{r.permanencesNonEffectuees}</Badge> : 0}</td>
            </tr>))}</tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">8H/16H compte 8 heures, 16H/8H (permanence) compte 16 heures. Une garde marquée absent compte comme programmée non effectuée, sans heures.</p>
    </div>
  );
}

function ArchivesDialog({ canEdit, open, onClose, mois, currentSnapshot, onRestored }: { canEdit: boolean; open: boolean; onClose: () => void; mois: string; currentSnapshot: () => unknown; onRestored: () => void }) {
  const qc = useQueryClient();
  const [seen, setSeen] = useState<ArchiveRow | null>(null);
  const { data: rows = [] } = useQuery({ enabled: open, queryKey: ["rh-garde-archives", mois], queryFn: async () => {
    const { data, error } = await supabase.from("rh_garde_archives").select("*").eq("mois", mois).order("created_at", { ascending: false });
    if (error) throw error; return data as unknown as ArchiveRow[];
  } });
  const restore = async (r: ArchiveRow) => {
    if (!canEdit) return;
    if (!confirm("Remplacer le calendrier actuel du mois par cette version ? La version actuelle sera archivée avant.")) return;
    await supabase.from("rh_garde_archives").insert({ mois, libelle: "Avant restauration", snapshot: currentSnapshot() as never });
    const [y, m] = mois.split("-").map(Number); const last = new Date(Date.UTC(y ?? 0, m ?? 1, 0)).getUTCDate();
    const del = await supabase.from("rh_gardes").delete().gte("date_garde", `${mois}-01`).lte("date_garde", `${mois}-${last}`);
    if (del.error) return toast.error(del.error.message);
    if (r.snapshot.gardes.length) { const ins = await supabase.from("rh_gardes").insert(r.snapshot.gardes); if (ins.error) return toast.error(ins.error.message); }
    toast.success("Version restaurée"); onRestored(); qc.invalidateQueries({ queryKey: ["rh-garde-archives"] }); onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { onClose(); setSeen(null); } }}><DialogContent className="max-w-2xl">
      <DialogHeader><DialogTitle>Versions archivées — {mois}</DialogTitle></DialogHeader>
      {seen ? (
        <div className="max-h-[60vh] space-y-1 overflow-auto text-sm">
          <Button size="sm" variant="ghost" onClick={() => setSeen(null)}><ChevronLeft className="h-4 w-4" /> Retour</Button>
          {[...seen.snapshot.gardes].sort((a, b) => a.date_garde.localeCompare(b.date_garde) || a.creneau.localeCompare(b.creneau)).map((g, i) => (
            <div key={i} className="flex gap-3 border-b py-1"><span className="w-28 font-medium">{dayLabel(g.date_garde)}</span><span className="w-16">{g.creneau}</span><span className="flex-1">{seen.snapshot.names[g.agent_id] ?? "Agent supprimé"}</span><span className="text-muted-foreground">{STATUT_GARDE_LABELS[g.statut ?? "programmee"]}</span></div>
          ))}
        </div>
      ) : (
        <div className="max-h-[60vh] divide-y overflow-auto rounded-xl border">
          {rows.map((r) => (
            <div key={r.id} className="flex items-center gap-2 p-2 text-sm">
              <span className="flex-1">{new Date(r.created_at).toLocaleString("fr-FR")} · <span className="text-muted-foreground">{r.libelle}</span> · <span translate="no" className="notranslate">{r.snapshot.gardes.length} créneau{r.snapshot.gardes.length > 1 ? "x" : ""} de garde</span></span>
              <Button size="sm" variant="ghost" onClick={() => setSeen(r)}><Eye className="h-4 w-4" /> Voir</Button>
              {canEdit && <Button size="sm" variant="outline" onClick={() => restore(r)}><RotateCcw className="h-4 w-4" /> Restaurer</Button>}
            </div>
          ))}
          {!rows.length && <p className="p-3 text-sm text-muted-foreground">Aucune version pour ce mois. Cliquez sur « Archiver » pour en créer une.</p>}
        </div>
      )}
    </DialogContent></Dialog>
  );
}

function JoursDialog({ open, onClose, year, speciaux }: { open: boolean; onClose: () => void; year: number; speciaux: JourSpecial[] }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ type: "greve", du: `${year}-12-01`, au: `${year}-12-01`, libelle: "" });
  const refresh = () => qc.invalidateQueries({ queryKey: ["rh-jours-speciaux"] });
  const auto = async () => {
    const rows = senegalHolidays(year).map((h) => ({ date_jour: h.date, type: "ferie", libelle: h.libelle }));
    const { error } = await supabase.from("rh_jours_speciaux").upsert(rows, { onConflict: "date_jour,type", ignoreDuplicates: true });
    if (error) return toast.error(error.message); toast.success(`Jours fériés ${year} ajoutés`); refresh();
  };
  const addRange = async () => {
    if (f.au < f.du) return toast.error("La date de fin précède la date de début");
    const rows: { date_jour: string; type: string; libelle: string }[] = [];
    for (let t = Date.parse(f.du); t <= Date.parse(f.au); t += 86400000) rows.push({ date_jour: new Date(t).toISOString().slice(0, 10), type: f.type, libelle: f.libelle.trim() });
    if (rows.length > 366) return toast.error("Période trop longue");
    const { error } = await supabase.from("rh_jours_speciaux").upsert(rows, { onConflict: "date_jour,type" });
    if (error) return toast.error(error.message); toast.success("Enregistré"); refresh();
  };
  const list = speciaux.filter((s) => s.date_jour.startsWith(String(year)));
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}><DialogContent className="max-w-2xl">
      <DialogHeader><DialogTitle>Jours fériés et grèves — {year}</DialogTitle></DialogHeader>
      <Button variant="outline" onClick={auto}><Flag className="h-4 w-4" /> Ajouter automatiquement les fériés fixes et chrétiens de {year}</Button>
      <p className="text-xs text-muted-foreground">Tabaski, Korité, Tamkharit et Maouloud dépendent de la lune : ajoutez-les manuellement.</p>
      <div className="grid gap-2 rounded-xl border p-3 sm:grid-cols-5">
        <div><Label>Type</Label><select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="greve">Grève</option><option value="ferie">Férié</option></select></div>
        <div><Label>Du</Label><Input type="date" value={f.du} onChange={(e) => setF({ ...f, du: e.target.value, au: e.target.value > f.au ? e.target.value : f.au })} /></div>
        <div><Label>Au</Label><Input type="date" value={f.au} onChange={(e) => setF({ ...f, au: e.target.value })} /></div>
        <div><Label>Libellé</Label><Input value={f.libelle} onChange={(e) => setF({ ...f, libelle: e.target.value })} placeholder="Tabaski, SAMES…" /></div>
        <div className="flex items-end"><Button className="w-full" onClick={addRange}>Ajouter</Button></div>
      </div>
      <div className="max-h-64 divide-y overflow-auto rounded-xl border">
        {list.map((s) => (
          <div key={s.id} className="flex items-center gap-2 p-2 text-sm">
            <Badge variant={s.type === "ferie" ? "softInfo" : "softDanger"}>{s.type === "ferie" ? "Férié" : "Grève"}</Badge>
            <span className="w-32">{dayLabel(s.date_jour)} {s.date_jour.slice(5, 7)}</span><span className="flex-1">{s.libelle}</span>
            <Button size="icon" variant="ghost" aria-label="Supprimer" onClick={async () => { const { error } = await supabase.from("rh_jours_speciaux").delete().eq("id", s.id); if (error) toast.error(error.message); else refresh(); }}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
        {!list.length && <p className="p-3 text-sm text-muted-foreground">Aucun jour férié ni grève.</p>}
      </div>
    </DialogContent></Dialog>
  );
}
