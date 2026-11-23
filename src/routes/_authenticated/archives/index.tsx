import { SearchableSelect } from "@/components/SearchableSelect";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Archive, Download, FileSpreadsheet, FileText, BarChart3, Eye } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { SmartSearch } from "@/components/SmartSearch";
import { ArchiveRecordDialog, type ArchiveRecord } from "@/components/ArchiveRecordDialog";
import { BEST_MATCH_ROW_CLASS, bestScoreIndex, searchAndScore, type FieldSpec } from "@/lib/smart-search";
import { ListPagination } from "@/components/ListPagination";
import { useListPagination } from "@/hooks/use-list-pagination";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import {
  ageArchive, moisLabel, trancheArchive, exportArchivesPdf, exportArchivesXlsx,
  MOIS_LABELS, type ArchiveRow,
} from "@/lib/archives-export";

export const Route = createFileRoute("/_authenticated/archives/")({
  head: () => ({
    meta: [
      { title: "Registre des archives — CHIRPEDIA" },
      { name: "description", content: "Registre des consultations archivées : recherche par année, mois, patient ou diagnostic, avec export Excel et PDF." },
      { property: "og:title", content: "Registre des archives — CHIRPEDIA" },
      { property: "og:description", content: "Consultez et exportez les consultations archivées classées par année." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ArchivesPage,
});

type Row = ArchiveRow & { id: string };

export function useArchiveYears() {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ["archive-years", user?.id],
    enabled: !!user,
    staleTime: 30_000,
    refetchOnMount: true,
    queryFn: async () => {
      const req = supabase.from("archives_consultations").select("annee").order("id");
      const { data, error } = await fetchAllRows((from, to) => req.range(from, to));
      if (error) throw new Error(error.message);
      const counts = new Map<number | null, number>();
      for (const row of data ?? []) counts.set(row.annee, (counts.get(row.annee) ?? 0) + 1);
      return [...counts].map(([annee, count]) => ({ annee, count })).sort((a, b) => (b.annee ?? 0) - (a.annee ?? 0));
    },
  });
  return data ?? [];
}

function ArchivesPage() {
  const years = useArchiveYears();
  const [annee, setAnnee] = useState<string>("toutes");
  const [mois, setMois] = useState<string>("tous");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Row | null>(null);

  useEffect(() => {
    if (!annee && years.length > 0) setAnnee(String(years[0].annee ?? "inconnu"));
  }, [years, annee]);

  useEffect(() => {
    if (!annee) return;
    setLoading(true);
    (async () => {
      let query = supabase
        .from("archives_consultations")
        .select("id,numero_dossier,nom,prenom,adresse,age_texte,sexe,telephone,revoyez_vous,diagnostic,mois_cs,frequence,annee,mois,age_mois")
        .order("mois", { ascending: false, nullsFirst: false })
        .order("numero_dossier", { ascending: false }).order("id");
      if (annee !== "toutes") query = annee === "inconnu" ? query.is("annee", null) : query.eq("annee", Number(annee));
      const { data, error } = await fetchAllRows((from, to) => query.range(from, to));
      if (error) { toast.error("Impossible de charger toutes les archives"); setLoading(false); return; }
      setRows((data ?? []) as Row[]);
      setLoading(false);
    })();
  }, [annee]);

  const fields: FieldSpec<Row>[] = useMemo(() => [
    { get: (r) => r.nom, mode: "text", weight: 3 },
    { get: (r) => r.prenom, mode: "text", weight: 3 },
    { get: (r) => r.numero_dossier, mode: "identifier", weight: 3 },
    { get: (r) => r.telephone, mode: "identifier", weight: 2 },
    { get: (r) => r.diagnostic, mode: "text", weight: 2 },
    { get: (r) => r.adresse, mode: "text" },
    { get: (r) => r.age_texte, mode: "text" },
    { get: (r) => trancheArchive(r.age_mois), mode: "text" },
    { get: (r) => (r.sexe === "M" ? "garçon masculin M" : r.sexe === "F" ? "fille féminin F" : ""), mode: "text" },
    { get: (r) => r.mois_cs, mode: "text" },
    { get: (r) => moisLabel(r.mois), mode: "text" },
    { get: (r) => r.revoyez_vous, mode: "text" },
    { get: (r) => r.frequence, mode: "text" },
  ], []);

  const filtered = useMemo(() => {
    const base = rows.filter((r) => {
      if (mois === "tous") return true;
      if (mois === "inconnu") return !r.mois;
      return r.mois === Number(mois);
    });
    if (!q.trim()) return base;
    const matches = searchAndScore(base, q, fields).map((s) => s.row);
    const ids = new Set(matches.map((r) => r.id));
    return base.filter((r) => ids.has(r.id));
  }, [rows, mois, q, fields]);

  // Ligne la plus pertinente de la recherche (score strictement le plus élevé).
  const bestMatchId = useMemo(() => {
    if (!q.trim()) return null;
    const base = rows.filter((r) => {
      if (mois === "tous") return true;
      if (mois === "inconnu") return !r.mois;
      return r.mois === Number(mois);
    });
    const scored = searchAndScore(base, q, fields);
    const idx = bestScoreIndex(scored);
    return idx >= 0 ? scored[idx].row.id : null;
  }, [rows, mois, q, fields]);

  const pagination = useListPagination(filtered, JSON.stringify([annee, mois, q]));
  const pageRows = pagination.rows;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <Archive className="h-6 w-6 text-primary" strokeWidth={2.5} /> Registre des archives
          </h1>
          <p className="text-sm text-muted-foreground">Consultations archivées, classées par année d'enregistrement.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/archives/rapport" className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
            <BarChart3 className="h-4 w-4" /> Rapport de consultations
          </Link>
          <button type="button" disabled={filtered.length === 0} onClick={() => exportArchivesXlsx(filtered)}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50">
            <FileSpreadsheet className="h-4 w-4" /> Excel
          </button>
          <button type="button" disabled={filtered.length === 0} onClick={() => exportArchivesPdf(filtered, `Registre des archives — ${annee === "inconnu" ? "Année inconnue" : annee}`)}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50">
            <FileText className="h-4 w-4" /> PDF
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setAnnee("toutes")} className={`rounded-full border px-3 py-1.5 text-sm font-medium ${annee === "toutes" ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}>Toutes les années</button>
        {years.map((y) => {
          const val = String(y.annee ?? "inconnu");
          const active = annee === val;
          return (
            <button key={val} onClick={() => setAnnee(val)}
              className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}>
              {y.annee ?? "Année inconnue"} <span className={`ml-1 text-xs ${active ? "opacity-80" : "text-muted-foreground"}`}>({y.count})</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SmartSearch
          includeArchives={false}
          value={q}
          onSubmit={setQ}
          placeholder="Rechercher nom, prénom, n° dossier, diagnostic, adresse…"
          loading={loading}
          resultsCount={q.trim() ? filtered.length : undefined}
          containerClassName="flex-1 min-w-[260px] space-y-1.5"
        />
        <SearchableSelect value={mois} onChange={(e) => setMois(e.target.value)}
          className="h-10 rounded-md border bg-card px-3 text-sm">
          <option value="tous">Tous les mois</option>
          {MOIS_LABELS.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}
          <option value="inconnu">Mois inconnu</option>
        </SearchableSelect>
        <span className="inline-flex items-center gap-1 rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground">
          <Download className="h-3.5 w-3.5" /> {filtered.length} enregistrement(s)
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2">N° dossier</th>
              <th className="px-3 py-2">Patient</th>
              <th className="px-3 py-2">Adresse</th>
              <th className="px-3 py-2">Âge</th>
              <th className="px-3 py-2">Sexe</th>
              <th className="px-3 py-2">Téléphone</th>
              <th className="px-3 py-2">Diagnostic</th>
              <th className="px-3 py-2">Mois</th>
              <th className="px-3 py-2">Revoyez-vous</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading && <tr><td colSpan={10} className="px-4 py-6 text-center text-muted-foreground">Chargement…</td></tr>}
            {!loading && pageRows.length === 0 && <tr><td colSpan={10} className="px-4 py-6 text-center text-muted-foreground">Aucun enregistrement.</td></tr>}
            {!loading && pageRows.map((r) => (
              <tr key={r.id} className={`cursor-pointer hover:bg-muted/30 ${r.id === bestMatchId ? BEST_MATCH_ROW_CLASS : ""}`} onClick={() => setSelected(r)}>
                <td className="px-3 py-2 whitespace-nowrap font-mono text-xs">{r.numero_dossier ?? "—"}</td>
                <td className="px-3 py-2 font-medium">{[r.prenom, r.nom].filter(Boolean).join(" ") || "—"}</td>
                <td className="px-3 py-2 text-muted-foreground">{r.adresse ?? "—"}</td>
                <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{ageArchive(r)}</td>
                <td className="px-3 py-2 text-muted-foreground">{r.sexe === "M" ? "Garçon" : r.sexe === "F" ? "Fille" : "—"}</td>
                <td className="px-3 py-2 text-muted-foreground">{r.telephone ?? "—"}</td>
                <td className="px-3 py-2 text-muted-foreground">{r.diagnostic ?? "—"}</td>
                <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{r.mois ? moisLabel(r.mois) : (r.mois_cs ?? "—")}</td>
                <td className="px-3 py-2 text-muted-foreground">{r.revoyez_vous ?? "—"}</td>
                <td className="px-3 py-2 text-right">
                  <button type="button" title="Voir / modifier"
                    onClick={(e) => { e.stopPropagation(); setSelected(r); }}
                    className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs font-medium hover:bg-accent">
                    <Eye className="h-3.5 w-3.5" /> Voir
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && <ListPagination {...pagination} />}
      </div>

      <ArchiveRecordDialog
        record={selected as ArchiveRecord | null}
        onClose={() => setSelected(null)}
        onSaved={(rec) => {
          setRows((prev) => prev.map((x) => (x.id === rec.id ? { ...x, ...rec } : x)));
          setSelected(rec as Row);
        }}
      />

    </div>
  );
}
