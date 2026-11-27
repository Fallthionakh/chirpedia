import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Plus, Save, Briefcase } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { usePostes } from "@/hooks/use-postes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ROLES, ROLE_LABELS, type AppRole } from "@/lib/permissions";
import { posteCode, type PosteRow } from "@/lib/postes";

const TITLE = "Postes et rôles — CHIRPEDIA";
const DESC = "Créer les postes du service et définir les rôles, permissions et responsabilités RH qu'ils confèrent.";
export const Route = createFileRoute("/_authenticated/admin/postes")({
  head: () => ({ meta: [{ title: TITLE }, { name: "description", content: DESC }, { property: "og:title", content: TITLE }, { property: "og:description", content: DESC }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: PostesPage,
});

type Draft = Pick<PosteRow, "libelle" | "description" | "roles" | "gere_fiches_rh" | "gere_calendrier" | "gere_mots_de_passe" | "actif"> & { id?: string };
const EMPTY: Draft = { libelle: "", description: "", roles: [], gere_fiches_rh: false, gere_calendrier: false, gere_mots_de_passe: false, actif: true };
const FLAGS = [
  ["gere_fiches_rh", "Gère les fiches RH (voir, créer, modifier)"],
  ["gere_calendrier", "Gère le calendrier de garde"],
  ["gere_mots_de_passe", "Traite les mots de passe oubliés"],
] as const;

function PostesPage() {
  const { user } = useAuth();
  const { isAdmin, loading } = useRoles(user?.id);
  const qc = useQueryClient();
  const { data: postes = [], isLoading } = usePostes(isAdmin);
  const [edit, setEdit] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  if (loading) return null;
  if (!isAdmin) return <p className="p-6 text-sm text-muted-foreground">Accès réservé aux administrateurs.</p>;

  const save = async () => {
    if (!edit) return;
    const libelle = edit.libelle.trim();
    if (!libelle) return toast.error("Nom du poste requis");
    setSaving(true);
    const row = { libelle, description: edit.description?.trim() || null, roles: edit.roles as AppRole[], gere_fiches_rh: edit.gere_fiches_rh, gere_calendrier: edit.gere_calendrier, gere_mots_de_passe: edit.gere_mots_de_passe, actif: edit.actif };
    const { error } = edit.id
      ? await supabase.from("postes").update(row).eq("id", edit.id)
      : await supabase.from("postes").insert({ ...row, code: posteCode(libelle) || `poste_${Date.now()}` });
    setSaving(false);
    if (error) return toast.error(error.message.includes("duplicate") ? "Un poste porte déjà ce nom." : error.message);
    toast.success("Poste enregistré");
    setEdit(null);
    qc.invalidateQueries({ queryKey: ["postes"] }); qc.invalidateQueries({ queryKey: ["staff-roles"] }); qc.invalidateQueries({ queryKey: ["rh-access"] });
  };
  const toggleRole = (r: AppRole) => edit && setEdit({ ...edit, roles: edit.roles.includes(r) ? edit.roles.filter((x) => x !== r) : [...edit.roles, r] });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/admin/utilisateurs" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Utilisateurs</Link>
          <h1 className="text-2xl font-semibold uppercase">Postes et rôles</h1>
          <p className="max-w-3xl text-sm text-muted-foreground">Les accès sont rattachés au poste, pas à la personne. Donnez un ou plusieurs postes à un compte : il reçoit aussitôt leurs rôles, permissions et responsabilités. Quand la personne change, déplacez simplement le poste.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild><Link to="/admin/modeles-permissions">Permissions par poste</Link></Button>
          <Button onClick={() => setEdit({ ...EMPTY })}><Plus className="h-4 w-4" /> Nouveau poste</Button>
        </div>
      </div>
      {isLoading ? <p className="text-sm text-muted-foreground">Chargement…</p> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {postes.map((p) => (
            <button key={p.id} type="button" onClick={() => setEdit({ ...p, roles: [...p.roles] })} className={`rounded-xl border bg-card p-4 text-left transition hover:border-primary ${p.actif ? "" : "opacity-60"}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold"><Briefcase className="h-4 w-4 text-primary" />{p.libelle}</span>
                {!p.actif && <Badge variant="softNeutral">Désactivé</Badge>}
              </div>
              {p.description && <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>}
              <div className="mt-3 flex flex-wrap gap-1">
                {p.roles.length ? p.roles.map((r) => <Badge key={r} variant="softInfo">{ROLE_LABELS[r as AppRole] ?? r}</Badge>) : <span className="text-xs text-muted-foreground">Aucun rôle conféré</span>}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {FLAGS.filter(([k]) => p[k]).map(([k, l]) => <Badge key={k} variant="softSuccess">{l}</Badge>)}
                {Object.keys((p.permissions as object) ?? {}).length > 0 && <Badge variant="softNeutral">Permissions personnalisées</Badge>}
              </div>
            </button>
          ))}
        </div>
      )}

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>{edit?.id ? "Modifier le poste" : "Nouveau poste"}</DialogTitle></DialogHeader>
          {edit && (
            <div className="space-y-4 text-sm">
              <label className="block"><span className="mb-1 block font-medium">Nom du poste</span><Input value={edit.libelle} onChange={(e) => setEdit({ ...edit, libelle: e.target.value })} placeholder="Chef de service, Major…" /></label>
              <label className="block"><span className="mb-1 block font-medium">Description</span><Input value={edit.description ?? ""} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></label>
              <div>
                <span className="mb-1 block font-medium">Rôles conférés</span>
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                  {ROLES.map((r) => <label key={r} className="flex items-center gap-2"><Checkbox checked={edit.roles.includes(r)} onCheckedChange={() => toggleRole(r)} />{ROLE_LABELS[r]}</label>)}
                </div>
              </div>
              <div>
                <span className="mb-1 block font-medium">Responsabilités</span>
                {FLAGS.map(([k, l]) => <label key={k} className="flex items-center gap-2 py-0.5"><Checkbox checked={edit[k]} onCheckedChange={(v) => setEdit({ ...edit, [k]: !!v })} />{l}</label>)}
              </div>
              <label className="flex items-center gap-2"><Checkbox checked={edit.actif} onCheckedChange={(v) => setEdit({ ...edit, actif: !!v })} />Poste actif (désactivé : ne confère plus aucun accès)</label>
              <p className="text-xs text-muted-foreground">Les permissions fines (Aucun / Lecture / Éditeur) se règlent dans « Permissions par poste ».</p>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setEdit(null)}>Annuler</Button><Button onClick={save} disabled={saving}><Save className="h-4 w-4" /> Enregistrer</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
