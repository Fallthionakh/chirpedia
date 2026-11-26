import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Plus, Printer, UserPlus, Eye } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { ABSENCE_LABELS, CRENEAUX, dayLabel, monthDays, unavailableOn, countDays, type AbsenceType } from "@/lib/rh";

export const Route = createFileRoute("/_authenticated/rh/")({
  head: () => ({ meta: [{ title: "Pilotage RH — CHIRPEDIA" }, { name: "description", content: "Personnel, absences et calendrier de garde du service." }, { property: "og:title", content: "Pilotage RH — CHIRPEDIA" }, { property: "og:description", content: "Personnel, absences et calendrier de garde du service." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: RhPage,
});

export type Agent = { id: string; prenom: string; nom: string; sexe: string | null; fonction: string; poste: string; telephone: string | null; actif: boolean };
export type Absence = { id: string; agent_id: string; type: string; date_debut: string; date_fin: string; duree_minutes: number | null; motif: string | null };

export const ABS_BADGE: Record<string, "softWarning" | "softInfo" | "softDanger" | "softNeutral"> = { conge: "softInfo", permission: "softWarning", absence: "softDanger", retard: "softNeutral" };

export function useAgents() {
  return useQuery({ queryKey: ["rh-agents"], queryFn: async () => {
    const { data, error } = await supabase.from("rh_agents").select("*").order("nom").order("prenom");
    if (error) throw error; return data as Agent[];
  } });
}
export function useAbsences() {
  return useQuery({ queryKey: ["rh-absences"], queryFn: async () => {
    const { data, error } = await supabase.from("rh_absences").select("*").order("date_debut", { ascending: false });
    if (error) throw error; return data as Absence[];
  } });
}

function RhPage() {
  const { user } = useAuth();
  const { can, loading } = useRoles(user?.id);
  if (loading) return null;
  if (!can("rh.manage")) return <p className="p-6 text-sm text-muted-foreground">Accès réservé aux administrateurs et chirurgiens.</p>;
  return (
    <div className="space-y-4 p-4 md:p-6">
      <div><h1 className="text-2xl font-semibold">PILOTAGE RH</h1><p className="text-sm text-muted-foreground">Personnel, absences et gardes du service.</p></div>
      <Tabs defaultValue="personnel">
        <TabsList><TabsTrigger value="personnel">Personnel</TabsTrigger><TabsTrigger value="gardes">Calendrier de garde</TabsTrigger><TabsTrigger value="absences">Absences et congés</TabsTrigger></TabsList>
        <TabsContent value="personnel"><Personnel /></TabsContent>
        <TabsContent value="gardes"><Gardes /></TabsContent>
        <TabsContent value="absences"><Absences /></TabsContent>
      </Tabs>
    </div>
  );
}

const today = () => new Date().toISOString().slice(0, 10);

function Personnel() {
  const qc = useQueryClient();
  const { data: agents = [] } = useAgents();
  const { data: absences = [] } = useAbsences();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ prenom: "", nom: "", sexe: "", fonction: "", poste: "", telephone: "" });
  const off = unavailableOn(today(), absences);
  const list = agents.filter((a) => `${a.prenom} ${a.nom} ${a.fonction} ${a.poste}`.toLowerCase().includes(q.toLowerCase()));
  const save = async () => {
    if (!f.prenom.trim() || !f.nom.trim()) return toast.error("Prénom et nom obligatoires");
    const { data, error } = await supabase.from("rh_agents").insert({ ...f, sexe: f.sexe || null, telephone: f.telephone || null }).select("id").single();
    if (error) return toast.error(error.message);
    if (f.poste) await supabase.from("rh_mouvements").insert({ agent_id: data.id, nouveau_poste: f.poste, motif: "Affectation initiale" });
    toast.success("Agent ajouté"); setOpen(false); setF({ prenom: "", nom: "", sexe: "", fonction: "", poste: "", telephone: "" });
    qc.invalidateQueries({ queryKey: ["rh-agents"] });
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2"><Input placeholder="Rechercher un agent, une fonction, un poste…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" /><Button onClick={() => setOpen(true)}><UserPlus className="h-4 w-4" /> Nouvel agent</Button></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((a) => (
          <Link key={a.id} to="/rh/$id" params={{ id: a.id }} className="rounded-xl border bg-card p-4 transition hover:border-primary/40 hover:shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div><p className="font-semibold">{a.prenom} {a.nom.toUpperCase()}</p><p className="text-sm text-muted-foreground">{a.fonction || "Fonction non renseignée"}</p></div>
              {off.has(a.id) ? <Badge variant={ABS_BADGE[off.get(a.id)!]}>{ABSENCE_LABELS[off.get(a.id)!]}</Badge> : <Badge variant="softSuccess">Disponible</Badge>}
            </div>
            <p className="mt-2 text-sm">Poste : <span className="font-medium">{a.poste || "—"}</span></p>
          </Link>
        ))}
        {!list.length && <p className="text-sm text-muted-foreground">Aucun agent. Ajoutez le personnel du service.</p>}
      </div>
      <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Nouvel agent</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          {(["prenom", "nom", "fonction", "poste", "telephone"] as const).map((k) => (
            <div key={k} className={k === "telephone" ? "col-span-2" : ""}><Label>{({ prenom: "Prénom *", nom: "Nom *", fonction: "Fonction", poste: "Poste", telephone: "Téléphone" })[k]}</Label><Input value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} placeholder={k === "fonction" ? "Infirmier, aide-soignant…" : k === "poste" ? "Hospitalisation, bloc…" : ""} /></div>
          ))}
          <div className="col-span-2"><Label>Sexe</Label><select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={f.sexe} onChange={(e) => setF({ ...f, sexe: e.target.value })}><option value="">—</option><option value="M">Masculin</option><option value="F">Féminin</option></select></div>
        </div>
        <DialogFooter><Button onClick={save}>Enregistrer</Button></DialogFooter>
      </DialogContent></Dialog>
    </div>
  );
}

type Garde = { id: string; agent_id: string; date_garde: string; creneau: string };

function Gardes() {
  const qc = useQueryClient();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const days = monthDays(ym.y, ym.m);
  const { data: agents = [] } = useAgents();
  const { data: absences = [] } = useAbsences();
  const { data: gardes = [] } = useQuery({ queryKey: ["rh-gardes", ym], queryFn: async () => {
    const { data, error } = await supabase.from("rh_gardes").select("*").gte("date_garde", days[0]!).lte("date_garde", days[days.length - 1]!);
    if (error) throw error; return data as Garde[];
  } });
  const actifs = agents.filter((a) => a.actif);
  const name = useMemo(() => {
    const count = new Map<string, number>();
    agents.forEach((a) => count.set(a.prenom.toUpperCase(), (count.get(a.prenom.toUpperCase()) ?? 0) + 1));
    return new Map(agents.map((a) => {
      const p = a.prenom.toUpperCase();
      const n = a.nom && a.nom !== "—" ? a.nom.toUpperCase() : "";
      return [a.id, (count.get(p) ?? 0) > 1 && n ? `${p} ${n}` : p];
    }));
  }, [agents]);
  const monthName = new Date(ym.y, ym.m, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }).toUpperCase();
  const shift = (d: number) => setYm(({ y, m }) => { const t = new Date(y, m + d, 1); return { y: t.getFullYear(), m: t.getMonth() }; });
  const toggle = async (date: string, creneau: string, agentId: string, on: boolean) => {
    const r = on ? await supabase.from("rh_gardes").insert({ agent_id: agentId, date_garde: date, creneau })
      : await supabase.from("rh_gardes").delete().eq("agent_id", agentId).eq("date_garde", date).eq("creneau", creneau);
    if (r.error) return toast.error(r.error.message);
    qc.invalidateQueries({ queryKey: ["rh-gardes"] });
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Button variant="outline" size="icon" onClick={() => shift(-1)} aria-label="Mois précédent"><ChevronLeft className="h-4 w-4" /></Button>
        <span className="min-w-44 text-center font-semibold">{monthName}</span>
        <Button variant="outline" size="icon" onClick={() => shift(1)} aria-label="Mois suivant"><ChevronRight className="h-4 w-4" /></Button>
        <Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" /> Imprimer</Button>
        <span className="text-xs text-muted-foreground">Cliquez sur un créneau pour affecter les agents. Les indisponibles sont signalés.</span>
      </div>
      <h2 className="hidden text-center text-lg font-bold print:block">GARDE CHIRURGIE PÉDIATRIQUE {monthName}</h2>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {days.map((d) => {
          const off = unavailableOn(d, absences);
          const we = [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
          return (
            <div key={d} className={`rounded-lg border p-2 text-xs ${we ? "bg-muted/50" : "bg-card"}`}>
              <p className="mb-1 font-semibold">{dayLabel(d)}</p>
              {CRENEAUX.map((c) => {
                const assigned = gardes.filter((g) => g.date_garde === d && g.creneau === c);
                return (
                  <Popover key={c}>
                    <PopoverTrigger asChild>
                      <button className="mb-1 w-full rounded-md border border-dashed p-1.5 text-left hover:border-primary/50">
                        <span className="font-medium text-muted-foreground">{c}</span>
                        <span className="block">{assigned.length ? assigned.map((g) => name.get(g.agent_id)).join(", ") : <Plus className="inline h-3 w-3" />}</span>
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-64 max-h-80 overflow-auto">
                      <p className="mb-2 text-sm font-semibold">{dayLabel(d)} — {c}</p>
                      {actifs.map((a) => {
                        const on = assigned.some((g) => g.agent_id === a.id);
                        const why = off.get(a.id);
                        return (
                          <label key={a.id} className={`flex items-center gap-2 py-1 text-sm ${why && !on ? "opacity-50" : ""}`}>
                            <Checkbox checked={on} disabled={!!why && !on} onCheckedChange={(v) => toggle(d, c, a.id, !!v)} />
                            <span className="flex-1">{a.prenom} {a.nom}</span>
                            {why && <Badge variant={ABS_BADGE[why]}>{ABSENCE_LABELS[why]}</Badge>}
                          </label>
                        );
                      })}
                      {!actifs.length && <p className="text-xs text-muted-foreground">Ajoutez d'abord le personnel.</p>}
                    </PopoverContent>
                  </Popover>
                );
              })}
              {off.size > 0 && <p className="mt-1 text-[11px] text-muted-foreground">Indisponibles : {[...off.keys()].map((id) => name.get(id)).join(", ")}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AbsenceForm({ agents, fixedAgent, onDone }: { agents: Agent[]; fixedAgent?: string; onDone: () => void }) {
  const [f, setF] = useState({ agent_id: fixedAgent ?? "", type: "absence", date_debut: today(), date_fin: today(), duree_minutes: "", motif: "" });
  const save = async () => {
    if (!f.agent_id) return toast.error("Choisissez un agent");
    if (f.date_fin < f.date_debut) return toast.error("La date de fin précède la date de début");
    const { error } = await supabase.from("rh_absences").insert({ ...f, date_fin: f.type === "retard" ? f.date_debut : f.date_fin, duree_minutes: f.duree_minutes ? Number(f.duree_minutes) : null, motif: f.motif || null });
    if (error) return toast.error(error.message);
    toast.success("Enregistré"); onDone();
  };
  return (
    <div className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-6">
      {!fixedAgent && <div className="sm:col-span-2"><Label>Agent</Label><select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={f.agent_id} onChange={(e) => setF({ ...f, agent_id: e.target.value })}><option value="">—</option>{agents.map((a) => <option key={a.id} value={a.id}>{a.prenom} {a.nom}</option>)}</select></div>}
      <div><Label>Type</Label><select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{Object.entries(ABSENCE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <div><Label>{f.type === "retard" ? "Date" : "Du"}</Label><Input type="date" value={f.date_debut} onChange={(e) => setF({ ...f, date_debut: e.target.value, date_fin: e.target.value > f.date_fin ? e.target.value : f.date_fin })} /></div>
      {f.type === "retard" ? <div><Label>Retard (min)</Label><Input type="number" min={1} value={f.duree_minutes} onChange={(e) => setF({ ...f, duree_minutes: e.target.value })} /></div>
        : <div><Label>Au</Label><Input type="date" value={f.date_fin} onChange={(e) => setF({ ...f, date_fin: e.target.value })} /></div>}
      <div className={fixedAgent ? "sm:col-span-2" : ""}><Label>Motif</Label><Input value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} /></div>
      <div className="flex items-end"><Button onClick={save} className="w-full">Ajouter</Button></div>
    </div>
  );
}

function Absences() {
  const qc = useQueryClient();
  const { data: agents = [] } = useAgents();
  const { data: absences = [] } = useAbsences();
  const name = new Map(agents.map((a) => [a.id, `${a.prenom} ${a.nom}`]));
  return (
    <div className="space-y-3">
      <AbsenceForm agents={agents} onDone={() => qc.invalidateQueries({ queryKey: ["rh-absences"] })} />
      <div className="divide-y rounded-xl border bg-card">
        {absences.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
            <Badge variant={ABS_BADGE[a.type]}>{ABSENCE_LABELS[a.type as AbsenceType]}</Badge>
            <span className="font-medium">{name.get(a.agent_id)}</span>
            <span className="text-muted-foreground">{a.type === "retard" ? `${a.date_debut} · ${a.duree_minutes ?? "?"} min` : `${a.date_debut} → ${a.date_fin} (${countDays(a)} j)`}</span>
            <span className="flex-1 text-muted-foreground">{a.motif}</span>
            <Link to="/rh/$id" params={{ id: a.agent_id }} aria-label="Voir la fiche"><Eye className="h-4 w-4" /></Link>
          </div>
        ))}
        {!absences.length && <p className="p-3 text-sm text-muted-foreground">Aucune absence enregistrée.</p>}
      </div>
    </div>
  );
}
