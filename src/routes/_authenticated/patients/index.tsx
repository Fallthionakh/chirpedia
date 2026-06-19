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
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(async () => {
      let req = supabase.from("patients").select("id,numero_dossier,prenom,nom,sexe,date_naissance,tranche_age,date_enregistrement").order("date_enregistrement", { ascending: false }).limit(200);
      if (q.trim()) {
        const term = `%${q.trim()}%`;
        req = req.or(`prenom.ilike.${term},nom.ilike.${term},numero_dossier.ilike.${term},ancien_numero_dossier.ilike.${term},telephone_parent.ilike.${term},telephone_urgence.ilike.${term}`);
      }
      const { data } = await req;
      setPatients(data ?? []);
      setLoading(false);
    }, 200);
    return () => clearTimeout(t);
  }, [q]);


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

      <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">N° dossier</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Sexe</th>
              <th className="px-4 py-3">Âge</th>
              <th className="px-4 py-3">Date d'enregistrement</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && patients.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">Aucun patient trouvé.</td></tr>}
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
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
