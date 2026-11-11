import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Download, Eye, Pencil, Plus, Trash2 } from "lucide-react";
import { ageDisplay, formatDate, TRANCHES_AGE } from "@/lib/medical";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { useSoftDeleteCtx } from "@/components/DeleteReasonDialog";
import { downloadCsv } from "@/lib/csv-export";
import { SmartSearch } from "@/components/SmartSearch";
import { Highlight } from "@/components/Highlight";
import { BEST_MATCH_ROW_CLASS, bestScoreIndex, searchAndScore, type FieldSpec } from "@/lib/smart-search";
import { ListPagination } from "@/components/ListPagination";
import { useListPagination } from "@/hooks/use-list-pagination";
import { newestFirst } from "@/lib/list-pagination";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/patients/")({
  head: () => ({ meta: [{ title: "Patients — CHIRPEDIA" }, { name: "description", content: "Liste des patients CHIRPEDIA et recherche de dossiers." }, { property: "og:title", content: "Patients — CHIRPEDIA" }, { property: "og:description", content: "Consultez et recherchez les dossiers patients." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: PatientsList,
});

type Patient = { id: string; numero_dossier: string; ancien_numero_dossier: string | null; prenom: string; nom: string; sexe: string; date_naissance: string | null; tranche_age: string | null; date_enregistrement: string; deleted_at?: string | null; deletion_reason?: string | null; telephone_parent?: string | null; telephone_urgence?: string | null; adresse?: string | null; personne_a_contacter?: string | null; couverture_medicale?: string | null; structure_reference?: string | null; atcd_medicaux?: string | null; atcd_chirurgicaux?: string | null; atcd_allergiques?: string | null; atcd_medicamenteux?: string | null; atcd_familiaux_malformations?: string | null; atcd_familiaux_hereditaires?: string | null; atcd_familiaux_autres?: string | null; devenir_commentaire?: string | null };

function PatientsList() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [totalGlobal, setTotalGlobal] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const [sexe, setSexe] = useState<"tous" | "M" | "F" | "I">("tous");
  const [tranche, setTranche] = useState<string>("toutes");
  const [debut, setDebut] = useState("");
  const [fin, setFin] = useState("");
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isAdmin } = useRoles(user?.id);
  const ask = useSoftDeleteCtx();

  useEffect(() => {
    (async () => {
      const { count } = await supabase.from("patients").select("id", { count: "exact", head: true });
      setTotalGlobal(count ?? 0);
    })();
  }, [reloadKey]);

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(async () => {
      let req = supabase.from("patients").select("id,numero_dossier,ancien_numero_dossier,prenom,nom,sexe,date_naissance,tranche_age,date_enregistrement,deleted_at,deletion_reason,telephone_parent,telephone_urgence,adresse,personne_a_contacter,couverture_medicale,structure_reference,atcd_medicaux,atcd_chirurgicaux,atcd_allergiques,atcd_medicamenteux,atcd_familiaux_malformations,atcd_familiaux_hereditaires,atcd_familiaux_autres,devenir_commentaire").order("date_enregistrement", { ascending: false }).order("created_at", { ascending: false }).order("id");
      if (sexe !== "tous") req = req.eq("sexe", sexe);
      if (tranche !== "toutes") req = req.eq("tranche_age", tranche);
      if (debut) req = req.gte("date_enregistrement", debut);
      if (fin) req = req.lte("date_enregistrement", fin);
      const { data, error } = await fetchAllRows((from, to) => req.range(from, to));
      if (error) { toast.error("Impossible de charger tous les patients"); setLoading(false); return; }
      setPatients((data ?? []) as Patient[]);
      setLoading(false);
    }, 200);
    return () => clearTimeout(t);
  }, [sexe, tranche, debut, fin, reloadKey]);

  const patientFields: FieldSpec<Patient>[] = useMemo(() => [
    { get: (p) => p.nom, mode: "text", weight: 3 },
    { get: (p) => p.prenom, mode: "text", weight: 3 },
    { get: (p) => p.numero_dossier, mode: "identifier", weight: 3 },
    { get: (p) => p.ancien_numero_dossier, mode: "identifier", weight: 2 },
    { get: (p) => p.telephone_parent, mode: "identifier", weight: 2 },
    { get: (p) => p.telephone_urgence, mode: "identifier", weight: 2 },
    { get: (p) => p.adresse, mode: "text", weight: 1 },
    { get: (p) => p.personne_a_contacter, mode: "text", weight: 1 },
    { get: (p) => p.couverture_medicale, mode: "text", weight: 1 },
    { get: (p) => p.structure_reference, mode: "text", weight: 1 },
    // Champs synthétiques permettant de rechercher "garçon", "fille", "indéterminé", "12/03/2025", "nourrisson"…
    { get: (p) => p.sexe === "M" ? "garçon masculin homme" : p.sexe === "F" ? "fille féminin femme" : p.sexe ? "indéterminé" : "", mode: "text" },
    { get: (p) => p.tranche_age, mode: "text" },
    { get: (p) => p.date_naissance ? `${p.date_naissance} ${formatDate(p.date_naissance)}` : "", mode: "text" },
    { get: (p) => p.date_enregistrement ? `${p.date_enregistrement} ${formatDate(p.date_enregistrement)}` : "", mode: "text" },
    { get: (p) => p.atcd_medicaux, mode: "text" },
    { get: (p) => p.atcd_chirurgicaux, mode: "text" },
    { get: (p) => p.atcd_allergiques, mode: "text" },
    { get: (p) => p.atcd_medicamenteux, mode: "text" },
    { get: (p) => p.atcd_familiaux_malformations, mode: "text" },
    { get: (p) => p.atcd_familiaux_hereditaires, mode: "text" },
    { get: (p) => p.atcd_familiaux_autres, mode: "text" },
    { get: (p) => p.devenir_commentaire, mode: "text" },
  ], []);


  const filteredPatients = useMemo(() => {
    if (!q.trim()) return patients;
    return searchAndScore(patients, q, patientFields).map((s) => s.row);
  }, [q, patients, patientFields]);
  // Identifiant de la ligne la plus pertinente (score strictement le plus élevé).
  const bestMatchId = useMemo(() => {
    if (!q.trim()) return null;
    const scored = searchAndScore(patients, q, patientFields);
    const idx = bestScoreIndex(scored);
    return idx >= 0 ? scored[idx].row.id : null;
  }, [q, patients, patientFields]);
  const orderedPatients = useMemo(() => newestFirst(filteredPatients, (p) => p.date_enregistrement), [filteredPatients]);
  const pagination = useListPagination(orderedPatients, JSON.stringify([q, sexe, tranche, debut, fin]));

  const resetFiltres = () => { setSexe("tous"); setTranche("toutes"); setDebut(""); setFin(""); setQ(""); };
  const activeFiltersCount = (sexe !== "tous" ? 1 : 0) + (tranche !== "toutes" ? 1 : 0) + (debut ? 1 : 0) + (fin ? 1 : 0);
  const hasFiltres = activeFiltersCount > 0 || !!q.trim();



  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Patients</h1>
          <div className="flex flex-wrap items-center gap-2">
            {hasFiltres ? (
              <>
                <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
                  {filteredPatients.length} résultat{filteredPatients.length > 1 ? "s" : ""} · filtre actif
                </span>
                <span className="text-sm text-muted-foreground">sur {totalGlobal ?? "…"} patient{(totalGlobal ?? 0) > 1 ? "s" : ""} au total</span>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{filteredPatients.length} patient{filteredPatients.length > 1 ? "s" : ""}.</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={filteredPatients.length === 0}
            onClick={() => downloadCsv("patients", filteredPatients, [
              { header: "N° dossier", value: (p) => p.numero_dossier },
              { header: "Ancien n°", value: (p) => p.ancien_numero_dossier },
              { header: "Prénom", value: (p) => p.prenom },
              { header: "Nom", value: (p) => p.nom },
              { header: "Sexe", value: (p) => p.sexe === "M" ? "Garçon" : p.sexe === "F" ? "Fille" : "Indéterminé" },
              { header: "Date de naissance", value: (p) => p.date_naissance },
              { header: "Âge", value: (p) => ageDisplay(p) },
              { header: "Tranche d'âge", value: (p) => p.tranche_age },
              { header: "Date d'enregistrement", value: (p) => p.date_enregistrement },
              { header: "Supprimé", value: (p) => p.deleted_at ? "Oui" : "Non" },
              { header: "Motif suppression", value: (p) => p.deletion_reason },
            ])}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Exporter CSV
          </button>
          <Link to="/patients/scan" className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-accent">
            📷 Numériser un dossier
          </Link>
          <Link to="/patients/nouveau" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
            <Plus className="h-4 w-4" /> Nouveau patient
          </Link>
        </div>
      </div>

      <SmartSearch
        value={q}
        onSubmit={setQ}
        placeholder="Rechercher : nom, prénom, n° dossier, téléphone, adresse…"
        loading={loading}
        resultsCount={filteredPatients.length}
        totalCount={patients.length}
        filtersActive={activeFiltersCount}
        onResetFilters={activeFiltersCount > 0 ? resetFiltres : undefined}
      />



      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
        <label className="block"><span className="mb-1 block text-xs font-medium">Sexe</span>
          <select value={sexe} onChange={(e) => setSexe(e.target.value as "tous" | "M" | "F" | "I")} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="tous">Tous</option><option value="M">Garçon</option><option value="F">Fille</option><option value="I">Indéterminé</option>
          </select>
        </label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Tranche d'âge</span>
          <select value={tranche} onChange={(e) => setTranche(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="toutes">Toutes</option>
            {TRANCHES_AGE.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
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

      <div className="overflow-x-auto rounded-lg border border-border/70 bg-card shadow-soft">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">N° dossier</th>
              <th className="px-4 py-3">Ancien n°</th>
              <th className="px-4 py-3">Patient</th>
              <th className="px-4 py-3">Sexe</th>
              <th className="px-4 py-3">Âge</th>
              <th className="px-4 py-3">Date d'enregistrement</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading && <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && filteredPatients.length === 0 && (
              <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">
                {q.trim() ? "Aucun résultat correspondant à votre recherche." : "Aucun patient trouvé."}
              </td></tr>
            )}
            {!loading && pagination.rows.map((p) => {
              const ds = !!p.deleted_at;
              const dCls = "inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-accent hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent";
              return (
              <tr key={p.id} className={`hover:bg-accent/40 ${ds ? "opacity-60" : ""} ${p.id === bestMatchId ? BEST_MATCH_ROW_CLASS : ""}`}>
                <td className="px-4 py-3 font-mono text-xs"><Highlight text={p.numero_dossier} query={q} /></td>
                <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{p.ancien_numero_dossier ? <Highlight text={p.ancien_numero_dossier} query={q} /> : "—"}</td>
                <td className="px-4 py-3">
                  {ds ? (
                    <span className="font-medium text-muted-foreground"><Highlight text={`${p.prenom} ${p.nom}`} query={q} /></span>
                  ) : (
                    <Link to="/patients/$id" params={{ id: p.id }} className="font-medium text-primary hover:underline">
                      <Highlight text={`${p.prenom} ${p.nom}`} query={q} />
                    </Link>
                  )}
                  {ds && <span className="ml-2 inline-flex rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-medium text-destructive" title={p.deletion_reason ?? ""}>Supprimé</span>}
                </td>
                <td className="px-4 py-3">{p.sexe === "M" ? "Garçon" : p.sexe === "F" ? "Fille" : "Indéterminé"}</td>
                <td className="px-4 py-3">{ageDisplay(p)}</td>
                <td className="px-4 py-3 text-muted-foreground">{formatDate(p.date_enregistrement)}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      disabled={ds}
                      onClick={() => navigate({ to: "/patients/$id/dossier", params: { id: p.id } })}
                      title={ds ? "Supprimé" : "Voir le dossier"}
                      className={`${dCls} text-muted-foreground`}
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={ds}
                      onClick={() => navigate({ to: "/patients/$id", params: { id: p.id } })}
                      title={ds ? "Supprimé" : "Modifier"}
                      className={`${dCls} text-muted-foreground`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={ds}
                        onClick={() => ask("patients", p.id, { label: `${p.prenom} ${p.nom} (N° ${p.numero_dossier})`, onDone: () => setReloadKey((k) => k + 1) })}
                        title={ds ? "Déjà supprimé" : "Supprimer"}
                        className={`${dCls} text-destructive hover:bg-destructive/10`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
        {!loading && <ListPagination {...pagination} />}
      </div>

    </div>
  );
}

