import { upperName } from "@/lib/patient-name";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { UserPlus, Eye } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useRhAccess } from "@/hooks/use-rh-access";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ABSENCE_LABELS, unavailableOn, countDays, agentDisplayName, type AbsenceType } from "@/lib/rh";
import { GardesPanel } from "@/components/rh/GardesPanel";

export const Route = createFileRoute("/_authenticated/rh/")({
  head: () => ({ meta: [{ title: "Pilotage RH — CHIRPEDIA" }, { name: "description", content: "Personnel, absences et calendrier de garde du service." }, { property: "og:title", content: "Pilotage RH — CHIRPEDIA" }, { property: "og:description", content: "Personnel, absences et calendrier de garde du service." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: RhPage,
});

export type Agent = { id: string; prenom: string; nom: string; sexe: string | null; fonction: string; poste: string; telephone: string | null; actif: boolean; user_id?: string | null };
export type Absence = { id: string; agent_id: string; type: string; date_debut: string; date_fin: string; duree_minutes: number | null; motif: string | null };

export const ABS_BADGE: Record<string, "softWarning" | "softInfo" | "softDanger" | "softNeutral"> = { conge: "softInfo", permission: "softWarning", absence: "softDanger", retard: "softNeutral" };

export function useAgents() {
  const { userId } = useRhAccess();
  return useQuery({ queryKey: ["rh-agents", userId], enabled: !!userId, queryFn: async () => {
    const { data, error } = await supabase.from("rh_agents").select("*").order("nom").order("prenom");
    if (error) throw error; return data as Agent[];
  } });
}
export function useAbsences() {
  const { userId } = useRhAccess();
  return useQuery({ queryKey: ["rh-absences", userId], enabled: !!userId, queryFn: async () => {
    const { data, error } = await supabase.from("rh_absences").select("*").order("date_debut", { ascending: false });
    if (error) throw error; return data as Absence[];
  } });
}

function RhPage() {
  const { canRead, canManageAgents, loading } = useRhAccess();
  if (loading) return null;
  if (!canRead) return <p className="p-6 text-sm text-muted-foreground">Accès RH indisponible pour ce compte.</p>;
  return (
    <div className="space-y-4 p-4 md:p-6">
      <div><h1 className="text-2xl font-semibold">PILOTAGE RH</h1><p className="text-sm text-muted-foreground">Personnel, absences et gardes du service.</p></div>
      <Tabs defaultValue="personnel">
        <TabsList><TabsTrigger value="personnel">{canManageAgents ? "Personnel" : "Ma fiche"}</TabsTrigger><TabsTrigger value="gardes">Calendrier de garde</TabsTrigger>{canManageAgents && <TabsTrigger value="absences">Absences et congés</TabsTrigger>}</TabsList>
        <TabsContent value="personnel"><Personnel /></TabsContent>
        <TabsContent value="gardes"><Gardes /></TabsContent>
        {canManageAgents && <TabsContent value="absences"><Absences /></TabsContent>}
      </Tabs>
    </div>
  );
}

const today = () => new Date().toISOString().slice(0, 10);

function Personnel() {
  const { canManageAgents } = useRhAccess();
  const qc = useQueryClient();
  const { data: agents = [] } = useAgents();
  const { data: absences = [] } = useAbsences();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ prenom: "", nom: "", sexe: "", fonction: "", poste: "", telephone: "" });
  const off = unavailableOn(today(), absences);
  const list = agents.filter((a) => `${a.prenom} ${a.nom} ${a.fonction} ${a.poste}`.toLowerCase().includes(q.toLowerCase()));
  const save = async () => {
    if (!canManageAgents) return;
    if (!f.prenom.trim()) return toast.error("Prénom obligatoire");
    const { data, error } = await supabase.from("rh_agents").insert({ ...f, sexe: f.sexe || null, telephone: f.telephone || null }).select("id").single();
    if (error) return toast.error(error.message);
    if (f.poste) await supabase.from("rh_mouvements").insert({ agent_id: data.id, nouveau_poste: f.poste, motif: "Affectation initiale" });
    toast.success("Agent ajouté"); setOpen(false); setF({ prenom: "", nom: "", sexe: "", fonction: "", poste: "", telephone: "" });
    qc.invalidateQueries({ queryKey: ["rh-agents"] });
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2"><Input placeholder="Rechercher un agent, une fonction, un poste…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />{canManageAgents && <Button onClick={() => setOpen(true)}><UserPlus className="h-4 w-4" /> Nouvel agent</Button>}</div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((a) => (
          <Link key={a.id} to="/rh/$id" params={{ id: a.id }} className="rounded-xl border bg-card p-4 transition hover:border-primary/40 hover:shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div><p className="font-semibold">{agentDisplayName(a)}</p><p className="text-sm text-muted-foreground">{a.fonction || "Fonction non renseignée"}</p></div>
              {off.has(a.id) ? <Badge variant={ABS_BADGE[off.get(a.id)!]}>{ABSENCE_LABELS[off.get(a.id)!]}</Badge> : <Badge variant="softSuccess">Disponible</Badge>}
            </div>
            <p className="mt-2 text-sm">Poste : <span className="font-medium">{a.poste || "—"}</span></p>
          </Link>
        ))}
        {!list.length && <p className="text-sm text-muted-foreground">Aucune fiche accessible. Le chef de service doit lier votre fiche à votre compte.</p>}
      </div>
      <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Nouvel agent</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          {(["prenom", "nom", "fonction", "poste", "telephone"] as const).map((k) => (
            <div key={k} className={k === "telephone" ? "col-span-2" : ""}><Label>{({ prenom: "Prénom *", nom: "Nom", fonction: "Fonction", poste: "Poste", telephone: "Téléphone" })[k]}</Label><Input value={f[k]} onChange={(e) => setF({ ...f, [k]: k === "prenom" || k === "nom" ? upperName(e.target.value) : e.target.value })} placeholder={k === "fonction" ? "Infirmier, aide-soignant…" : k === "poste" ? "Hospitalisation, bloc…" : ""} /></div>
          ))}
          <div className="col-span-2"><Label>Sexe</Label><select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={f.sexe} onChange={(e) => setF({ ...f, sexe: e.target.value })}><option value="">—</option><option value="M">Masculin</option><option value="F">Féminin</option></select></div>
        </div>
        <DialogFooter><Button onClick={save}>Enregistrer</Button></DialogFooter>
      </DialogContent></Dialog>
    </div>
  );
}

function Gardes() {
  const { userId, canManageCalendar, canManageAgents } = useRhAccess();
  const roster = useQuery({ queryKey: ["rh-calendar-roster", userId], enabled: !!userId, queryFn: async () => {
    const { data, error } = await supabase.rpc("rh_calendar_roster");
    if (error) throw error; return data;
  } });
  const unavailable = useQuery({ queryKey: ["rh-calendar-unavailability", userId], enabled: !!userId && canManageCalendar, queryFn: async () => {
    const { data, error } = await supabase.rpc("rh_calendar_unavailability");
    if (error) throw error; return data;
  } });
  if (roster.error || unavailable.error) return <p className="text-destructive">Le calendrier ne peut pas être chargé. Réessayez.</p>;
  return <GardesPanel agents={roster.data ?? []} absences={unavailable.data ?? []} canEdit={canManageCalendar} canEditAgents={canManageAgents} />;
}

export function AbsenceForm({ agents, fixedAgent, onDone }: { agents: Agent[]; fixedAgent?: string; onDone: () => void }) {
  const { canManageAgents } = useRhAccess();
  const [f, setF] = useState({ agent_id: fixedAgent ?? "", type: "absence", date_debut: today(), date_fin: today(), duree_minutes: "", motif: "" });
  const save = async () => {
    if (!canManageAgents) return;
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
