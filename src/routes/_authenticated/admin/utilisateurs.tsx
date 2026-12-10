import { upperName } from "@/lib/patient-name";
import { SmartSearch, matchesQuery } from "@/components/SmartSearch";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, Trash2, UserPlus, ShieldAlert, Pencil, Power, PowerOff, Circle, UserCircle2, Lock, Edit3 } from "lucide-react";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  listAppUsers, createAppUser, updateAppUser, deleteAppUser,
  setUserActive, listFeaturePermissions, setFeaturePermissions,
} from "@/lib/admin-users.functions";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ROLES, ROLE_LABELS, ROLE_DESCRIPTIONS, type AppRole } from "@/lib/permissions";
import { FEATURES, FEATURE_GROUPS } from "@/lib/features-catalog";
import { effectiveRoles, type PosteRow } from "@/lib/postes";
import { FeaturePermissionsMatrix, deriveFromRoles, type PermissionMap } from "@/components/FeaturePermissionsMatrix";
import { usePermissionTemplates } from "@/hooks/use-permission-templates";
import { applyTemplates } from "@/lib/permission-templates";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/admin/utilisateurs")({
  head: () => ({ meta: [{ title: "Utilisateurs — CHIRPED" }] }),
  component: AdminUsersPage,
});

function formatDateTime(iso: string | null) {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
  } catch { return "—"; }
}
function formatDuration(sec: number | null) {
  if (sec == null) return "—";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h} h ${String(m).padStart(2, "0")} min`;
  if (m > 0) return `${m} min`;
  return `${sec}s`;
}

function AdminUsersPage() {
  const { user } = useAuth();
  const { loading: rolesLoading, can } = useRoles(user?.id);
  const allowed = can("admin.users");

  const list = useServerFn(listAppUsers);
  const create = useServerFn(createAppUser);
  const updUser = useServerFn(updateAppUser);
  const del = useServerFn(deleteAppUser);
  const activate = useServerFn(setUserActive);
  const listPerms = useServerFn(listFeaturePermissions);
  const savePerms = useServerFn(setFeaturePermissions);
  const qc = useQueryClient();
  const templates = usePermissionTemplates();
  const labelsOf = (codes: readonly string[] | undefined) => (codes ?? []).map((c) => templates.postes.find((p) => p.code === c)?.libelle ?? c);

  const { data: users, isLoading } = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      // N'appelle la fonction serveur protégée que si un jeton est disponible
      const { data: s } = await supabase.auth.getSession();
      if (!s.session?.access_token) return [];
      return await list();
    },
    enabled: allowed && !!user?.id,
    retry: false,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  const createMut = useMutation({
    mutationFn: (vars: { email: string; password: string; prenom: string; nom: string; postes: string[]; roles: AppRole[]; permissions?: { feature_key: string; access: "none" | "read" | "write" }[] }) => create({ data: vars }),
    onSuccess: () => { toast.success("Utilisateur créé"); qc.invalidateQueries({ queryKey: ["admin-users"] }); resetForm(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const delMut = useMutation({
    mutationFn: (userId: string) => del({ data: { userId } }),
    onSuccess: () => { toast.success("Utilisateur supprimé"); qc.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const activateMut = useMutation({
    mutationFn: (v: { userId: string; active: boolean }) => activate({ data: v }),
    onSuccess: (_, v) => { toast.success(v.active ? "Utilisateur activé" : "Utilisateur désactivé"); qc.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const editMut = useMutation({
    mutationFn: async (vars: { userId: string; email?: string; password?: string; prenom?: string; nom?: string; postes?: string[]; roles?: AppRole[]; permissions?: PermissionMap }) => {
      const isSelf = vars.userId === user?.id;
      await updUser({ data: isSelf
        ? { userId: vars.userId, prenom: vars.prenom, nom: vars.nom }
        : { userId: vars.userId, email: vars.email, password: vars.password, prenom: vars.prenom, nom: vars.nom, postes: vars.postes, roles: vars.roles }
      });
      if (vars.permissions && !isSelf) {
        const entries = Object.entries(vars.permissions).map(([feature_key, access]) => ({ feature_key, access }));
        await savePerms({ data: { userId: vars.userId, entries } });
      }
    },
    onSuccess: () => { toast.success("Utilisateur mis à jour"); qc.invalidateQueries({ queryKey: ["admin-users"] }); setEditing(null); },
    onError: (e: Error) => toast.error(e.message),
  });

  const [uq, setUq] = useState("");
  const [editing, setEditing] = useState<null | { id: string; email: string; prenom: string; nom: string; postes: string[]; roles: AppRole[]; password: string; showPwd: boolean; permissions: PermissionMap }>(null);

  // charger permissions à l'ouverture
  useEffect(() => {
    if (!editing) return;
    let cancel = false;
    listPerms({ data: { userId: editing.id } }).then((rows) => {
      if (cancel) return;
      const base = deriveFromRoles(editing.roles);
      for (const r of rows) base[r.feature_key] = r.access;
      setEditing((prev) => (prev && prev.id === editing.id ? { ...prev, permissions: base } : prev));
    }).catch(() => {});
    return () => { cancel = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [postes, setPostes] = useState<string[]>([]);
  const [selRoles, setSelRoles] = useState<AppRole[]>(["secretaire"]);
  const [showPwd, setShowPwd] = useState(false);
  const [newPerms, setNewPerms] = useState<PermissionMap>(() => deriveFromRoles(["secretaire"]));

  // Re-derive permissions when roles change during creation
  // Rôles + modèle du poste (le modèle ajoute des accès, sans en retirer)
  const rolesWith = (rs: AppRole[], codes: string[]) => effectiveRoles(rs, templates.postes.filter((p) => codes.includes(p.code))) as AppRole[];
  useEffect(() => { setNewPerms(applyTemplates(deriveFromRoles(rolesWith(selRoles, postes)), templates.forPostes(postes))); }, [selRoles, postes, templates.postes]);

  function resetForm() {
    setEmail(""); setPassword(""); setPrenom(""); setNom(""); setPostes([]); setSelRoles(["secretaire"]); setShowPwd(false); setNewPerms(deriveFromRoles(["secretaire"]));
  }

  // Profile viewer state
  const [profileUser, setProfileUser] = useState<null | { id: string; email: string | null; prenom: string | null; nom: string | null; roles: AppRole[]; is_active: boolean; online: boolean; last_login_at: string | null; last_session_seconds: number | null; created_at: string | null }>(null);
  const [profilePerms, setProfilePerms] = useState<PermissionMap>({});
  useEffect(() => {
    if (!profileUser) return;
    let cancel = false;
    const base = deriveFromRoles(profileUser.roles);
    listPerms({ data: { userId: profileUser.id } }).then((rows) => {
      if (cancel) return;
      for (const r of rows) base[r.feature_key] = r.access;
      setProfilePerms({ ...base });
    }).catch(() => { if (!cancel) setProfilePerms(base); });
    return () => { cancel = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileUser?.id]);

  if (rolesLoading) return <div className="text-sm text-muted-foreground">Chargement…</div>;
  if (!allowed) {
    return (
      <div className="mx-auto max-w-md rounded-lg border bg-card p-6 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-destructive" />
        <h1 className="mt-3 text-lg font-semibold">Accès refusé</h1>
        <p className="mt-1 text-sm text-muted-foreground">Cette page est réservée aux administrateurs.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Gestion des utilisateurs</h1>
        <div className="mt-1 flex flex-wrap gap-2"><Link to="/admin/postes" className="inline-block rounded-md bg-primary/10 px-3 py-1 text-sm font-bold text-primary">Postes et rôles</Link><Link to="/admin/modeles-permissions" className="inline-block rounded-md bg-primary/10 px-3 py-1 text-sm font-bold text-primary">Modèles de permissions</Link></div>
        <p className="text-sm text-muted-foreground">Créer, modifier, activer/désactiver et attribuer des rôles ou permissions fines aux comptes.</p>
      </div>

      <div className="rounded-lg border bg-card p-5">
        <h2 className="mb-3 text-base font-semibold">Rôles disponibles</h2>
        <div className="grid grid-cols-1 gap-2 text-sm md:grid-cols-2">
          {ROLES.map((r) => (
            <div key={r} className="rounded-md border bg-background/40 p-3">
              <div className="font-medium">{ROLE_LABELS[r]}</div>
              <div className="text-xs text-muted-foreground">{ROLE_DESCRIPTIONS[r]}</div>
            </div>
          ))}
        </div>
        <h2 className="mb-2 mt-5 text-base font-semibold">Postes</h2>
        <div className="flex flex-wrap gap-2">
          {templates.postes.filter((p) => p.actif).map((p) => (
            <span key={p.id} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">{p.libelle}</span>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Chaque poste confère ses rôles, permissions et responsabilités RH. Un compte peut cumuler plusieurs postes. <Link to="/admin/postes" className="font-semibold text-primary">Gérer les postes et rôles</Link></p>
      </div>

      <div className="rounded-lg border bg-card p-5">
        <h2 className="mb-4 flex items-center gap-2 text-base font-semibold"><UserPlus className="h-4 w-4" /> Nouveau compte</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const entries = Object.entries(newPerms).map(([feature_key, access]) => ({ feature_key, access: access as "none" | "read" | "write" }));
            createMut.mutate({ email, password, prenom, nom, postes, roles: selRoles, permissions: entries });
          }}
        >
          <Tabs defaultValue="infos">
            <TabsList>
              <TabsTrigger value="infos">Informations</TabsTrigger>
              <TabsTrigger value="roles">Rôles</TabsTrigger>
              <TabsTrigger value="perms">Permissions</TabsTrigger>
            </TabsList>
            <TabsContent value="infos" className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              <Field label="Prénom" value={prenom} onChange={(v) => setPrenom(upperName(v))} required />
              <Field label="Nom" value={nom} onChange={(v) => setNom(upperName(v))} required />
              <Field label="Email" type="email" value={email} onChange={setEmail} required />
              <PasswordField label="Mot de passe" value={password} onChange={setPassword} show={showPwd} onToggle={() => setShowPwd((s) => !s)} />
            </TabsContent>
            <TabsContent value="roles" className="mt-4 space-y-4">
              <PostesPicker value={postes} onChange={setPostes} postes={templates.postes} />
              <RolesPicker value={selRoles} onChange={setSelRoles} />
            </TabsContent>
            <TabsContent value="perms" className="mt-4">
              <FeaturePermissionsMatrix value={newPerms} onChange={setNewPerms} roles={selRoles} />
            </TabsContent>
          </Tabs>
          <div className="mt-4 flex items-end">
            <button type="submit" disabled={createMut.isPending} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
              {createMut.isPending ? "Création…" : "Créer le compte"}
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-lg border bg-card">
        <div className="border-b p-4 text-base font-semibold">Comptes ({users?.length ?? 0})</div>
        {isLoading ? (
          <div className="p-4 text-sm text-muted-foreground">Chargement…</div>
        ) : (
          <div className="overflow-x-auto">
            <div className="p-2"><SmartSearch value={uq} onSubmit={setUq} placeholder="Rechercher : nom, prénom, email, rôle…" /></div>
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Email</th>
                  <th className="px-4 py-2">Nom</th>
                  <th className="px-4 py-2">Poste</th>
                  <th className="px-4 py-2">Rôles</th>
                  <th className="px-4 py-2">Statut</th>
                  <th className="px-4 py-2">Dernière connexion</th>
                  <th className="px-4 py-2">Durée session</th>
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users?.filter((u) => matchesQuery([u.email, u.prenom, u.nom, labelsOf(u.postes), (u as { roles?: string[] }).roles?.map((r) => ROLE_LABELS[r as AppRole] ?? r)], uq)).map((u) => (
                  <tr key={u.id} className="border-t">
                    <td className="px-4 py-2">{u.email}</td>
                    <td className="px-4 py-2">{[u.prenom, u.nom].filter(Boolean).join(" ") || "—"}</td>
                    <td className="px-4 py-2 text-xs">{labelsOf(u.postes).join(", ") || "—"}</td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.length === 0 ? <span className="text-xs text-muted-foreground">—</span> : u.roles.map((r) => (
                          <span key={r} className="rounded-md border bg-muted/40 px-2 py-0.5 text-xs">{ROLE_LABELS[r as AppRole] ?? r}</span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        {u.is_active ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600">
                            <Circle className="h-2 w-2 fill-current" /> Actif
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                            <Circle className="h-2 w-2 fill-current" /> Inactif
                          </span>
                        )}
                        {u.online && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-600">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" /> en ligne
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2 text-xs">{formatDateTime(u.last_login_at)}</td>
                    <td className="px-4 py-2 text-xs">{formatDuration(u.last_session_seconds)}</td>
                    <td className="px-4 py-2 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => activateMut.mutate({ userId: u.id, active: !u.is_active })}
                          disabled={u.id === user?.id}
                          title={u.is_active ? "Désactiver" : "Activer"}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs disabled:opacity-40 ${u.is_active ? "hover:bg-amber-500/10 hover:text-amber-600" : "hover:bg-emerald-500/10 hover:text-emerald-600"}`}
                        >
                          {u.is_active ? <><PowerOff className="h-3.5 w-3.5" /> Désactiver</> : <><Power className="h-3.5 w-3.5" /> Activer</>}
                        </button>
                        <button
                          onClick={() => setProfileUser({
                            id: u.id,
                            email: u.email ?? null,
                            prenom: u.prenom ?? null,
                            nom: u.nom ?? null,
                            roles: (u.roles as AppRole[]),
                            is_active: !!u.is_active,
                            online: !!u.online,
                            last_login_at: u.last_login_at,
                            last_session_seconds: u.last_session_seconds,
                            created_at: u.created_at ?? null,
                          })}
                          className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-muted"
                        >
                          <UserCircle2 className="h-3.5 w-3.5" /> Profil
                        </button>
                        <button
                          onClick={() => setEditing({
                            id: u.id,
                            email: u.email ?? "",
                            prenom: u.prenom ?? "",
                            nom: u.nom ?? "",
                            postes: u.postes ?? [],
                            roles: (u.roles as AppRole[]).length || (u.postes ?? []).length ? (u.roles as AppRole[]) : ["secretaire"],
                            password: "",
                            showPwd: false,
                            permissions: deriveFromRoles((u.roles as AppRole[]).length ? (u.roles as AppRole[]) : ["secretaire"]),
                          })}
                          className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-muted"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Modifier
                        </button>
                        <button
                          onClick={() => { if (confirm(`Supprimer ${u.email} ?`)) delMut.mutate(u.id); }}
                          disabled={u.id === user?.id}
                          className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Supprimer
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Modifier l'utilisateur</DialogTitle>
          </DialogHeader>
          {editing && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                editMut.mutate({
                  userId: editing.id,
                  email: editing.email,
                  prenom: editing.prenom,
                  nom: editing.nom,
                  postes: editing.postes,
                  roles: editing.roles,
                  permissions: editing.permissions,
                  ...(editing.password ? { password: editing.password } : {}),
                });
              }}
            >
              {editing.id === user?.id && (
                <div className="mb-4 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-foreground">
                  Protection du compte administrateur : vos identifiants, rôles et permissions ne peuvent pas être modifiés ici.
                </div>
              )}
              <Tabs defaultValue="infos">
                <TabsList>
                  <TabsTrigger value="infos">Informations</TabsTrigger>
                  <TabsTrigger value="roles">Rôles</TabsTrigger>
                  <TabsTrigger value="perms">Permissions</TabsTrigger>
                </TabsList>

                <TabsContent value="infos" className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <Field label="Prénom" value={editing.prenom} onChange={(v) => setEditing({ ...editing, prenom: upperName(v) })} />
                  <Field label="Nom" value={editing.nom} onChange={(v) => setEditing({ ...editing, nom: upperName(v) })} />
                  <Field label="Email" type="email" value={editing.email} onChange={(v) => setEditing({ ...editing, email: v })} required disabled={editing.id === user?.id} />
                  {editing.id !== user?.id && <label className="block">
                    <span className="mb-1.5 block text-sm font-medium">Nouveau mot de passe (optionnel)</span>
                    <div className="relative">
                      <input
                        type={editing.showPwd ? "text" : "password"}
                        value={editing.password}
                        onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                        minLength={6}
                        placeholder="Laisser vide pour conserver"
                        autoComplete="new-password"
                        name="new-user-password"
                        className="w-full rounded-md border bg-background px-3 py-2 pr-10 text-sm outline-none focus:ring-2 focus:ring-ring"
                      />
                      <button type="button" onClick={() => setEditing({ ...editing, showPwd: !editing.showPwd })} className="absolute inset-y-0 right-2 flex items-center text-muted-foreground hover:text-foreground">
                        {editing.showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </label>}
                </TabsContent>

                <TabsContent value="roles" className="mt-4 space-y-4">
                  {editing.id === user?.id
                    ? <p className="text-sm text-muted-foreground">Vos postes et rôles administratifs sont protégés.</p>
                    : <><PostesPicker value={editing.postes} postes={templates.postes} onChange={(v) => setEditing({ ...editing, postes: v, permissions: applyTemplates(deriveFromRoles(rolesWith(editing.roles, v)), templates.forPostes(v)) })} /><RolesPicker
                        value={editing.roles}
                        onChange={(rs) => setEditing({ ...editing, roles: rs, permissions: applyTemplates(deriveFromRoles(rolesWith(rs, editing.postes)), templates.forPostes(editing.postes)) })}
                      /></>}
                </TabsContent>

                <TabsContent value="perms" className="mt-4">
                  {editing.id === user?.id
                    ? <p className="text-sm text-muted-foreground">Vos permissions administratives sont protégées.</p>
                    : <FeaturePermissionsMatrix
                        value={editing.permissions}
                        onChange={(v) => setEditing({ ...editing, permissions: v })}
                        roles={editing.roles}
                      />}
                </TabsContent>
              </Tabs>

              <DialogFooter className="mt-4">
                <button type="button" onClick={() => setEditing(null)} className="rounded-md border px-4 py-2 text-sm">Annuler</button>
                <button type="submit" disabled={editMut.isPending} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
                  {editMut.isPending ? "Enregistrement…" : "Enregistrer"}
                </button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!profileUser} onOpenChange={(o) => !o && setProfileUser(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><UserCircle2 className="h-5 w-5" /> Profil utilisateur</DialogTitle>
          </DialogHeader>
          {profileUser && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-3 rounded-md border bg-muted/30 p-4 md:grid-cols-2">
                <InfoRow label="Nom" value={[profileUser.prenom, profileUser.nom].filter(Boolean).join(" ") || "—"} />
                <InfoRow label="Email" value={profileUser.email ?? "—"} />
                <InfoRow label="Statut" value={
                  <span className="inline-flex items-center gap-2">
                    {profileUser.is_active
                      ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600"><Circle className="h-2 w-2 fill-current" /> Actif</span>
                      : <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground"><Circle className="h-2 w-2 fill-current" /> Inactif</span>}
                    {profileUser.online && <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-600"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" /> en ligne</span>}
                  </span>
                } />
                <InfoRow label="Rôles" value={
                  <div className="flex flex-wrap gap-1">
                    {profileUser.roles.length === 0 ? <span className="text-xs text-muted-foreground">—</span> : profileUser.roles.map((r) => (
                      <span key={r} className="rounded-md border bg-background px-2 py-0.5 text-xs">{ROLE_LABELS[r] ?? r}</span>
                    ))}
                  </div>
                } />
                <InfoRow label="Dernière connexion" value={formatDateTime(profileUser.last_login_at)} />
                <InfoRow label="Durée dernière session" value={formatDuration(profileUser.last_session_seconds)} />
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-semibold">Fonctionnalités accessibles</h3>
                  <button
                    type="button"
                    onClick={() => {
                      const roles = profileUser.roles.length ? profileUser.roles : (["secretaire"] as AppRole[]);
                      setEditing({
                        id: profileUser.id,
                        email: profileUser.email ?? "",
                        prenom: profileUser.prenom ?? "",
                        nom: profileUser.nom ?? "",
                        postes: users?.find((x) => x.id === profileUser.id)?.postes ?? [],
                        roles,
                        password: "",
                        showPwd: false,
                        permissions: { ...profilePerms },
                      });
                      setProfileUser(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs hover:bg-muted"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Modifier les permissions
                  </button>
                </div>
                <div className="max-h-[50vh] overflow-y-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-muted/60 text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-left">Fonctionnalité</th>
                        <th className="px-3 py-2 text-left w-40">Accès</th>
                      </tr>
                    </thead>
                    <tbody>
                      {FEATURE_GROUPS.map((g) => {
                        const items = FEATURES.filter((f) => f.group === g);
                        const visible = items.filter((f) => (profilePerms[f.key] ?? "none") !== "none");
                        if (visible.length === 0) return null;
                        return (
                          <FeatureGroupRow key={g} group={g} items={visible} perms={profilePerms} />
                        );
                      })}
                      {Object.values(profilePerms).every((v) => v === "none") && (
                        <tr><td colSpan={2} className="px-3 py-4 text-center text-xs text-muted-foreground">Aucune fonctionnalité accessible.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
          <DialogFooter className="mt-4">
            <button type="button" onClick={() => setProfileUser(null)} className="rounded-md border px-4 py-2 text-sm">Fermer</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-sm">{value}</div>
    </div>
  );
}

function FeatureGroupRow({ group, items, perms }: { group: string; items: typeof FEATURES; perms: PermissionMap }) {
  return (
    <>
      <tr className="bg-muted/30">
        <td colSpan={2} className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{group}</td>
      </tr>
      {items.map((f) => {
        const lvl = perms[f.key] ?? "none";
        return (
          <tr key={f.key} className="border-t">
            <td className="px-3 py-2">{f.label}</td>
            <td className="px-3 py-2">
              {lvl === "write" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-600"><Edit3 className="h-3 w-3" /> Éditeur</span>
              ) : lvl === "read" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2 py-0.5 text-xs font-medium text-sky-600"><Lock className="h-3 w-3" /> Lecture seule</span>
              ) : (
                <span className="text-xs text-muted-foreground">—</span>
              )}
            </td>
          </tr>
        );
      })}
    </>
  );
}

function RolesPicker({ value, onChange }: { value: AppRole[]; onChange: (rs: AppRole[]) => void }) {
  function toggle(r: AppRole) {
    onChange(value.includes(r) ? value.filter((x) => x !== r) : [...value, r]);
  }
  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium">Rôles (un ou plusieurs)</span>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {ROLES.map((r) => (
          <label key={r} className={`flex items-start gap-2 rounded-md border p-2 text-sm cursor-pointer ${value.includes(r) ? "border-primary bg-primary/5" : "bg-background"}`}>
            <input type="checkbox" className="mt-0.5" checked={value.includes(r)} onChange={() => toggle(r)} />
            <span>
              <span className="block font-medium">{ROLE_LABELS[r]}</span>
              <span className="block text-xs text-muted-foreground">{ROLE_DESCRIPTIONS[r]}</span>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

function Field({ label, value, onChange, type = "text", required, disabled }: { label: string; value: string; onChange: (v: string) => void; type?: string; required?: boolean; disabled?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        disabled={disabled}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
      />
    </label>
  );
}

function PasswordField({ label, value, onChange, show, onToggle }: { label: string; value: string; onChange: (v: string) => void; show: boolean; onToggle: () => void }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <div className="relative">
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
          minLength={6}
          autoComplete="new-password"
          name="new-user-password"
          className="w-full rounded-md border bg-background px-3 py-2 pr-10 text-sm outline-none focus:ring-2 focus:ring-ring"
        />
        <button type="button" onClick={onToggle} aria-label={show ? "Masquer" : "Afficher"} className="absolute inset-y-0 right-2 flex items-center text-muted-foreground hover:text-foreground">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </label>
  );
}

function PostesPicker({ value, onChange, postes }: { value: string[]; onChange: (v: string[]) => void; postes: PosteRow[] }) {
  const toggle = (c: string) => onChange(value.includes(c) ? value.filter((x) => x !== c) : [...value, c]);
  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium">Postes (cumulables)</span>
      <div className="flex flex-wrap gap-2">
        {postes.filter((p) => p.actif || value.includes(p.code)).map((p) => {
          const on = value.includes(p.code);
          return (
            <button key={p.id} type="button" aria-pressed={on} onClick={() => toggle(p.code)} title={p.roles.length ? `Confère : ${p.roles.map((r) => ROLE_LABELS[r as AppRole] ?? r).join(", ")}` : undefined}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"}`}>
              {p.libelle}
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Les rôles, permissions et responsabilités RH des postes choisis s'ajoutent aux rôles ci-dessous.</p>
    </div>
  );
}
