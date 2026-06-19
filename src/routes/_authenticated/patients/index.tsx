import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Eye, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { ageDisplay, formatDate } from "@/lib/medical";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/patients/")({
  head: () => ({ meta: [{ title: "Patients — CHIRPED" }] }),
  component: PatientsList,
});

type Patient = { id: string; numero_dossier: string; prenom: string; nom: string; sexe: string; date_naissance: string | null; tranche_age: string | null; date_enregistrement: string };

function PatientsList() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [q, setQ] = useState("");
  const [sexe, setSexe] = useState<"tous" | "M" | "F">("tous");
  const [tranche, setTranche] = useState<string>("toutes");
  const [debut, setDebut] = useState("");
  const [fin, setFin] = useState("");
  const [loading, setLoading] = useState(true);
  const [toDelete, setToDelete] = useState<Patient | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isAdmin } = useRoles(user?.id);

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(async () => {
      let req = supabase.from("patients").select("id,numero_dossier,prenom,nom,sexe,date_naissance,tranche_age,date_enregistrement").order("date_enregistrement", { ascending: false }).limit(500);
      if (q.trim()) {
        const term = `%${q.trim()}%`;
        req = req.or(`prenom.ilike.${term},nom.ilike.${term},numero_dossier.ilike.${term},ancien_numero_dossier.ilike.${term},telephone_parent.ilike.${term},telephone_urgence.ilike.${term}`);
      }
      if (sexe !== "tous") req = req.eq("sexe", sexe);
      if (tranche !== "toutes") req = req.eq("tranche_age", tranche);
      if (debut) req = req.gte("date_enregistrement", debut);
      if (fin) req = req.lte("date_enregistrement", fin);
      const { data } = await req;
      setPatients(data ?? []);
      setLoading(false);
    }, 200);
    return () => clearTimeout(t);
  }, [q, sexe, tranche, debut, fin, reloadKey]);

  async function handleDelete() {
    if (!toDelete) return;
    setDeleting(true);
    const { error } = await supabase.from("patients").delete().eq("id", toDelete.id);
    setDeleting(false);
    if (error) {
      toast.error("Suppression impossible", { description: error.message });
      return;
    }
    toast.success(`Dossier de ${toDelete.prenom} ${toDelete.nom} supprimé.`);
    setToDelete(null);
    setReloadKey((k) => k + 1);
  }

  const resetFiltres = () => { setSexe("tous"); setTranche("toutes"); setDebut(""); setFin(""); };
  const hasFiltres = sexe !== "tous" || tranche !== "toutes" || !!debut || !!fin;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Patients</h1>
          <p className="text-sm text-muted-foreground">{patients.length} patient{patients.length > 1 ? "s" : ""}.</p>
        </div>
        <Link to="/patients/nouveau" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          <Plus className="h-4 w-4" /> Nouveau patient
        </Link>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Rechercher par nom, prénom, n° de dossier ou téléphone…"
          className="w-full rounded-md border bg-card py-2.5 pl-9 pr-3 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring"
        />
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
        <label className="block"><span className="mb-1 block text-xs font-medium">Sexe</span>
          <select value={sexe} onChange={(e) => setSexe(e.target.value as "tous" | "M" | "F")} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="tous">Tous</option><option value="M">Garçon</option><option value="F">Fille</option>
          </select>
        </label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Tranche d'âge</span>
          <select value={tranche} onChange={(e) => setTranche(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="toutes">Toutes</option>
            <option value="nouveau_ne">Nouveau-né</option>
            <option value="nourrisson">Nourrisson</option>
            <option value="petit_enfant">Petit enfant</option>
            <option value="grand_enfant">Grand enfant</option>
            <option value="adolescent">Adolescent</option>
          </select>
        </label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Enregistré du</span>
          <input type="date" value={debut} onChange={(e) => setDebut(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" />
        </label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Au</span>
          <input type="date" value={fin} onChange={(e) => setFin(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" />
        </label>
        {hasFiltres && <button onClick={resetFiltres} className="rounded-md border px-3 py-2 text-sm hover:bg-accent">Réinitialiser</button>}
      </div>

      <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">N° dossier</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Sexe</th>
              <th className="px-4 py-3">Âge</th>
              <th className="px-4 py-3">Date d'enregistrement</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading && <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && patients.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">Aucun patient trouvé.</td></tr>}
            {patients.map((p) => (
              <tr key={p.id} className="hover:bg-accent/40">
                <td className="px-4 py-3 font-mono text-xs">{p.numero_dossier}</td>
                <td className="px-4 py-3">
                  <Link to="/patients/$id" params={{ id: p.id }} className="font-medium text-primary hover:underline">
                    {p.prenom} {p.nom}
                  </Link>
                </td>
                <td className="px-4 py-3">{p.sexe === "M" ? "Garçon" : "Fille"}</td>
                <td className="px-4 py-3">{ageDisplay(p)}</td>
                <td className="px-4 py-3 text-muted-foreground">{formatDate(p.date_enregistrement)}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => navigate({ to: "/patients/$id/dossier", params: { id: p.id } })}
                      title="Voir le dossier"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate({ to: "/patients/$id", params: { id: p.id } })}
                      title="Modifier"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setToDelete(p)}
                        title="Supprimer"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce dossier patient ?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete && (
                <>
                  Vous êtes sur le point de supprimer définitivement le dossier de{" "}
                  <strong>{toDelete.prenom} {toDelete.nom}</strong> (N° {toDelete.numero_dossier}).
                  Cette action est irréversible et supprimera également les données médicales associées.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); handleDelete(); }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Suppression…" : "Supprimer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
