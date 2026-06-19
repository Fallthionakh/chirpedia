import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, Trash2, UserPlus, ShieldAlert, Pencil } from "lucide-react";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { listAppUsers, createAppUser, updateAppUser, deleteAppUser } from "@/lib/admin-users.functions";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ROLES, ROLE_LABELS, ROLE_DESCRIPTIONS, type AppRole } from "@/lib/permissions";

export const Route = createFileRoute("/_authenticated/admin/utilisateurs")({
  head: () => ({ meta: [{ title: "Utilisateurs — CHIRPED" }] }),
  component: AdminUsersPage,
});

function AdminUsersPage() {
  const { user } = useAuth();
  const { loading: rolesLoading, can } = useRoles(user?.id);
  const allowed = can("admin.users");

  const list = useServerFn(listAppUsers);
  const create = useServerFn(createAppUser);
  const updUser = useServerFn(updateAppUser);
  const del = useServerFn(deleteAppUser);
  const qc = useQueryClient();

  const { data: users, isLoading } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => list(),
    enabled: allowed,
  });

  const createMut = useMutation({
    mutationFn: (vars: { email: string; password: string; prenom: string; nom: string; roles: AppRole[] }) => create({ data: vars }),
    onSuccess: () => { toast.success("Utilisateur créé"); qc.invalidateQueries({ queryKey: ["admin-users"] }); resetForm(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const delMut = useMutation({
    mutationFn: (userId: string) => del({ data: { userId } }),
    onSuccess: () => { toast.success("Utilisateur supprimé"); qc.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const editMut = useMutation({
    mutationFn: (vars: { userId: string; email?: string; password?: string; prenom?: string; nom?: string; roles?: AppRole[] }) => updUser({ data: vars }),
    onSuccess: () => { toast.success("Utilisateur mis à jour"); qc.invalidateQueries({ queryKey: ["admin-users"] }); setEditing(null); },
    onError: (e: Error) => toast.error(e.message),
  });

  const [editing, setEditing] = useState<null | { id: string; email: string; prenom: string; nom: string; roles: AppRole[]; password: string; showPwd: boolean }>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [selRoles, setSelRoles] = useState<AppRole[]>(["secretaire"]);
  const [showPwd, setShowPwd] = useState(false);

  function resetForm() {
    setEmail(""); setPassword(""); setPrenom(""); setNom(""); setSelRoles(["secretaire"]); setShowPwd(false);
  }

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
        <p className="text-sm text-muted-foreground">Créer, modifier et attribuer un ou plusieurs rôles aux comptes du service.</p>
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
      </div>

      <div className="rounded-lg border bg-card p-5">
        <h2 className="mb-4 flex items-center gap-2 text-base font-semibold"><UserPlus className="h-4 w-4" /> Nouveau compte</h2>
        <form
          onSubmit={(e) => { e.preventDefault(); createMut.mutate({ email, password, prenom, nom, roles: selRoles }); }}
          className="grid grid-cols-1 gap-3 md:grid-cols-2"
        >
          <Field label="Prénom" value={prenom} onChange={setPrenom} required />
          <Field label="Nom" value={nom} onChange={setNom} required />
          <Field label="Email" type="email" value={email} onChange={setEmail} required />
          <PasswordField label="Mot de passe" value={password} onChange={setPassword} show={showPwd} onToggle={() => setShowPwd((s) => !s)} />
          <div className="md:col-span-2">
            <RolesPicker value={selRoles} onChange={setSelRoles} />
          </div>
          <div className="flex items-end md:col-span-2">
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
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">Email</th>
                  <th className="px-4 py-2">Nom</th>
                  <th className="px-4 py-2">Rôles</th>
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users?.map((u) => (
                  <tr key={u.id} className="border-t">
                    <td className="px-4 py-2">{u.email}</td>
                    <td className="px-4 py-2">{[u.prenom, u.nom].filter(Boolean).join(" ") || "—"}</td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.length === 0 ? <span className="text-xs text-muted-foreground">—</span> : u.roles.map((r) => (
                          <span key={r} className="rounded-md border bg-muted/40 px-2 py-0.5 text-xs">{ROLE_LABELS[r as AppRole] ?? r}</span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-2 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => setEditing({
                            id: u.id,
                            email: u.email ?? "",
                            prenom: u.prenom ?? "",
                            nom: u.nom ?? "",
                            roles: (u.roles as AppRole[]).length ? (u.roles as AppRole[]) : ["secretaire"],
                            password: "",
                            showPwd: false,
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
        <DialogContent className="max-w-2xl">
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
                  roles: editing.roles,
                  ...(editing.password ? { password: editing.password } : {}),
                });
              }}
              className="grid grid-cols-1 gap-3 md:grid-cols-2"
            >
              <Field label="Prénom" value={editing.prenom} onChange={(v) => setEditing({ ...editing, prenom: v })} />
              <Field label="Nom" value={editing.nom} onChange={(v) => setEditing({ ...editing, nom: v })} />
              <Field label="Email" type="email" value={editing.email} onChange={(v) => setEditing({ ...editing, email: v })} required />
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium">Nouveau mot de passe (optionnel)</span>
                <div className="relative">
                  <input
                    type={editing.showPwd ? "text" : "password"}
                    value={editing.password}
                    onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                    minLength={6}
                    placeholder="Laisser vide pour conserver"
                    className="w-full rounded-md border bg-background px-3 py-2 pr-10 text-sm outline-none focus:ring-2 focus:ring-ring"
                  />
                  <button type="button" onClick={() => setEditing({ ...editing, showPwd: !editing.showPwd })} className="absolute inset-y-0 right-2 flex items-center text-muted-foreground hover:text-foreground">
                    {editing.showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>
              <div className="md:col-span-2">
                <RolesPicker value={editing.roles} onChange={(rs) => setEditing({ ...editing, roles: rs })} />
              </div>
              <DialogFooter className="md:col-span-2">
                <button type="button" onClick={() => setEditing(null)} className="rounded-md border px-4 py-2 text-sm">Annuler</button>
                <button type="submit" disabled={editMut.isPending} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60">
                  {editMut.isPending ? "Enregistrement…" : "Enregistrer"}
                </button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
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

function Field({ label, value, onChange, type = "text", required }: { label: string; value: string; onChange: (v: string) => void; type?: string; required?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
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
          className="w-full rounded-md border bg-background px-3 py-2 pr-10 text-sm outline-none focus:ring-2 focus:ring-ring"
        />
        <button type="button" onClick={onToggle} aria-label={show ? "Masquer" : "Afficher"} className="absolute inset-y-0 right-2 flex items-center text-muted-foreground hover:text-foreground">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </label>
  );
}
