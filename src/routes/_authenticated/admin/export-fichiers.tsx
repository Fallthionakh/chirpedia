import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { exportFichiersSignes } from "@/lib/export-fichiers.functions";

/** OUTIL TEMPORAIRE DE MIGRATION — page non listée dans le menu, réservée aux administrateurs. */
export const Route = createFileRoute("/_authenticated/admin/export-fichiers")({
  head: () => ({ meta: [{ title: "Export des fichiers (migration) — CHIRPEDIA" }, { name: "robots", content: "noindex" }] }),
  component: ExportFichiersPage,
});

function ExportFichiersPage() {
  const exporter = useServerFn(exportFichiersSignes);
  const [etat, setEtat] = useState<string>("");
  const [enCours, setEnCours] = useState(false);

  async function lancer() {
    setEnCours(true);
    setEtat("Préparation de la liste des fichiers…");
    try {
      const res = await exporter();
      const blob = new Blob([JSON.stringify(res)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "fichiers-chirped.json";
      a.click();
      URL.revokeObjectURL(a.href);
      setEtat(`Terminé : ${res.total} fichiers. Le fichier « fichiers-chirped.json » a été téléchargé.`);
    } catch (e) {
      setEtat("Erreur : " + ((e as Error).message ?? String(e)));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4 rounded-lg border bg-card p-6">
      <h1 className="text-lg font-semibold">Export des fichiers (migration)</h1>
      <p className="text-sm text-muted-foreground">
        Outil temporaire : génère la liste de tous les fichiers de CHIRPED avec des liens de téléchargement valables 6 heures,
        pour les transférer vers la nouvelle base. Réservé aux administrateurs.
      </p>
      <Button onClick={lancer} disabled={enCours}>
        <Download className="mr-2 h-4 w-4" /> Générer la liste des fichiers
      </Button>
      {etat && <p className="text-sm">{etat}</p>}
    </div>
  );
}
