import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SearchableSelect } from "@/components/SearchableSelect";
import { listAppUsers, listFeaturePermissions, setFeaturePermissions } from "@/lib/admin-users.functions";
import { deriveFromRoles } from "@/components/FeaturePermissionsMatrix";
import { usePermissionTemplates } from "@/hooks/use-permission-templates";
import { applyTemplates } from "@/lib/permission-templates";
import type { AppRole } from "@/lib/permissions";

type Agent = { id: string; fonction: string; user_id?: string | null };

/** Lien fiche RH ↔ compte utilisateur, et application du modèle de la fonction (administrateur). */
export function RhAccountLink({ agent, isAdmin, canLink = false, selfId }: { agent: Agent; isAdmin: boolean; canLink?: boolean; selfId?: string }) {
  const qc = useQueryClient();
  const list = useServerFn(listAppUsers);
  const listPerms = useServerFn(listFeaturePermissions);
  const savePerms = useServerFn(setFeaturePermissions);
  const templates = usePermissionTemplates();
  const [busy, setBusy] = useState(false);
  const { data: users = [] } = useQuery({ queryKey: ["admin-users"], enabled: isAdmin, queryFn: () => list(), retry: false });
  const { data: accountChoices = [] } = useQuery({ queryKey: ["rh-account-choices", selfId], enabled: canLink, queryFn: async () => {
    const { data, error } = await supabase.rpc("rh_account_choices");
    if (error) throw error; return data;
  } });
  const linked = users.find((u: any) => u.id === agent.user_id) as any;

  const link = async (uid: string) => {
    if (!canLink) return;
    const { error } = await supabase.from("rh_agents").update({ user_id: uid || null }).eq("id", agent.id);
    if (error) return toast.error(error.message.includes("duplicate") ? "Ce compte est déjà lié à une autre fiche." : error.message);
    toast.success(uid ? "Compte lié" : "Lien retiré"); qc.invalidateQueries({ queryKey: ["rh-agents"] });
  };
  const apply = async () => {
    if (!linked) return;
    if (linked.id === selfId) return toast.error("Vous ne pouvez pas modifier vos propres permissions.");
    const tF = templates.get("fonction", agent.fonction), tP = templates.forPostes(linked.postes ?? []);
    if (!tF && !Object.keys(tP).length) return toast.error("Aucun modèle pour cette fonction ni ce poste.");
    setBusy(true);
    try {
      const base = deriveFromRoles((linked.roles ?? []) as AppRole[]);
      for (const r of await listPerms({ data: { userId: linked.id } })) base[r.feature_key] = r.access;
      const next = applyTemplates(base, tF, tP);
      await savePerms({ data: { userId: linked.id, entries: Object.entries(next).map(([feature_key, access]) => ({ feature_key, access })) } });
      toast.success("Modèle appliqué au compte");
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  if (!canLink) return <p className="text-sm text-muted-foreground">{agent.user_id ? "Fiche liée à un compte utilisateur." : "Aucun compte lié."} Seul le chef de service peut gérer ce lien.</p>;
  return (
    <div className="space-y-2 text-sm">
      <SearchableSelect value={agent.user_id ?? ""} onChange={(e: any) => link(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
        <option value="">— Aucun compte —</option>
        {accountChoices.map((u) => <option key={u.id} value={u.id}>{[u.prenom, u.nom].filter(Boolean).join(" ") || "Compte"}</option>)}
      </SearchableSelect>
      {isAdmin && linked && (
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="softInfo">Postes du compte : {(linked.postes ?? []).map((c: string) => templates.postes.find((p) => p.code === c)?.libelle ?? c).join(", ") || "—"}</Badge>
          <Badge variant="softNeutral">Fonction : {agent.fonction || "—"}</Badge>
          <Button size="sm" variant="outline" disabled={busy} onClick={apply}>Appliquer le modèle de permissions</Button>
        </div>
      )}
      {isAdmin && <Link to="/admin/postes" className="text-xs font-semibold text-primary">Gérer les postes et rôles</Link>}
    </div>
  );
}
