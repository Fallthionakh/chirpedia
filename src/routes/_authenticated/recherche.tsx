import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { memo, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BarChart3, Download, FileSpreadsheet, FileText, RotateCcw, Search, Users, Plus, Trash2, Info,
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useRoles } from "@/hooks/use-auth";
import {
  applyClinicalFilters, buildClinicalRows, buildNormalizer, computeStats, EMPTY_FILTERS,
   fetchDataset, periodePreset, consultationDelayDays, DEVENIR_LABEL, PROVENANCE_LABEL, SEXE_LABEL, TRANCHE_LABEL, ROW_TYPES,
  type ClinicalFilters, type ClinicalRow, type Dataset, type Stats,
} from "@/lib/stats";
import { exportRowsExcel, exportRowsPdf, exportStatsExcel, exportStatsPdf, filtersSummary } from "@/lib/stats-export";
import { normalizeLabel } from "@/lib/similarity";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SmartSearch } from "@/components/SmartSearch";
import { searchAndScore } from "@/lib/smart-search";
import { ListPagination } from "@/components/ListPagination";
import { useListPagination } from "@/hooks/use-list-pagination";

export const Route = createFileRoute("/_authenticated/recherche")({
  head: () => ({
    meta: [
      { title: "Recherche et statistiques — CHIRPEDIA" },
      { name: "description", content: "Recherche de dossiers patients, recherche clinique multicritères et tableau de bord statistique du service de chirurgie pédiatrique." },
      { property: "og:title", content: "Recherche et statistiques — CHIRPEDIA" },
      { property: "og:description", content: "Retrouvez un dossier, croisez les filtres cliniques et suivez les indicateurs d'activité." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RecherchePage,
});

const card = "rounded-xl border bg-card p-5 shadow-sm";
const input = "w-full rounded-md border bg-background px-3 py-2 text-sm";
const btn = "inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent";
const btnPrimary = "inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90";

type TabKey = "patients" | "clinique" | "stats" | "referentiel";

function useDebouncedValue<T>(value: T, delay = 500): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function RecherchePage() {
  const { user } = useAuth();
  const { can, loading: rolesLoading } = useRoles(user?.id);
  const nominatif = can("recherche.nominatif");
  const isAdmin = can("recherche.admin");
  const [tab, setTab] = useState<TabKey>("patients");

  const { data: ds, isLoading, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["recherche-dataset"],
    queryFn: async () => { const t = performance.now(); const r = await fetchDataset(); console.log("PERF fetch", performance.now() - t); return r; },
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
  });

  const nz = useMemo(() => { const t = performance.now(); const r = ds ? buildNormalizer(ds) : null; console.log("PERF nz", performance.now() - t); return r; }, [ds]);
  const rows = useMemo(() => { const t = performance.now(); const r = ds && nz ? buildClinicalRows(ds, nz) : []; console.log("PERF rows", performance.now() - t); return r; }, [ds, nz]);

  const tabs: { key: TabKey; label: string }[] = [
    { key: "patients", label: "Recherche de patients" },
    { key: "clinique", label: "Recherche clinique" },
    { key: "stats", label: "Statistiques" },
    ...(isAdmin ? [{ key: "referentiel" as TabKey, label: "Abréviations" }] : []),
  ];

  if (!rolesLoading && !can("recherche.view")) {
    return (
      <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
        Vous n'avez pas accès à la recherche et aux statistiques.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <BarChart3 className="h-6 w-6 text-primary" /> Recherche et statistiques
          </h1>
          <p className="text-sm text-muted-foreground">
            Retrouvez un dossier, croisez les critères cliniques et suivez l'activité du service.
          </p>
        </div>
        <div className="text-right text-xs text-muted-foreground">
          <div>Dernière mise à jour : {dataUpdatedAt ? new Date(dataUpdatedAt).toLocaleString("fr-FR") : "—"}</div>
          <button className="mt-1 underline hover:text-foreground" onClick={() => refetch()}>Actualiser</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition ${tab === t.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isLoading && <div className={card}>Chargement des dossiers…</div>}

      {!isLoading && ds && nz && (
        <>
          {tab === "patients" && <PatientsTab ds={ds} nominatif={nominatif} />}
          {tab === "clinique" && <CliniqueTab ds={ds} rows={rows} nz={nz} nominatif={nominatif} />}
          {tab === "stats" && <StatsTab ds={ds} rows={rows} nz={nz} nominatif={nominatif} />}
          {tab === "referentiel" && <ReferentielTab onChanged={() => refetch()} />}
        </>
      )}
    </div>
  );
}

/* ---------------------------- Onglet patients ---------------------------- */

function PatientsTab({ ds, nominatif }: { ds: Dataset; nominatif: boolean }) {
  const [q, setQ] = useState("");
  const [dob, setDob] = useState("");
  const results = useMemo(() => {
    const n = normalizeLabel(q);
    if (!n && !dob) return [];
    const base = ds.patients.filter((p) => {
      if (dob && p.date_naissance !== dob) return false;
      return true;
    });
    return searchAndScore(base, q, [{ get: (p) => Object.values(p).join(" ") }]).map(({ row }) => row);
  }, [ds.patients, q, dob]);
  const pagination = useListPagination(results, JSON.stringify([q, dob]));

  return (
    <div className="space-y-4">
      <div className={card}>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="md:col-span-2">
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Numéro de dossier, nom, prénom ou téléphone</label>
            <SmartSearch value={q} onSubmit={setQ} includeArchives={nominatif} placeholder="Ex. 2026-0145, Diop, téléphone, adresse…" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Date de naissance</label>
            <input type="date" className={input} value={dob} onChange={(e) => setDob(e.target.value)} />
          </div>
        </div>
      </div>

      <div className={`${card} overflow-x-auto p-0`}>
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">N° dossier</th>
              <th className="px-4 py-3">Nom et prénom</th>
              <th className="px-4 py-3">Sexe</th>
              <th className="px-4 py-3">Naissance</th>
              <th className="px-4 py-3">Téléphone parent</th>
              <th className="px-4 py-3">Localité</th>
              <th className="px-4 py-3">Provenance</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {pagination.rows.map((p) => (
              <tr key={p.id} className="hover:bg-accent/40">
                <td className="px-4 py-3 font-mono text-xs">{p.numero_dossier}</td>
                <td className="px-4 py-3 font-medium">{p.nom} {p.prenom}</td>
                <td className="px-4 py-3">{SEXE_LABEL[p.sexe] ?? p.sexe}</td>
                <td className="px-4 py-3">{p.date_naissance ? new Date(p.date_naissance).toLocaleDateString("fr-FR") : "—"}</td>
                <td className="px-4 py-3">{p.telephone_parent ?? "—"}</td>
                <td className="px-4 py-3">{p.adresse ?? "—"}</td>
                <td className="px-4 py-3">{p.structure_reference ? PROVENANCE_LABEL[p.structure_reference] ?? p.structure_reference : "—"}</td>
                <td className="px-4 py-3 text-right">
                  {nominatif ? (
                    <Link to="/patients/$id" params={{ id: p.id }} className={btn}>Voir le dossier</Link>
                  ) : (
                    <span className="text-xs text-muted-foreground">Accès limité aux statistiques</span>
                  )}
                </td>
              </tr>
            ))}
            {results.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-sm text-muted-foreground">
                Saisissez un numéro de dossier, un nom, un prénom, une date de naissance ou un téléphone pour lancer la recherche.
              </td></tr>
            )}
          </tbody>
        </table>
        <ListPagination {...pagination} />
      </div>
    </div>
  );
}

/* ---------------------------- Onglet clinique ---------------------------- */

function CliniqueTab({
  ds, rows, nz, nominatif,
}: {
  ds: Dataset;
  rows: ClinicalRow[];
  nz: ReturnType<typeof buildNormalizer>;
  nominatif: boolean;
}) {
  const [f, setF] = useState<ClinicalFilters>(EMPTY_FILTERS);
  const set = (k: keyof ClinicalFilters, v: string) => setF((s) => ({ ...s, [k]: v }));
  // La saisie reste immédiate, tandis que le filtrage exhaustif attend une courte pause.
  // Cela évite de recalculer des milliers de dossiers à chaque touche.
  const appliedFilters = useDebouncedValue(f);
  const matched = useMemo(() => applyClinicalFilters(rows, appliedFilters, nz), [rows, appliedFilters, nz]);
  // Un patient vu plusieurs fois (consultation, hospitalisation, archives…) pour la même
  // affection ne compte qu'une seule fois : on garde la première prise en charge.
  const filtered = useMemo(() => {
    const byKey = new Map<string, ClinicalRow>();
    for (const r of matched) {
      const pid = r.patient.numero_dossier || r.patient.id || `${r.patient.nom}|${r.patient.prenom}`;
      const k = `${pid}|${r.diagnosticNormalise}`;
      const prev = byKey.get(k);
      if (!prev || r.date < prev.date) byKey.set(k, r);
    }
    return [...byKey.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [matched]);
  const groupes = useMemo(() => [...new Set(rows.map((r) => r.groupe))].sort(), [rows]);
  // Suggestions alimentées par les libellés réellement présents dans les dossiers
  // (consultations actuelles et registre des archives), après normalisation.
  const diagnosticsSuggeres = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const d = r.diagnosticNormalise.trim();
      if (!d || d === "(non précisé)") continue;
      m.set(d, (m.get(d) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 400).map(([d]) => d);
  }, [rows]);
  const motifsSuggeres = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const v = r.motif.trim();
      if (!v) continue;
      m.set(v, (m.get(v) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 200).map(([d]) => d);
  }, [rows]);
  const localitesSuggerees = useMemo(() => {
    const s = new Set<string>();
    for (const r of rows) { const v = (r.patient.adresse ?? "").trim(); if (v) s.add(v); }
    return [...s].sort((a, b) => a.localeCompare(b)).slice(0, 300);
  }, [rows]);

  void motifsSuggeres; void localitesSuggerees; void groupes;
  const sexStats = useMemo(() => {
    let m = 0, fe = 0, nr = 0;
    for (const r of filtered) {
      const s = r.patient.sexe;
      if (s === "M") m++; else if (s === "F") fe++; else nr++;
    }
    const ratio = fe > 0 ? m / fe : null;
    return { m, fe, nr, ratio };
  }, [filtered]);
  const ratioTxt = sexStats.ratio === null ? "—" : `${sexStats.ratio.toFixed(2).replace(".", ",")} (${Math.round(sexStats.ratio * 100)} garçons pour 100 filles)`;

  const summary = filtersSummary([
    ["Du", appliedFilters.from], ["Au", appliedFilters.to], ["Tranche d'âge", appliedFilters.tranche && TRANCHE_LABEL[appliedFilters.tranche as keyof typeof TRANCHE_LABEL]],
    ["Âge min", appliedFilters.ageMin], ["Âge max", appliedFilters.ageMax], ["Affection", appliedFilters.diagnostic],
    ["Garçons", String(sexStats.m)], ["Filles", String(sexStats.fe)], ["Sexe non renseigné", String(sexStats.nr)], ["Sexe ratio M/F", ratioTxt],
  ].filter(Boolean) as [string, string][]);

  return (
    <div className="space-y-4">
      <div className={card}>
        <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-4">
          <div className="md:col-span-3 lg:col-span-4">
            <Field label="Affection / diagnostic — principal et secondaire (plusieurs termes séparés par un point-virgule « ; »)">
              <input className={input} list="rech-diagnostics" value={f.diagnostic} onChange={(e) => set("diagnostic", e.target.value)} placeholder="Ex. HO ; fracture bois vert ; pseudarthrose" />
              <SuggestList id="rech-diagnostics" values={diagnosticsSuggeres} query={appliedFilters.diagnostic.split(";").pop() ?? ""} />
            </Field>
          </div>
          <PeriodPicker from={f.from} to={f.to} onChange={(a, b) => setF((st) => ({ ...st, from: a, to: b }))} />
          <div className="grid grid-cols-2 gap-2">
            <Field label="Âge min (ans)"><input type="number" min={0} className={input} value={f.ageMin} onChange={(e) => set("ageMin", e.target.value)} /></Field>
            <Field label="Âge max (ans)"><input type="number" min={0} className={input} value={f.ageMax} onChange={(e) => set("ageMax", e.target.value)} /></Field>
          </div>
          <Field label="Tranche d'âge">
            <select className={input} value={f.tranche} onChange={(e) => set("tranche", e.target.value)}>
              <option value="">Toutes</option>
              {Object.entries(TRANCHE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border p-3"><div className="text-xs text-muted-foreground">Dossiers</div><div className="text-xl font-semibold">{filtered.length}</div></div>
          <div className="rounded-lg border p-3"><div className="text-xs text-muted-foreground">Garçons</div><div className="text-xl font-semibold">{sexStats.m}</div></div>
          <div className="rounded-lg border p-3"><div className="text-xs text-muted-foreground">Filles</div><div className="text-xl font-semibold">{sexStats.fe}</div>{sexStats.nr > 0 && <div className="text-xs text-muted-foreground">{sexStats.nr} non renseigné(s)</div>}</div>
          <div className="rounded-lg border bg-primary/5 p-3"><div className="text-xs text-muted-foreground">Sexe ratio M/F</div><div className="text-xl font-semibold">{sexStats.ratio === null ? "—" : sexStats.ratio.toFixed(2).replace(".", ",")}</div>{sexStats.ratio !== null && <div className="text-xs text-muted-foreground">{Math.round(sexStats.ratio * 100)} garçons pour 100 filles</div>}</div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button className={btn} onClick={() => setF(EMPTY_FILTERS)}><RotateCcw className="h-4 w-4" /> Réinitialiser les filtres</button>
          <span className="text-sm text-muted-foreground">{filtered.length} cas patient-affection distinct(s) · {matched.length} passage(s) au total</span>
          <div className="ml-auto flex gap-2">
            <button className={btn} onClick={() => exportRowsExcel(filtered, summary, nominatif)}><FileSpreadsheet className="h-4 w-4" /> Excel</button>
            <button className={btn} onClick={() => exportRowsPdf(filtered, summary, nominatif)}><FileText className="h-4 w-4" /> PDF</button>
          </div>
        </div>
        {!nominatif && (
          <p className="mt-3 flex items-center gap-2 rounded-md bg-muted/50 p-2 text-xs text-muted-foreground">
            <Info className="h-4 w-4" /> Votre profil donne accès aux données agrégées : les identités des patients sont masquées.
          </p>
        )}
      </div>

      <ResultsTable rows={filtered} nominatif={nominatif} />
      <p className="text-xs text-muted-foreground">
        {ds.patients.length} patients enregistrés · {rows.length} événements de soins analysés.
      </p>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

// Firefox devient très lent avec de longues listes de suggestions : on n'en
// propose que 30, filtrées selon le texte saisi (après pause de saisie).
const SuggestList = memo(function SuggestList({ id, values, query }: { id: string; values: string[]; query: string }) {
  const opts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: string[] = [];
    for (const v of values) {
      if (!q || v.toLowerCase().includes(q)) { out.push(v); if (out.length >= 30) break; }
    }
    return out;
  }, [values, query]);
  return <datalist id={id}>{opts.map((v) => <option key={v} value={v} />)}</datalist>;
});

const ResultsTable = memo(function ResultsTable({ rows, nominatif }: { rows: ClinicalRow[]; nominatif: boolean }) {
  const pagination = useListPagination(rows);
  return (
    <div className={`${card} overflow-x-auto p-0`}>
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
          <tr>
            <th className="px-4 py-3">Date</th>
            <th className="px-4 py-3">Type</th>
            {nominatif && <th className="px-4 py-3">Patient</th>}
            <th className="px-4 py-3">Motif</th>
            <th className="px-4 py-3">Affection (libellé normalisé)</th>
            <th className="px-4 py-3">Groupe</th>
            <th className="px-4 py-3">Prise en charge</th>
            {nominatif && <th className="px-4 py-3"></th>}
          </tr>
        </thead>
        <tbody className="divide-y">
          {pagination.rows.map((r) => (
            <tr key={r.key} className="hover:bg-accent/40">
              <td className="px-4 py-3">{new Date(r.date).toLocaleDateString("fr-FR")}</td>
              <td className="px-4 py-3">{r.type}</td>
              {nominatif && <td className="px-4 py-3 font-medium">{r.patient.nom} {r.patient.prenom}<div className="font-mono text-[11px] text-muted-foreground">{r.patient.numero_dossier}</div></td>}
              <td className="px-4 py-3">{r.motif || "—"}</td>
              <td className="px-4 py-3">
                <div>{r.diagnosticNormalise}</div>
                {r.diagnostic && r.diagnostic.toUpperCase() !== r.diagnosticNormalise && (
                  <div className="text-[11px] text-muted-foreground">Libellé d'origine : {r.diagnostic}</div>
                )}
              </td>
              <td className="px-4 py-3">{r.groupe}</td>
              <td className="px-4 py-3">{r.urgence ? "Urgence" : "Programmée"}</td>
              {nominatif && (
                <td className="px-4 py-3 text-right">
                  <Link to="/patients/$id" params={{ id: r.patient.id }} className={btn}>Voir le dossier</Link>
                </td>
              )}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr><td colSpan={8} className="px-4 py-10 text-center text-sm text-muted-foreground">Aucun dossier ne correspond à ces filtres.</td></tr>
          )}
        </tbody>
      </table>
      <ListPagination {...pagination} />
    </div>
  );
});

/* --------------------------- Onglet statistiques -------------------------- */

function StatsTab({
  ds, rows, nz, nominatif,
}: {
  ds: Dataset;
  rows: ClinicalRow[];
  nz: ReturnType<typeof buildNormalizer>;
  nominatif: boolean;
}) {
  const [preset, setPreset] = useState("mois");
  const [from, setFrom] = useState(periodePreset("mois").from);
  const [to, setTo] = useState(periodePreset("mois").to);
  const [drill, setDrill] = useState<{ titre: string; rows: ClinicalRow[] } | null>(null);
  const [info, setInfo] = useState<{ titre: string; valeur: number | string; description: string } | null>(null);
  const [tranche, setTranche] = useState("");
  const [typeEvt, setTypeEvt] = useState("");
  const [source, setSource] = useState("");
  const [affections, setAffections] = useState<string[]>([]);
  const [affInput, setAffInput] = useState("");
  const affQuery = useDebouncedValue(affInput);
  const affSuggest = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) {
      if (r.type === "Intervention") continue;
      const d = r.diagnosticNormalise.trim();
      if (d) m.set(d, (m.get(d) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([d]) => d);
  }, [rows]);
  const addAff = (v: string) => {
    const t = v.trim();
    if (t && !affections.some((a) => a.toLowerCase() === t.toLowerCase())) setAffections([...affections, t]);
    setAffInput("");
  };

  useEffect(() => {
    if (preset === "perso") return;
    const p = periodePreset(preset);
    setFrom(p.from); setTo(p.to);
  }, [preset]);

  const stats: Stats = useMemo(
    () => computeStats(ds, nz, from, to, { tranche, type: typeEvt, source, affections }),
    [ds, nz, from, to, tranche, typeEvt, source, affections],
  );
  const inPeriod = useMemo(
    () => applyClinicalFilters(rows, { ...EMPTY_FILTERS, from, to, tranche, type: typeEvt, source }, nz)
      .filter((r) => !affections.length || affections.some((t) => nz.matches(r.diagnostic, t))),
    [rows, from, to, tranche, typeEvt, source, nz, affections],
  );
  const summaryBase = `Période du ${from ? new Date(from).toLocaleDateString("fr-FR") : "début"} au ${to ? new Date(to).toLocaleDateString("fr-FR") : "aujourd'hui"}`;
  const summary = affections.length ? `${summaryBase} — Affections : ${affections.join(", ")}` : summaryBase;

  const open = (titre: string, list: ClinicalRow[]) => setDrill({ titre, rows: list });
  const explain = (titre: string, valeur: number | string, description: string) => setInfo({ titre, valeur, description });
  const consRows = inPeriod.filter((r) => r.type === "Consultation" || r.type === "Consultation archivée");
  const uniqueConsRows = [...new Map(consRows.map((r) => [r.archive && r.patient.numero_dossier !== "—" ? `d:${r.patient.numero_dossier.trim().toLowerCase()}` : r.patient.id, r] as const)).values()];
  const currentConsRows = consRows.filter((r) => r.type === "Consultation");
  const consultById = useMemo(() => new Map(ds.consultations.map((c) => [c.id, c] as const)), [ds.consultations]);
  const firstConsByPatient = useMemo(() => {
    const dates = new Map<string, string>();
    for (const c of ds.consultations) {
      const previous = dates.get(c.patient_id);
      if (!previous || c.date_consultation < previous) dates.set(c.patient_id, c.date_consultation);
    }
    return dates;
  }, [ds.consultations]);
  const newConsRows = currentConsRows.filter((r) => firstConsByPatient.get(r.patient.id) === r.date);
  const interRows = inPeriod.filter((r) => r.type === "Intervention");
  const hospRows = inPeriod.filter((r) => r.type === "Hospitalisation" || r.type === "Mise en observation");
  const pct = (r: Stats["hospitalisations"]["occupation"]) => (r ? `${Math.round((r.numerateur / r.denominateur) * 1000) / 10} %` : "Données insuffisantes");

  return (
    <div className="space-y-5">
      <div className={`${card} flex flex-wrap items-end gap-3`}>
        <Field label="Période">
          <select className={input} value={preset} onChange={(e) => setPreset(e.target.value)}>
            <option value="jour">Aujourd'hui</option>
            <option value="mois">Mois en cours</option>
            <option value="trimestre">Trimestre en cours</option>
            <option value="annee">Année en cours</option>
            <option value="perso">Année / intervalle / date</option>
          </select>
        </Field>
        {preset === "perso" && <PeriodPicker from={from} to={to} onChange={(a, b) => { setFrom(a); setTo(b); }} />}
        <Field label="Tranche d'âge">
          <select className={input} value={tranche} onChange={(e) => setTranche(e.target.value)}>
            <option value="">Toutes</option>
            {(Object.keys(TRANCHE_LABEL) as (keyof typeof TRANCHE_LABEL)[]).map((t) => (
              <option key={t} value={t}>{TRANCHE_LABEL[t]}</option>
            ))}
          </select>
        </Field>
        <Field label="Type">
          <select className={input} value={typeEvt} onChange={(e) => setTypeEvt(e.target.value)}>
            <option value="">Tous</option>
            {ROW_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Données">
          <select className={input} value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">Actuelles + archives</option>
            <option value="actuel">Actuelles</option>
            <option value="archives">Archives</option>
          </select>
        </Field>
        <div className="min-w-[280px] flex-1">
          <Field label="Affections à monitorer">
            <div className="flex gap-2">
              <input className={input} list="stats-affections" value={affInput} onChange={(e) => setAffInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addAff(affInput); } }}
                placeholder="Tapez puis Entrée (ex. hernie, fx…)" />
              <button type="button" className={btn} onClick={() => addAff(affInput)}>Ajouter</button>
            </div>
            <SuggestList id="stats-affections" values={affSuggest} query={affQuery} />
          </Field>
          {affections.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {affections.map((a) => (
                <span key={a} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                  {a}
                  <button type="button" aria-label={`Retirer ${a}`} onClick={() => setAffections(affections.filter((x) => x !== a))}>×</button>
                </span>
              ))}
              <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setAffections([])}>Tout retirer</button>
            </div>
          )}
        </div>
        <div className="ml-auto flex gap-2">
          <button className={btn} onClick={() => exportStatsExcel(stats, summary)}><FileSpreadsheet className="h-4 w-4" /> Excel</button>
          <button className={btn} onClick={() => exportStatsPdf(stats, summary)}><FileText className="h-4 w-4" /> PDF</button>
          <button className={btnPrimary} onClick={() => {
            const p = periodePreset("mois");
            exportStatsPdf(computeStats(ds, nz, p.from, p.to), `Rapport mensuel — ${new Date().toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}`, "rapport-mensuel.pdf");
          }}><Download className="h-4 w-4" /> Rapport mensuel</button>
        </div>
      </div>

      <Section titre="Consultations">
        <Stat label="Consultations" value={stats.consultations.total} onClick={() => open("Consultations de la période", consRows)} />
        <Stat label="Patients uniques" value={stats.consultations.patientsUniques} hint="Un même patient peut avoir plusieurs consultations." onClick={() => open("Patients vus en consultation (une ligne par patient)", uniqueConsRows)} />
        <Stat label="Nouveaux patients" value={stats.consultations.nouveaux} hint="Première consultation enregistrée dans l'application." onClick={() => open("Nouveaux patients", newConsRows)} />
        <Stat label="Consultations de suivi" value={stats.consultations.suivi} onClick={() => open("Consultations de suivi", currentConsRows.filter((r) => firstConsByPatient.get(r.patient.id) !== r.date))} />
        <Stat label="Consultations en urgence" value={stats.consultations.urgences} hint="Motif mentionnant l'urgence." onClick={() => open("Consultations en urgence", currentConsRows.filter((r) => /urgen/i.test(consultById.get(r.recordId)?.motif ?? "")))} />
        <Stat label="Délai de prise en charge" value={stats.consultations.delaiMoyen === null ? "—" : `${stats.consultations.delaiMoyen} j`} hint={`Survenue → consultation · ${stats.consultations.delaiN} délai(s) renseigné(s) ; archives sans date de survenue.`} onClick={() => open("Consultations avec délai documenté", currentConsRows.filter((r) => { const c = consultById.get(r.recordId); return c && consultationDelayDays(c) !== null; }))} />
        <Stat label="Sexe ratio M/F" value={stats.consultations.sexeRatio === null ? "—" : stats.consultations.sexeRatio.toFixed(2).replace(".", ",")} hint={`${stats.consultations.garcons} garçons · ${stats.consultations.filles} filles (par consultation)`} onClick={() => open("Consultations par sexe", consRows.filter((r) => r.patient.sexe === "M" || r.patient.sexe === "F"))} />
      </Section>
      {affections.length > 0
        ? <AffectionsTable affections={affections} rows={inPeriod} ds={ds} nz={nz} onOpen={open} />
        : <TopTable titre="Principaux motifs de consultation" data={stats.consultations.motifs} onRow={(l) => open(`Motif : ${l}`, currentConsRows.filter((r) => consultById.get(r.recordId)?.motif?.trim() === l))} />}

      <Section titre="Patients">
        <Stat label="Tranches d'âge renseignées" value={stats.patients.tranches.reduce((s, t) => s + t.value, 0)} onClick={() => open("Tranches d'âge", consRows)} />
        <Stat label="Localités distinctes" value={stats.patients.localites.length} onClick={() => open("Localités", consRows.filter((r) => r.patient.adresse?.trim()))} />
        <Stat label="Provenances renseignées" value={stats.patients.provenances.reduce((s, t) => s + t.value, 0)} onClick={() => open("Provenances", currentConsRows.filter((r) => r.patient.structure_reference))} />
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartBar titre="Répartition par tranche d'âge" data={stats.patients.tranches} />
        <ChartBar titre="Répartition par sexe" data={stats.patients.sexes} />
        <TopTable titre="Localités" data={stats.patients.localites} onRow={(l) => open(`Localité : ${l}`, consRows.filter((r) => r.patient.adresse?.trim() === l))} />
        <TopTable titre="Provenances" data={stats.patients.provenances} onRow={(l) => open(`Provenance : ${l}`, currentConsRows.filter((r) => (PROVENANCE_LABEL[r.patient.structure_reference ?? ""] ?? r.patient.structure_reference) === l))} />
      </div>

      <Section titre="Affections">
        <Stat label="Affections distinctes" value={stats.affections.diagnostics.length} onClick={() => open("Affections", inPeriod.filter((r) => r.diagnostic && (r.type === "Consultation" || r.type === "Consultation archivée" || r.type === "Hospitalisation" || r.type === "Mise en observation")))} />
        <Stat label="Groupes représentés" value={stats.affections.groupes.length} onClick={() => open("Groupes d'affections", inPeriod.filter((r) => r.groupe))} />
        <Stat label="Diagnostics non classés" value={stats.qualite.diagnosticsNonNormalises} hint="À rattacher à un groupe dans l'onglet Abréviations." onClick={() => open("Diagnostics non classés", currentConsRows.filter((r) => r.diagnostic.trim() && nz.groupOf(r.diagnostic) === "(non classé)"))} />
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <TopTable titre="Affections les plus fréquentes (libellé normalisé)" data={stats.affections.diagnostics} onRow={(l) => open(`Affection : ${l}`, inPeriod.filter((r) => r.diagnosticNormalise === l))} />
        <TopTable titre="Groupes d'affections" data={stats.affections.groupes} onRow={(l) => open(`Groupe : ${l}`, inPeriod.filter((r) => r.groupe === l))} />
      </div>

      <Section titre="Hospitalisations">
         <Stat label="Admissions" value={stats.hospitalisations.admissions} onClick={() => open("Admissions de la période", hospRows)} />
         <Stat label="Journées d'hospitalisation" value={stats.hospitalisations.journees} onClick={() => open("Séjours de la période", hospRows)} />
         <Stat label="Durée moyenne de séjour" value={stats.hospitalisations.dms === null ? "Données insuffisantes" : `${stats.hospitalisations.dms} j`} hint="Séjours clôturés uniquement." onClick={() => open("Séjours clôturés", hospRows.filter((r) => r.statut === "cloturee"))} />
        <Stat
          label="Taux d'occupation des lits"
          value={pct(stats.hospitalisations.occupation)}
          hint={stats.hospitalisations.occupation
            ? `${stats.hospitalisations.occupation.numerateur} journées sur ${stats.hospitalisations.occupation.denominateur} journées-lits possibles (${stats.hospitalisations.litsConfigures} lits) — ${stats.hospitalisations.occupation.formule}`
            : "Capacité en lits non renseignée."}
           onClick={() => open("Séjours pris en compte pour l'occupation", hospRows)}
        />
      </Section>

      <Section titre="Interventions">
        <Stat label="Programmées" value={stats.interventions.programmees} onClick={() => explain("Interventions programmées", stats.interventions.programmees, "Nombre de programmations sur la période. Les programmations sans intervention réalisée ne figurent pas dans la liste des soins ci-dessous.")} />
        <Stat label="Réalisées" value={stats.interventions.realisees} onClick={() => open("Interventions réalisées", inPeriod.filter((r) => r.type === "Intervention"))} />
        <Stat label="En urgence" value={stats.interventions.urgentes} onClick={() => open("Interventions en urgence", inPeriod.filter((r) => r.type === "Intervention" && r.urgence))} />
        <Stat label="Annulées" value={stats.interventions.annulees} onClick={() => explain("Interventions annulées", stats.interventions.annulees, "Programmations annulées sur la période sélectionnée.")} />
        <Stat label="Reportées" value={stats.interventions.reportees} onClick={() => explain("Interventions reportées", stats.interventions.reportees, "Programmations reportées sur la période sélectionnée.")} />
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <TopTable titre="Actes les plus fréquents" data={stats.interventions.actes} onRow={(l) => open(`Acte : ${l}`, inPeriod.filter((r) => r.acte === l))} />
        <TopTable titre="Motifs d'annulation ou de report" data={stats.interventions.motifsAnnulation} empty="Aucun motif d'annulation renseigné." onRow={(l) => explain(`Motif : ${l}`, stats.interventions.motifsAnnulation.find((x) => x.label === l)?.value ?? 0, "Programmations annulées ou reportées sur la période sélectionnée.")} />
      </div>

      <Section titre="Délais de prise en charge">
        <Stat
          label="Consultation → intervention programmée"
          value={stats.delais.consultationIntervention === null ? "Données insuffisantes" : `${stats.delais.consultationIntervention} j`}
          hint={`Calculé sur ${stats.delais.consultationInterventionN} intervention(s) disposant d'une consultation antérieure.`}
           onClick={() => open("Interventions avec consultation antérieure", interRows)}
        />
        <Stat
          label="Admission → intervention urgente"
          value={stats.delais.admissionUrgence === null ? "Données insuffisantes" : `${stats.delais.admissionUrgence} j`}
          hint={`Calculé sur ${stats.delais.admissionUrgenceN} intervention(s) rattachée(s) à une hospitalisation.`}
           onClick={() => open("Interventions urgentes après admission", interRows.filter((r) => r.urgence))}
        />
      </Section>

      <Section titre="Résultats et suivi">
        <Stat
          label="Complications documentées"
          value={stats.suivi.complications ? `${stats.suivi.complications.numerateur} / ${stats.suivi.complications.denominateur}` : "Données insuffisantes"}
          hint={stats.suivi.complications
            ? `${stats.suivi.complications.numerateur} complications documentées sur ${stats.suivi.complications.denominateur} interventions dont les suites sont renseignées. Une absence de mention ne signifie pas absence de complication.`
            : "Aucune suite opératoire renseignée sur la période."}
          onClick={() => open("Interventions avec complication documentée", inPeriod.filter((r) => r.type === "Intervention" && (r.complication ?? "").trim()))}
        />
        <Stat label="Patients réopérés sur la période" value={stats.suivi.reprises} hint="Patients comptant plus d'une intervention dans la période." onClick={() => { const counts = new Map<string, number>(); interRows.forEach((r) => counts.set(r.patient.id, (counts.get(r.patient.id) ?? 0) + 1)); open("Patients réopérés", interRows.filter((r) => (counts.get(r.patient.id) ?? 0) > 1)); }} />
        <Stat label="Patients réadmis" value={stats.suivi.reAdmissions} hint="Patients comptant plus d'une admission dans la période." onClick={() => { const counts = new Map<string, number>(); hospRows.forEach((r) => counts.set(r.patient.id, (counts.get(r.patient.id) ?? 0) + 1)); open("Patients réadmis", hospRows.filter((r) => (counts.get(r.patient.id) ?? 0) > 1)); }} />
        <Stat label="Décès enregistrés" value={stats.suivi.deces} hint="Décès saisis pendant le séjour ou la consultation. Le suivi à 30 jours après la sortie n'est pas recueilli dans l'application." onClick={() => open("Décès enregistrés", inPeriod.filter((r) => (r.type === "Hospitalisation" || r.type === "Mise en observation") ? r.issue === "decede" : r.type === "Consultation" && r.statut === "deces"))} />
        <Stat label="Rendez-vous honorés" value={stats.suivi.rdvHonores} onClick={() => explain("Rendez-vous honorés", stats.suivi.rdvHonores, "Rendez-vous honorés sur la période sélectionnée.")} />
        <Stat label="Rendez-vous manqués ou annulés" value={stats.suivi.rdvManques} onClick={() => explain("Rendez-vous manqués ou annulés", stats.suivi.rdvManques, "Rendez-vous annulés ou prévus à une date déjà passée.")} />
      </Section>

      <Section titre="Qualité des données">
        <Stat label="Dossiers incomplets" value={stats.qualite.dossiersIncomplets} hint="Date de naissance, téléphone du parent ou adresse manquants." onClick={() => open("Dossiers incomplets", inPeriod.filter((r) => !r.archive && (!r.patient.date_naissance || !r.patient.telephone_parent || !r.patient.adresse)))} />
        <Stat label="Diagnostics non normalisés" value={stats.qualite.diagnosticsNonNormalises} hint="À rattacher à un groupe d'affections." onClick={() => open("Diagnostics non normalisés", currentConsRows.filter((r) => r.diagnostic.trim() && nz.groupOf(r.diagnostic) === "(non classé)"))} />
        <Stat label="Comptes rendus opératoires absents" value={stats.qualite.crAbsents} onClick={() => open("Interventions sans compte rendu", inPeriod.filter((r) => r.type === "Intervention"))} />
        <Stat label="Issues d'hospitalisation non renseignées" value={stats.qualite.issuesNonRenseignees} hint="Séjours sortis sans devenir du patient." onClick={() => open("Issues d'hospitalisation non renseignées", hospRows.filter((r) => r.statut === "cloturee" && !r.issue))} />
      </Section>

      <div className={card}>
        <h3 className="mb-3 font-semibold">Évolution mensuelle</h3>
        {stats.courbe.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Aucune activité enregistrée sur la période choisie.</p>
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={stats.courbe}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="mois" fontSize={12} /><YAxis fontSize={12} allowDecimals={false} />
                <Tooltip /><Legend />
                <Line type="monotone" dataKey="consultations" name="Consultations" stroke="#38bdf8" strokeWidth={2} />
                <Line type="monotone" dataKey="hospitalisations" name="Hospitalisations" stroke="#f59e0b" strokeWidth={2} />
                <Line type="monotone" dataKey="interventions" name="Interventions" stroke="#0ea5e9" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <Dialog open={!!drill} onOpenChange={(o) => !o && setDrill(null)}>
        <DialogContent className="max-h-[85vh] max-w-5xl overflow-y-auto">
          <DialogHeader><DialogTitle>{drill?.titre} — {drill?.rows.length ?? 0} dossier(s)</DialogTitle></DialogHeader>
          {drill && <ResultsTable rows={drill.rows} nominatif={nominatif} />}
        </DialogContent>
      </Dialog>
      <Dialog open={!!info} onOpenChange={(o) => !o && setInfo(null)}>
        <DialogContent><DialogHeader><DialogTitle>{info?.titre}</DialogTitle></DialogHeader>
          <p className="text-2xl font-semibold tabular-nums">{info?.valeur}</p>
          <p className="text-sm text-muted-foreground">{info?.description}</p>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="mb-3 text-lg font-semibold">{titre}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">{children}</div>
    </div>
  );
}

function Stat({ label, value, hint, onClick }: { label: string; value: number | string; hint?: string; onClick?: () => void }) {
  return (
    <Button type="button" variant="outline"
      className="h-auto min-h-24 w-full flex-col items-start justify-start whitespace-normal rounded-lg bg-card p-4 text-left shadow-sm hover:border-primary hover:bg-accent/40"
      onClick={onClick}
    >
      <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      {hint && <div className="mt-1 text-[11px] leading-snug text-muted-foreground">{hint}</div>}
    </Button>
  );
}

function TopTable({
  titre, data, onRow, empty = "Aucune donnée renseignée pour cette période.",
}: { titre: string; data: { label: string; value: number }[]; onRow?: (label: string) => void; empty?: string }) {
  return (
    <div className={`${card} p-0`}>
      <h3 className="border-b px-4 py-3 font-semibold">{titre}</h3>
      {data.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y">
           {[...data].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)).map((d) => (
             <li key={d.label}>
               {onRow ? <Button type="button" variant="ghost" className="h-auto w-full justify-between rounded-none px-4 py-2 text-left text-sm font-normal" onClick={() => onRow(d.label)}>
                 <span className="min-w-0 truncate pr-3">{d.label}</span><span className="font-semibold">{d.value}</span>
               </Button> : <div className="flex items-center justify-between px-4 py-2 text-sm"><span className="truncate pr-3">{d.label}</span><span className="font-semibold">{d.value}</span></div>}
             </li>
           ))}
        </ul>
      )}
    </div>
  );
}

function ChartBar({ titre, data }: { titre: string; data: { label: string; value: number }[] }) {
  return (
    <div className={card}>
      <h3 className="mb-3 font-semibold">{titre}</h3>
      {data.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Aucune donnée renseignée pour cette période.</p>
      ) : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="label" fontSize={11} /><YAxis fontSize={12} allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="value" name="Cas" fill="#7dd3fc" stroke="#38bdf8" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

/* -------------------------- Onglet référentiel --------------------------- */

type SynRow = { id: string; terme: string; libelle_normalise: string; groupe_id: string | null; note: string | null };

function ReferentielTab({ onChanged }: { onChanged: () => void }) {
  const [syn, setSyn] = useState<SynRow[]>([]);
  const [groupes, setGroupes] = useState<{ id: string; nom: string }[]>([]);
  const [terme, setTerme] = useState("");
  const [libelle, setLibelle] = useState("");
  const [groupe, setGroupe] = useState("");
  const [note, setNote] = useState("");

  const load = async () => {
    const [s, g] = await Promise.all([
      supabase.from("diagnostic_synonymes").select("id,terme,libelle_normalise,groupe_id,note").order("libelle_normalise"),
      supabase.from("groupes_diagnostiques").select("id,nom").order("nom"),
    ]);
    setSyn((s.data ?? []) as SynRow[]);
    setGroupes(g.data ?? []);
  };
  useEffect(() => { load(); }, []);

  const add = async () => {
    if (!terme.trim() || !libelle.trim()) return toast.error("Indiquez le terme saisi et le libellé normalisé.");
    const nouveaux = libelle.split(/[|;]/).map((x) => x.trim().toUpperCase()).filter(Boolean);
    const existant = syn.find((s) => s.terme.trim().toLowerCase() === terme.trim().toLowerCase());
    if (existant) {
      const actuels = existant.libelle_normalise.split(/\s*[|;]\s*/).map((x) => x.trim().toUpperCase()).filter(Boolean);
      const fusion = [...new Set([...actuels, ...nouveaux])];
      const { error } = await supabase.from("diagnostic_synonymes").update({
        libelle_normalise: fusion.join(" | "),
        groupe_id: groupe || existant.groupe_id, note: note.trim() || existant.note,
      }).eq("id", existant.id);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase.from("diagnostic_synonymes").insert({
        terme: terme.trim(), libelle_normalise: nouveaux.join(" | "),
        groupe_id: groupe || null, note: note.trim() || null,
      });
      if (error) return toast.error(error.message);
    }
    setTerme(""); setLibelle(""); setNote("");
    toast.success(existant ? "Libellé(s) ajouté(s) au terme existant" : "Libellé enregistré");
    load(); onChanged();
  };
  const removeLabel = async (s: SynRow, lib: string) => {
    const rest = s.libelle_normalise.split(/\s*[|;]\s*/).map((x) => x.trim()).filter((x) => x && x !== lib);
    if (!rest.length) return remove(s.id);
    const { error } = await supabase.from("diagnostic_synonymes").update({ libelle_normalise: rest.join(" | ") }).eq("id", s.id);
    if (error) return toast.error(error.message);
    load(); onChanged();
  };
  const remove = async (id: string) => {
    const { error } = await supabase.from("diagnostic_synonymes").delete().eq("id", id);
    if (error) return toast.error(error.message);
    load(); onChanged();
  };

  return (
    <div className="space-y-4">
      <div className={card}>
        <h3 className="mb-1 font-semibold">Abréviations diagnostiques</h3>
        <p className="mb-4 text-sm text-muted-foreground">
          Le libellé écrit par le soignant reste inchangé dans le dossier. Le libellé normalisé sert uniquement à la
          recherche et aux statistiques. N'associez que des termes dont l'équivalence est certaine.
        </p>
        <div className="grid gap-3 md:grid-cols-4">
          <Field label="Terme ou abréviation saisi"><input className={input} value={terme} onChange={(e) => setTerme(e.target.value)} placeholder="fx" /></Field>
          <Field label="Libellé(s) normalisé(s) — séparez par ;"><input className={input} value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="BOIS VERT ; BOIS VERRE" /></Field>
          <Field label="Groupe d'affections">
            <select className={input} value={groupe} onChange={(e) => setGroupe(e.target.value)}>
              <option value="">Aucun</option>
              {groupes.map((g) => <option key={g.id} value={g.id}>{g.nom}</option>)}
            </select>
          </Field>
          <Field label="Note (facultatif)"><input className={input} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </div>
        <button className={`${btnPrimary} mt-4`} onClick={add}><Plus className="h-4 w-4" /> Ajouter</button>
      </div>

      <div className={`${card} p-0`}>
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Terme saisi</th>
              <th className="px-4 py-3">Libellé normalisé</th>
              <th className="px-4 py-3">Groupe</th>
              <th className="px-4 py-3">Note</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {syn.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-2">{s.terme}</td>
                <td className="px-4 py-2">
                  <div className="flex flex-wrap gap-1">
                    {s.libelle_normalise.split(/\s*[|;]\s*/).filter(Boolean).map((lib) => (
                      <span key={lib} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                        {lib}
                        <button type="button" aria-label={`Retirer ${lib}`} onClick={() => removeLabel(s, lib)}>×</button>
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-2">{groupes.find((g) => g.id === s.groupe_id)?.nom ?? "—"}</td>
                <td className="px-4 py-2 text-muted-foreground">{s.note ?? "—"}</td>
                <td className="px-4 py-2 text-right">
                  <button className="text-destructive hover:underline" onClick={() => remove(s.id)}><Trash2 className="h-4 w-4" /></button>
                </td>
              </tr>
            ))}
            {syn.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">Aucun libellé normalisé enregistré.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className={card}>
        <h3 className="mb-2 flex items-center gap-2 font-semibold"><Users className="h-4 w-4" /> Groupes d'affections</h3>
        <p className="text-sm text-muted-foreground">
          Les groupes se gèrent dans la page « Pathologies ». Ils sont réutilisés ici pour classer les libellés normalisés.
        </p>
      </div>
    </div>
  );
}

const PERIOD_YEARS = Array.from({ length: new Date().getFullYear() - 2014 }, (_, i) => new Date().getFullYear() - i);

function PeriodPicker({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
  const [mode, setMode] = useState<"toutes" | "intervalle" | "annee" | "date">(() => {
    if (!from && !to) return "toutes";
    if (from && from === to) return "date";
    if (/^\d{4}-01-01$/.test(from) && to === `${from.slice(0, 4)}-12-31`) return "annee";
    return "intervalle";
  });
  const year = /^\d{4}/.test(from) ? from.slice(0, 4) : "";
  return (
    <>
      <Field label="Type de période">
        <select className={input} value={mode} onChange={(e) => {
          const m = e.target.value as typeof mode; setMode(m);
          if (m === "toutes") onChange("", "");
          if (m === "annee") { const y = year || String(new Date().getFullYear()); onChange(`${y}-01-01`, `${y}-12-31`); }
          if (m === "date") onChange(from || new Date().toISOString().slice(0, 10), from || new Date().toISOString().slice(0, 10));
        }}>
          <option value="toutes">Toutes</option>
          <option value="annee">Année</option>
          <option value="intervalle">Intervalle de dates</option>
          <option value="date">Date précise</option>
        </select>
      </Field>
      {mode === "annee" && (
        <Field label="Année">
          <select className={input} value={year} onChange={(e) => onChange(`${e.target.value}-01-01`, `${e.target.value}-12-31`)}>
            {PERIOD_YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </Field>
      )}
      {mode === "date" && (
        <Field label="Date"><input type="date" className={input} value={from} onChange={(e) => onChange(e.target.value, e.target.value)} /></Field>
      )}
      {mode === "intervalle" && (<>
        <Field label="Du"><input type="date" className={input} value={from} onChange={(e) => onChange(e.target.value, to)} /></Field>
        <Field label="Au"><input type="date" className={input} value={to} onChange={(e) => onChange(from, e.target.value)} /></Field>
      </>)}
    </>
  );
}

function AffectionsTable({ affections, rows, ds, nz, onOpen }: {
  affections: string[]; rows: ClinicalRow[]; ds: Dataset; nz: ReturnType<typeof buildNormalizer>;
  onOpen: (titre: string, list: ClinicalRow[]) => void;
}) {
  const data = useMemo(() => {
    const consById = new Map(ds.consultations.map((c) => [c.id, c] as const));
    const days = (a?: string | null, b?: string | null) => {
      if (!a || !b) return null;
      const d = (new Date(b).getTime() - new Date(a).getTime()) / 86_400_000;
      return isNaN(d) || d < 0 ? null : Math.round(d);
    };
     return affections.map((a) => {
      const list = rows.filter((r) => nz.matches(r.diagnostic, a));
      const delais: number[] = [];
      for (const r of list) {
        if (r.type !== "Consultation") continue;
        const c = consById.get(r.recordId);
        const d = days(c?.date_survenue, c?.date_consultation);
        if (d !== null) delais.push(d);
      }
      delais.sort((x, y) => x - y);
      const moy = delais.length ? Math.round((delais.reduce((s, x) => s + x, 0) / delais.length) * 10) / 10 : null;
      const med = delais.length ? delais[Math.floor(delais.length / 2)] : null;
      return {
        a, list, total: list.length,
        patients: new Set(list.map((r) => r.patient.id)).size,
        moy, med, min: delais[0] ?? null, max: delais[delais.length - 1] ?? null, n: delais.length,
      };
     }).sort((a, b) => b.total - a.total || a.a.localeCompare(b.a));
  }, [affections, rows, ds, nz]);
  const j = (v: number | null) => (v === null ? "—" : `${String(v).replace(".", ",")} j`);
  return (
    <div className={`${card} overflow-x-auto p-0`}>
      <h3 className="px-4 pt-4 font-semibold">Affections monitorées</h3>
      <p className="px-4 pb-2 text-xs text-muted-foreground">Délai de prise en charge = jours entre la date de survenue et la consultation (consultations où la date de survenue est renseignée).</p>
      <table className="w-full text-sm">
        <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
          <tr><th className="px-4 py-2">Affection</th><th className="px-4 py-2 text-right">Dossiers</th><th className="px-4 py-2 text-right">Patients</th><th className="px-4 py-2 text-right">Délai moyen</th><th className="px-4 py-2 text-right">Médian</th><th className="px-4 py-2 text-right">Min – Max</th><th className="px-4 py-2 text-right">Délais connus</th></tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.a} className="cursor-pointer border-t hover:bg-muted/30" onClick={() => onOpen(`Affection : ${d.a}`, d.list)}>
              <td className="px-4 py-2 font-medium">{d.a}</td>
              <td className="px-4 py-2 text-right font-semibold">{d.total}</td>
              <td className="px-4 py-2 text-right">{d.patients}</td>
              <td className="px-4 py-2 text-right">{j(d.moy)}</td>
              <td className="px-4 py-2 text-right">{j(d.med)}</td>
              <td className="px-4 py-2 text-right">{d.min === null ? "—" : `${d.min} – ${d.max} j`}</td>
              <td className="px-4 py-2 text-right text-muted-foreground">{d.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
