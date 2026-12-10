import { upperName } from "@/lib/patient-name";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Download, Trash2, Upload, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { useRhAccess } from "@/hooks/use-rh-access";
import { canReadRhAgent } from "@/lib/rh-access";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ABSENCE_LABELS, countDays, type AbsenceType } from "@/lib/rh";
import { RhAccountLink } from "@/components/RhAccountLink";
import { AbsenceForm, ABS_BADGE, useAbsences, useAgents } from "./index";

export const Route = createFileRoute("/_authenticated/rh/$id")({
  head: () => ({ meta: [{ title: "Fiche agent — CHIRPEDIA" }, { name: "description", content: "Mouvements, absences, retards, documents et notation de l'agent." }, { property: "og:title", content: "Fiche agent — CHIRPEDIA" }, { property: "og:description", content: "Mouvements, absences, retards, documents et notation de l'agent." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AgentPage,
});

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="space-y-2 rounded-xl border bg-card p-4"><h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>{children}</section>;
}

function AgentPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const { user } = useAuth();
  const { isAdmin } = useRoles(user?.id);
  const { canRead, canManageAgents, loading } = useRhAccess();
  const { data: agents = [], isPending: agentsLoading } = useAgents();
  const { data: allAbs = [] } = useAbsences();
  const agent = agents.find((a) => a.id === id);
  const q = (table: "rh_mouvements" | "rh_notations" | "rh_documents", order: string) => ({ queryKey: [table, id, user?.id], queryFn: async () => {
    const { data, error } = await supabase.from(table).select("*").eq("agent_id", id).order(order, { ascending: false });
    if (error) throw error; return data as any[];
  } });
  const { data: mvts = [] } = useQuery(q("rh_mouvements", "date_effet"));
  const { data: notes = [] } = useQuery(q("rh_notations", "created_at"));
  const { data: docs = [] } = useQuery(q("rh_documents", "created_at"));
  const { data: gardes = 0 } = useQuery({ queryKey: ["rh-gardes-count", id, user?.id], queryFn: async () => (await supabase.from("rh_gardes").select("id", { count: "exact", head: true }).eq("agent_id", id)).count ?? 0 });
  const [mv, setMv] = useState({ poste: "", date: new Date().toISOString().slice(0, 10), motif: "" });
  const [nt, setNt] = useState({ periode: String(new Date().getFullYear()), note: "", appreciation: "" });
  const [docTitle, setDocTitle] = useState("");
  const [identity, setIdentity] = useState<{ prenom: string; nom: string; sexe: string; fonction: string; telephone: string } | null>(null);
  if (loading) return null;
  if (!canRead) return <p className="p-6 text-sm text-muted-foreground">Accès RH indisponible.</p>;
  if (agentsLoading) return <p className="p-6 text-sm text-muted-foreground">Chargement de la fiche…</p>;
  if (!agent || !canReadRhAgent(user?.id, agent.user_id, canManageAgents)) return <p className="p-6 text-sm text-muted-foreground">Cette fiche ne vous est pas accessible.</p>;
  const abs = allAbs.filter((a) => a.agent_id === id);
  const sum = (t: string) => abs.filter((a) => a.type === t).length;
  const refresh = (k: string) => qc.invalidateQueries({ queryKey: [k] });
  const saveIdentity = async () => {
    if (!canManageAgents || !identity) return;
    if (!identity.prenom.trim()) return toast.error("Prénom obligatoire");
    const { error } = await supabase.from("rh_agents").update({ ...identity, prenom: identity.prenom.trim(), nom: identity.nom.trim(), sexe: identity.sexe || null, telephone: identity.telephone || null }).eq("id", id);
    if (error) return toast.error(error.message);
    setIdentity(null); refresh("rh-agents"); refresh("rh-calendar-roster"); toast.success("Fiche modifiée");
  };

  const changePoste = async () => {
    if (!canManageAgents) return;
    if (!mv.poste.trim()) return toast.error("Nouveau poste obligatoire");
    const r1 = await supabase.from("rh_mouvements").insert({ agent_id: id, ancien_poste: agent.poste || null, nouveau_poste: mv.poste, date_effet: mv.date, motif: mv.motif || null });
    if (r1.error) return toast.error(r1.error.message);
    await supabase.from("rh_agents").update({ poste: mv.poste }).eq("id", id);
    toast.success("Poste modifié"); setMv({ ...mv, poste: "", motif: "" }); refresh("rh_mouvements"); refresh("rh-agents");
  };
  const addNote = async () => {
    if (!canManageAgents) return;
    const n = Number(nt.note.replace(",", "."));
    if (!(n >= 0 && n <= 20) || nt.note === "") return toast.error("Note entre 0 et 20");
    const { error } = await supabase.from("rh_notations").insert({ agent_id: id, periode: nt.periode, note: n, appreciation: nt.appreciation || null });
    if (error) return toast.error(error.message);
    setNt({ ...nt, note: "", appreciation: "" }); refresh("rh_notations");
  };
  const upload = async (file: File) => {
    if (!canManageAgents) return;
    const path = `${id}/${Date.now()}-${file.name.replace(/[^\w.-]/g, "_")}`;
    const up = await supabase.storage.from("rh-documents").upload(path, file);
    if (up.error) return toast.error(up.error.message);
    const { error } = await supabase.from("rh_documents").insert({ agent_id: id, titre: docTitle || file.name, storage_path: path, mime_type: file.type });
    if (error) return toast.error(error.message);
    setDocTitle(""); refresh("rh_documents"); toast.success("Document ajouté");
  };
  const openDoc = async (path: string) => {
    const { data, error } = await supabase.storage.from("rh-documents").createSignedUrl(path, 300);
    if (error) return toast.error(error.message);
    window.open(data.signedUrl, "_blank", "noopener");
  };
  const delDoc = async (d: { id: string; storage_path: string }) => {
    if (!canManageAgents) return;
    if (!confirm("Supprimer ce document ?")) return;
    await supabase.storage.from("rh-documents").remove([d.storage_path]);
    await supabase.from("rh_documents").delete().eq("id", d.id); refresh("rh_documents");
  };
  const delAbs = async (aid: string) => { if (!canManageAgents) return; if (!confirm("Supprimer cette entrée ?")) return; await supabase.from("rh_absences").delete().eq("id", aid); refresh("rh-absences"); };
  const toggleActif = async (v: boolean) => { if (!canManageAgents) return; await supabase.from("rh_agents").update({ actif: v }).eq("id", id); refresh("rh-agents"); };
  const avg = notes.length ? (notes.reduce((s, n) => s + Number(n.note), 0) / notes.length).toFixed(1) : null;

  return (
    <div className="space-y-4 p-4 md:p-6">
      <Button variant="ghost" size="sm" onClick={() => history.back()}><ArrowLeft className="h-4 w-4" /> Retour</Button>
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border bg-card p-4">
        <div>
          <h1 className="text-2xl font-semibold">{agent.prenom} {agent.nom.toUpperCase()}</h1>
          {canManageAgents && <Button size="sm" variant="outline" onClick={() => setIdentity({ prenom: agent.prenom, nom: agent.nom, sexe: agent.sexe ?? "", fonction: agent.fonction, telephone: agent.telephone ?? "" })}><Pencil className="h-4 w-4" /> Modifier la fiche</Button>}
          <p className="text-sm text-muted-foreground">{agent.fonction || "—"} · Poste : <span className="font-medium text-foreground">{agent.poste || "—"}</span> · {agent.sexe === "M" ? "Masculin" : agent.sexe === "F" ? "Féminin" : "Sexe non renseigné"}{agent.telephone ? ` · ${agent.telephone}` : ""}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge variant="softInfo">{sum("conge")} congé(s)</Badge><Badge variant="softWarning">{sum("permission")} permission(s)</Badge>
            <Badge variant="softDanger">{sum("absence")} absence(s)</Badge><Badge variant="softNeutral">{sum("retard")} retard(s)</Badge>
            <Badge variant="softSuccess">{gardes} garde(s)</Badge>{avg && <Badge variant="softInfo">Note moyenne {avg}/20</Badge>}
          </div>
        </div>
        {canManageAgents ? <label className="flex items-center gap-2 text-sm">Actif <Switch checked={agent.actif} onCheckedChange={toggleActif} /></label> : <Badge variant="softNeutral">{agent.actif ? "Actif" : "Inactif"}</Badge>}
      </div>

      <Dialog open={!!identity} onOpenChange={(open) => { if (!open) setIdentity(null); }}><DialogContent>
        <DialogHeader><DialogTitle>Modifier la fiche agent</DialogTitle></DialogHeader>
        {identity && <div className="grid gap-3 sm:grid-cols-2">
          {(["prenom", "nom", "fonction", "telephone"] as const).map((field) => <div key={field}><Label>{({ prenom: "Prénom *", nom: "Nom", fonction: "Fonction", telephone: "Téléphone" })[field]}</Label><Input value={identity[field]} onChange={(e) => setIdentity({ ...identity, [field]: field === "prenom" || field === "nom" ? upperName(e.target.value) : e.target.value })} /></div>)}
          <div><Label>Sexe</Label><select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={identity.sexe} onChange={(e) => setIdentity({ ...identity, sexe: e.target.value })}><option value="">—</option><option value="M">Masculin</option><option value="F">Féminin</option></select></div>
        </div>}
        <DialogFooter><Button onClick={saveIdentity}>Enregistrer</Button></DialogFooter>
      </DialogContent></Dialog>

      <div className="grid gap-4 lg:grid-cols-2">
        {canManageAgents && <Section title="Compte utilisateur et permissions"><RhAccountLink agent={agent} isAdmin={isAdmin} canLink={canManageAgents} selfId={user?.id} /></Section>}
        <Section title="Mouvements (changements de poste)">
          {canManageAgents && <div className="grid gap-2 sm:grid-cols-4">
            <Input placeholder="Nouveau poste" value={mv.poste} onChange={(e) => setMv({ ...mv, poste: e.target.value })} />
            <Input type="date" value={mv.date} onChange={(e) => setMv({ ...mv, date: e.target.value })} />
            <Input placeholder="Motif" value={mv.motif} onChange={(e) => setMv({ ...mv, motif: e.target.value })} />
            <Button onClick={changePoste}>Changer</Button>
          </div>}
          <ol className="space-y-1 text-sm">{mvts.map((m) => <li key={m.id} className="border-l-2 border-primary/40 pl-3"><span className="font-medium">{m.date_effet}</span> : {m.ancien_poste ? `${m.ancien_poste} → ` : ""}<b>{m.nouveau_poste}</b>{m.motif ? <span className="text-muted-foreground"> — {m.motif}</span> : null}</li>)}{!mvts.length && <li className="text-muted-foreground">Aucun mouvement.</li>}</ol>
        </Section>

        <Section title="Notation">
          {canManageAgents && <div className="grid gap-2 sm:grid-cols-4">
            <Input placeholder="Période" value={nt.periode} onChange={(e) => setNt({ ...nt, periode: e.target.value })} />
            <Input placeholder="Note /20" inputMode="decimal" value={nt.note} onChange={(e) => setNt({ ...nt, note: e.target.value })} />
            <Input placeholder="Appréciation" value={nt.appreciation} onChange={(e) => setNt({ ...nt, appreciation: e.target.value })} />
            <Button onClick={addNote}>Noter</Button>
          </div>}
          <ul className="space-y-1 text-sm">{notes.map((n) => <li key={n.id}><b>{n.periode}</b> : {Number(n.note)}/20 {n.appreciation && <span className="text-muted-foreground">— {n.appreciation}</span>}</li>)}{!notes.length && <li className="text-muted-foreground">Aucune notation.</li>}</ul>
        </Section>
      </div>

      <Section title="Absences, permissions, congés et retards">
        {canManageAgents && <AbsenceForm agents={agents} fixedAgent={id} onDone={() => refresh("rh-absences")} />}
        <div className="divide-y text-sm">{abs.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center gap-3 py-2">
            <Badge variant={ABS_BADGE[a.type]}>{ABSENCE_LABELS[a.type as AbsenceType]}</Badge>
            <span>{a.type === "retard" ? `${a.date_debut} · ${a.duree_minutes ?? "?"} min` : `${a.date_debut} → ${a.date_fin} (${countDays(a)} j)`}</span>
            <span className="flex-1 text-muted-foreground">{a.motif}</span>
            {canManageAgents && <Button variant="ghost" size="icon" aria-label="Supprimer" onClick={() => delAbs(a.id)}><Trash2 className="h-4 w-4" /></Button>}
          </div>))}{!abs.length && <p className="text-muted-foreground">Aucune entrée.</p>}</div>
      </Section>

      <Section title="Documents individuels">
        {canManageAgents && <div className="flex flex-wrap items-end gap-2">
          <div><Label>Titre</Label><Input value={docTitle} onChange={(e) => setDocTitle(e.target.value)} placeholder="Contrat, diplôme, décision…" /></div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted"><Upload className="h-4 w-4" /> Joindre un fichier<input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} /></label>
        </div>}
        <ul className="divide-y text-sm">{docs.map((d) => <li key={d.id} className="flex items-center gap-2 py-2"><span className="flex-1">{d.titre} <span className="text-muted-foreground">· {String(d.created_at).slice(0, 10)}</span></span><Button variant="ghost" size="icon" aria-label="Ouvrir" onClick={() => openDoc(d.storage_path)}><Download className="h-4 w-4" /></Button>{canManageAgents && <Button variant="ghost" size="icon" aria-label="Supprimer" onClick={() => delDoc(d)}><Trash2 className="h-4 w-4" /></Button>}</li>)}{!docs.length && <li className="py-2 text-muted-foreground">Aucun document.</li>}</ul>
      </Section>
      <Link to="/rh" className="text-sm text-primary underline">Retour au Pilotage RH</Link>
    </div>
  );
}
