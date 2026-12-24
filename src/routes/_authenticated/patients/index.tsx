import { WhatsAppBouton } from "@/components/WhatsAppEnvoi";
import { sortByPatientName } from "@/lib/patient-sort";
import { SearchableSelect } from "@/components/SearchableSelect";
import { createFileRoute, Link, useNavigate, useRouter, type SearchSchemaInput } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { addToWaitingList } from "@/lib/attente-programmation";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Download, Eye, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { ageDisplay, formatDate, TRANCHES_AGE } from "@/lib/medical";
import { useRoles } from "@/hooks/use-auth";
import { useSoftDeleteCtx } from "@/components/DeleteReasonDialog";
import { downloadCsv } from "@/lib/csv-export";
import { SmartSearch } from "@/components/SmartSearch";
import { Highlight } from "@/components/Highlight";
import { BEST_MATCH_ROW_CLASS, bestScoreIndex, searchAndScore, type FieldSpec } from "@/lib/smart-search";
import { ListPagination } from "@/components/ListPagination";
import { paginateRows } from "@/lib/list-pagination";
import { patientPreviewOptions, patientCompleteOptions, patientListKey, type Patient } from "@/lib/patient-list-queries";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/patients/")({
  head: () => ({ meta: [{ title: "Patients — CHIRPEDIA" }, { name: "description", content: "Liste des patients CHIRPEDIA et recherche de dossiers." }, { property: "og:title", content: "Patients — CHIRPEDIA" }, { property: "og:description", content: "Consultez et recherchez les dossiers patients." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput) => ({
    q: typeof search["q"] === "string" ? search["q"] : "",
    sexe: ["M", "F", "I"].includes(String(search["sexe"])) ? String(search["sexe"]) : "tous",
    tranche: typeof search["tranche"] === "string" ? search["tranche"] : "toutes",
    debut: typeof search["debut"] === "string" ? search["debut"] : "",
    fin: typeof search["fin"] === "string" ? search["fin"] : "",
    page: Math.max(1, Math.trunc(Number(search["page"])) || 1),
  }),
  loaderDeps: ({ search: { sexe, tranche, debut, fin } }) => ({ sexe, tranche, debut, fin }),
  loader: async ({ context, deps }) => {
    await context.queryClient.ensureQueryData({ ...patientPreviewOptions(context.user.id, deps), revalidateIfStale: true });
    void context.queryClient.prefetchQuery(patientCompleteOptions(context.user.id));
  },
  errorComponent: PatientListError,
  notFoundComponent: () => <p>Liste des patients introuvable.</p>,
  component: PatientsList,
});

function PatientListError() {
  const router = useRouter();
  return <div role="alert" className="space-y-3 text-destructive">Impossible de charger les patients. <Button variant="outline" onClick={() => { void router.invalidate(); }}>Réessayer</Button></div>;
}

function PatientsList() {
  const { q, sexe, tranche, debut, fin, page } = Route.useSearch();
  const { user } = Route.useRouteContext();
  const filters = { sexe, tranche, debut, fin };
  const { data: preview } = useSuspenseQuery(patientPreviewOptions(user.id, filters));
  const complete = useQuery(patientCompleteOptions(user.id));
  const patients = complete.data ?? preview.rows;
  const loading = !complete.data && (!!q.trim() || page > 1);
  const totalGlobal = complete.data?.length ?? (sexe === "tous" && tranche === "toutes" && !debut && !fin ? preview.count : null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { isAdmin } = useRoles(user.id);
  const ask = useSoftDeleteCtx();
  const setFilter = (patch: Partial<typeof filters> & { q?: string }) => { void navigate({ to: "/patients", search: (prev) => ({ ...prev, ...patch, page: 1 }), replace: true }); };
  const setQ = (q: string) => setFilter({ q });
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: patientListKey(user.id) }); };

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


  const matchingPatients = useMemo(() => patients.filter((p) =>
    (sexe === "tous" || p.sexe === sexe) && (tranche === "toutes" || p.tranche_age === tranche) &&
    (!debut || p.date_enregistrement >= debut) && (!fin || p.date_enregistrement <= fin)
  ), [patients, sexe, tranche, debut, fin]);
  const scored = useMemo(() => q.trim() ? searchAndScore(matchingPatients, q, patientFields) : [], [q, matchingPatients, patientFields]);
  const filteredPatients = q.trim() ? scored.map((s) => s.row) : matchingPatients;
  // Identifiant de la ligne la plus pertinente (score strictement le plus élevé).
  const bestMatchId = useMemo(() => {
    if (!q.trim()) return null;
    const idx = bestScoreIndex(scored);
    return idx >= 0 ? scored[idx]?.row.id ?? null : null;
  }, [q, scored]);
  const orderedPatients = useMemo(() => sortByPatientName(filteredPatients, (p) => p, (p) => p.date_enregistrement), [filteredPatients]);
  const pagination = { ...paginateRows(orderedPatients, page), setPage: (page: number) => { void navigate({ to: "/patients", search: (prev) => ({ ...prev, page }) }); } };
  const [sel, setSel] = useState<Set<string>>(new Set());
  const resultCount = complete.data ? filteredPatients.length : q.trim() ? null : preview.count;

  const resetFiltres = () => setFilter({ sexe: "tous", tranche: "toutes", debut: "", fin: "", q: "" });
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
                  {resultCount ?? "…"} résultat{(resultCount ?? 0) > 1 ? "s" : ""} · filtre actif
                </span>
                <span className="text-sm text-muted-foreground">sur {totalGlobal ?? "…"} patient{(totalGlobal ?? 0) > 1 ? "s" : ""} au total</span>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{resultCount ?? "…"} patient{(resultCount ?? 0) > 1 ? "s" : ""}.</p>
            )}
          </div>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <WhatsAppBouton candidats={complete.data ? orderedPatients.map((p) => ({ patientId: p.id })) : []} titre={complete.data ? "Contacter des patients par WhatsApp" : "Chargement de la liste complète…"} />
          <Button variant="outline" size="icon" title="Actualiser la liste" aria-label="Actualiser la liste" onClick={refresh} disabled={complete.isFetching}><RefreshCw className={complete.isFetching ? "animate-spin" : ""} /></Button>
          <Button variant="outline"
            type="button"
            disabled={!complete.data || filteredPatients.length === 0}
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
          </Button>
          <Link to="/patients/scan" className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-accent">
            📷 Numériser un dossier
          </Link>
          <Link to="/patients/nouveau" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
            <Plus className="h-4 w-4" /> Nouveau patient
          </Link>
        </div>
      </div>

      {sel.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
          <span className="font-medium">{sel.size} patient(s) sélectionné(s)</span>
          <Button size="sm" onClick={async () => {
            const res = await addToWaitingList(Array.from(sel));
            if (res.error) return toast.error(res.error);
            toast.success(`${res.added} ajouté(s) à l'attente de programmation${res.skipped ? ` · ${res.skipped} déjà en attente` : ""}`);
            setSel(new Set());
          }}>Mettre en attente de programmation</Button>
          <Button size="sm" variant="ghost" onClick={() => setSel(new Set())}>Désélectionner</Button>
        </div>
      )}
      <SmartSearch
        value={q}
        onSubmit={setQ}
        placeholder="Rechercher : nom, prénom, n° dossier, téléphone, adresse…"
        loading={complete.isFetching}
        resultsCount={resultCount ?? undefined}
        totalCount={totalGlobal ?? undefined}
        filtersActive={activeFiltersCount}
        onResetFilters={activeFiltersCount > 0 ? resetFiltres : undefined}
      />



      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3">
        <label className="block"><span className="mb-1 block text-xs font-medium">Sexe</span>
          <SearchableSelect value={sexe} onChange={(e) => setFilter({ sexe: e.target.value })} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="tous">Tous</option><option value="M">Garçon</option><option value="F">Fille</option><option value="I">Indéterminé</option>
          </SearchableSelect>
        </label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Tranche d'âge</span>
          <SearchableSelect value={tranche} onChange={(e) => setFilter({ tranche: e.target.value })} className="rounded-md border bg-background px-3 py-2 text-sm">
            <option value="toutes">Toutes</option>
            {TRANCHES_AGE.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </SearchableSelect>
        </label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Enregistré du</span>
          <input type="date" value={debut} onChange={(e) => setFilter({ debut: e.target.value })} className="rounded-md border bg-background px-3 py-2 text-sm" />
        </label>
        <label className="block"><span className="mb-1 block text-xs font-medium">Au</span>
          <input type="date" value={fin} onChange={(e) => setFilter({ fin: e.target.value })} className="rounded-md border bg-background px-3 py-2 text-sm" />
        </label>
        {hasFiltres && <button onClick={resetFiltres} className="rounded-md border px-3 py-2 text-sm hover:bg-accent">Réinitialiser</button>}
      </div>

      {complete.isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">Le chargement complet a échoué ; la recherche et l’export peuvent être incomplets. <Button variant="outline" size="sm" onClick={refresh}>Réessayer</Button></div>}
      {complete.isFetching && <p role="status" className="text-xs text-muted-foreground">{complete.data ? "Actualisation en cours…" : "Chargement des autres patients…"}</p>}
      <div className="min-h-96 overflow-x-auto rounded-lg border border-border/70 bg-card shadow-soft">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="w-8 px-3 py-3"><input type="checkbox" aria-label="Tout sélectionner sur la page" checked={pagination.rows.length > 0 && pagination.rows.every((p) => p.deleted_at || sel.has(p.id))} onChange={(e) => setSel((cur) => { const n = new Set(cur); for (const p of pagination.rows) if (!p.deleted_at) { if (e.target.checked) n.add(p.id); else n.delete(p.id); } return n; })} /></th>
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
            {loading && <tr><td colSpan={8} className="p-8 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && filteredPatients.length === 0 && (
              <tr><td colSpan={8} className="p-8 text-center text-muted-foreground">
                {q.trim() ? "Aucun résultat correspondant à votre recherche." : "Aucun patient trouvé."}
              </td></tr>
            )}
            {!loading && pagination.rows.map((p) => {
              const ds = !!p.deleted_at;
              const dCls = "inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-accent hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent";
              return (
              <tr key={p.id} className={`hover:bg-accent/40 ${ds ? "opacity-60" : ""} ${p.id === bestMatchId ? BEST_MATCH_ROW_CLASS : ""}`}>
                <td className="px-3 py-3"><input type="checkbox" aria-label={`Sélectionner ${p.prenom} ${p.nom}`} disabled={ds} checked={sel.has(p.id)} onChange={() => setSel((cur) => { const n = new Set(cur); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n; })} /></td>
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
                        onClick={() => ask("patients", p.id, { label: `${p.prenom} ${p.nom} (N° ${p.numero_dossier})`, onDone: refresh })}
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
        {!loading && complete.data && <ListPagination {...pagination} />}
        {!loading && !complete.data && <p className="px-4 py-3 text-xs text-muted-foreground">{preview.rows.length} sur {preview.count} patients</p>}
      </div>

    </div>
  );
}

