import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, Trash2, UserPlus, ShieldAlert } from "lucide-react";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { listAppUsers, createAppUser, updateUserRole, updateAppUser, deleteAppUser } from "@/lib/admin-users.functions";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Pencil } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/utilisateurs")({
  head: () => ({ meta: [{ title: "Utilisateurs — CHIRPED" }] }),
  component: AdminUsersPage,
});

const ROLES = ["administrateur", "chirurgien", "infirmier", "secretaire"] as const;
type Role = (typeof ROLES)[number];

function AdminUsersPage() {
  const { user } = useAuth();
  const { roles, loading: rolesLoading } = useRoles(user?.id);
  const isAdmin = roles.includes("administrateur");

  const list = useServerFn(listAppUsers);
  const create = useServerFn(createAppUser);
  const updRole = useServerFn(updateUserRole);
  const updUser = useServerFn(updateAppUser);
  const del = useServerFn(deleteAppUser);
  const qc = useQueryClient();

  const { data: users, isLoading } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => list(),
    enabled: isAdmin,
  });

  const createMut = useMutation({
    mutationFn: (vars: { email: string; password: string; prenom: string; nom: string; role: Role }) => create({ data: vars }),
    onSuccess: () => { toast.success("Utilisateur créé"); qc.invalidateQueries({ queryKey: ["admin-users"] }); resetForm(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const roleMut = useMutation({
    mutationFn: (vars: { userId: string; role: Role }) => updRole({ data: vars }),
    onSuccess: () => { toast.success("Rôle mis à jour"); qc.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const delMut = useMutation({
    mutationFn: (userId: string) => del({ data: { userId } }),
    onSuccess: () => { toast.success("Utilisateur supprimé"); qc.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const editMut = useMutation({
    mutationFn: (vars: { userId: string; email?: string; password?: string; prenom?: string; nom?: string; role?: Role }) => updUser({ data: vars }),
    onSuccess: () => { toast.success("Utilisateur mis à jour"); qc.invalidateQueries({ queryKey: ["admin-users"] }); setEditing(null); },
    onError: (e: Error) => toast.error(e.message),
  });

  const [editing, setEditing] = useState<null | { id: string; email: string; prenom: string; nom: string; role: Role; password: string; showPwd: boolean }>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [role, setRole] = useState<Role>("secretaire");
  const [showPwd, setShowPwd] = useState(false);

  function resetForm() {
    setEmail(""); setPassword(""); setPrenom(""); setNom(""); setRole("secretaire"); setShowPwd(false);
  }

  if (rolesLoading) return <div className="text-sm text-muted-foreground">Chargement…</div>;
  if (!isAdmin) {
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
        <p className="text-sm text-muted-foreground">Créer et gérer les comptes du service.</p>
      </div>

      <div className="rounded-lg border bg-card p-5">
        <h2 className="mb-4 flex items-center gap-2 text-base font-semibold"><UserPlus className="h-4 w-4" /> Nouveau compte</h2>
        <form
          onSubmit={(e) => { e.preventDefault(); createMut.mutate({ email, password, prenom, nom, role }); }}
          className="grid grid-cols-1 gap-3 md:grid-cols-2"
        >
          <Field label="Prénom" value={prenom} onChange={setPrenom} required />
          <Field label="Nom" value={nom} onChange={setNom} required />
          <Field label="Email" type="email" value={email} onChange={setEmail} required />
          <PasswordField label="Mot de passe" value={password} onChange={setPassword} show={showPwd} onToggle={() => setShowPwd((s) => !s)} />
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Rôle</span>
            <select value={role} onChange={(e) => setRole(e.target.value as Role)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          <div className="flex items-end">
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
                  <th className="px-4 py-2">Rôle</th>
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users?.map((u) => (
                  <tr key={u.id} className="border-t">
                    <td className="px-4 py-2">{u.email}</td>
                    <td className="px-4 py-2">{[u.prenom, u.nom].filter(Boolean).join(" ") || "—"}</td>
                    <td className="px-4 py-2">
                      <select
                        value={u.roles[0] ?? "secretaire"}
                        onChange={(e) => roleMut.mutate({ userId: u.id, role: e.target.value as Role })}
                        className="rounded-md border bg-background px-2 py-1 text-xs"
                      >
                        {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-2 text-right">
                      <button
                        onClick={() => { if (confirm(`Supprimer ${u.email} ?`)) delMut.mutate(u.id); }}
                        disabled={u.id === user?.id}
                        className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Supprimer
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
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
