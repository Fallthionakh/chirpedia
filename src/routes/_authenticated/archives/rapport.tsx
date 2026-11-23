import { SearchableSelect } from "@/components/SearchableSelect";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  BarChart3, FileSpreadsheet, FileText, Archive, Calendar,
  Users, Baby, Stethoscope, Activity,
} from "lucide-react";
import {
  moisLabel, trancheArchive, MOIS_LABELS,
  exportRapportArchivesPdf, exportRapportArchivesXlsx, type StatSection, type ArchiveRow,
} from "@/lib/archives-export";
import { RapportArchivesStandard } from "@/components/RapportArchivesStandard";
import { RapportFiltres, matchRapport } from "@/components/RapportFiltres";
import { useArchiveYears } from "./index";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/archives/rapport")({
  head: () => ({
    meta: [
      { title: "Rapport consultations archivées — CHIRPEDIA" },
      { name: "description", content: "Rapport statistique des consultations archivées par année, mois, sexe, tranche d'âge et diagnostic." },
      { property: "og:title", content: "Rapport consultations archivées — CHIRPEDIA" },
      { property: "og:description", content: "Statistiques des consultations archivées avec export Excel et PDF." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RapportArchives,
});

type Row = ArchiveRow;

function countBy<T>(rows: T[], key: (r: T) => string): { label: string; valeur: number }[] {
  const map = new Map<string, number>();
  for (const r of rows) {
    const k = key(r) || "Non renseigné";
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()].map(([label, valeur]) => ({ label, valeur })).sort((a, b) => b.valeur - a.valeur);
}

const CARD_THEMES = [
  {
    icon: Calendar,
    ring: "ring-chart-1/40",
    bg: "bg-chart-1/10",
    text: "text-chart-1",
    bar: "bg-chart-1",
  },
  {
    icon: Activity,
    ring: "ring-chart-2/40",
    bg: "bg-chart-2/10",
    text: "text-chart-2",
    bar: "bg-chart-2",
  },
  {
    icon: Users,
    ring: "ring-chart-3/40",
    bg: "bg-chart-3/10",
    text: "text-chart-3",
    bar: "bg-chart-3",
  },
  {
    icon: Baby,
    ring: "ring-chart-4/40",
    bg: "bg-chart-4/10",
    text: "text-chart-4",
    bar: "bg-chart-4",
  },
  {
    icon: Stethoscope,
    ring: "ring-chart-5/40",
    bg: "bg-chart-5/10",
    text: "text-chart-5",
    bar: "bg-chart-5",
  },
];

function StatCard({
  section,
  total,
  theme,
}: {
  section: StatSection;
  total: number;
  theme: (typeof CARD_THEMES)[number];
}) {
  const Icon = theme.icon;
  const max = Math.max(...section.lignes.map((l) => l.valeur), 1);
  return (
    <div className={cn(
      "group relative overflow-hidden rounded-xl border bg-card shadow-soft transition-all hover:shadow-elevated hover:-translate-y-0.5",
      "ring-1",
      theme.ring,
    )}>
      <div className={cn("absolute left-0 top-0 h-full w-1", theme.bar)} />
      <div className="border-b bg-muted/30 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <div className={cn("flex h-7 w-7 items-center justify-center rounded-lg", theme.bg, theme.text)}>
            <Icon className="h-4 w-4" />
          </div>
          <span className="text-sm font-semibold">{section.titre}</span>
        </div>
      </div>
      <div className="max-h-[320px] overflow-y-auto p-1">
        {section.lignes.length === 0 ? (
          <div className="px-3 py-6 text-center text-sm text-muted-foreground">Aucune donnée</div>
        ) : (
          <div className="divide-y">
            {section.lignes.map((l) => {
              const pct = total ? (l.valeur / total) * 100 : 0;
              return (
                <div key={l.label} className="relative px-3 py-2">
                  <div
                    className={cn("absolute bottom-0 left-0 top-0 opacity-10 transition-all", theme.bar)}
                    style={{ width: `${(l.valeur / max) * 100}%` }}
                  />
                  <div className="relative flex items-center justify-between gap-3">
                    <span className="truncate text-sm">{l.label}</span>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className={cn("min-w-[2rem] text-right text-sm font-semibold tabular-nums", theme.text)}>
                        {l.valeur}
                      </span>
                      <span className="w-12 text-right text-xs text-muted-foreground tabular-nums">
                        {total ? `${pct.toFixed(1)}%` : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function RapportArchives() {
  const years = useArchiveYears();
  const [annee, setAnnee] = useState<string>("toutes");
  const [mois, setMois] = useState<string>("tous");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [sexe, setSexe] = useState("");
  const [tranche, setTranche] = useState("");

  useEffect(() => {
    setLoading(true);
    (async () => {
      const all: Row[] = [];
      let from = 0;
      for (;;) {
        let query = supabase
          .from("archives_consultations")
          .select("numero_dossier,nom,prenom,adresse,age_texte,sexe,telephone,revoyez_vous,diagnostic,mois_cs,frequence,annee,mois,age_mois")
          .range(from, from + 999);
        if (annee !== "toutes") query = annee === "inconnu" ? query.is("annee", null) : query.eq("annee", Number(annee));
        const { data } = await query;
        const batch = (data ?? []) as Row[];
        all.push(...batch);
        if (batch.length < 1000) break;
        from += 1000;
        if (from > 20000) break;
      }
      setRows(all);
      setLoading(false);
    })();
  }, [annee]);

  const filtered = useMemo(() => rows.filter((r) => {
    if (mois !== "tous") {
      if (mois === "inconnu" ? !!r.mois : r.mois !== Number(mois)) return false;
    }
    if (sexe && (r.sexe ?? "") !== sexe) return false;
    if (tranche && trancheArchive(r.age_mois) !== tranche) return false;
    if (q.trim()) {
      const champs = [r.diagnostic, r.nom, r.prenom, r.adresse, r.numero_dossier, r.telephone];
      if (!champs.some((c) => matchRapport(c, q))) return false;
    }
    return true;
  }), [rows, mois, sexe, tranche, q]);

  const sections: StatSection[] = useMemo(() => {
    const parAnnee = countBy(filtered, (r) => (r.annee ? String(r.annee) : "Année inconnue")).sort((a, b) => b.label.localeCompare(a.label));
    const parMois = countBy(filtered, (r) => (r.mois ? moisLabel(r.mois) : "Mois inconnu"))
      .sort((a, b) => MOIS_LABELS.indexOf(a.label) - MOIS_LABELS.indexOf(b.label));
    const parSexe = countBy(filtered, (r) => (r.sexe === "M" ? "Garçon" : r.sexe === "F" ? "Fille" : "Non renseigné"));
    const parTranche = countBy(filtered, (r) => trancheArchive(r.age_mois));
    const parDiag = countBy(filtered, (r) => r.diagnostic ?? "Non renseigné").slice(0, 30);
    return [
      { titre: "Consultations par année", lignes: parAnnee },
      { titre: "Consultations par mois", lignes: parMois },
      { titre: "Répartition par sexe", lignes: parSexe },
      { titre: "Répartition par tranche d'âge", lignes: parTranche },
      { titre: "Top 30 diagnostics", lignes: parDiag },
    ];
  }, [filtered]);

  const total = filtered.length;
  const sousTitre = `${annee === "toutes" ? "Toutes les années" : annee === "inconnu" ? "Année inconnue" : `Année ${annee}`} · ${mois === "tous" ? "tous les mois" : mois === "inconnu" ? "mois inconnu" : MOIS_LABELS[Number(mois) - 1]}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <BarChart3 className="h-6 w-6 text-primary" strokeWidth={2.5} /> Rapport de consultations — Archives
          </h1>
          <p className="text-sm text-muted-foreground">{sousTitre} — {total} consultation(s)</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/archives" className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-accent">
            <Archive className="h-4 w-4" /> Registre
          </Link>
          <button type="button" disabled={total === 0} onClick={() => exportRapportArchivesXlsx(sections, total)}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50">
            <FileSpreadsheet className="h-4 w-4" /> Excel
          </button>
          <button type="button" disabled={total === 0} onClick={() => exportRapportArchivesPdf(sections, sousTitre, total)}
            className="inline-flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50">
            <FileText className="h-4 w-4" /> PDF
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchableSelect value={annee} onChange={(e) => setAnnee(e.target.value)} className="h-10 rounded-md border bg-card px-3 text-sm">
          <option value="toutes">Toutes les années</option>
          {years.map((y) => (
            <option key={String(y.annee ?? "inconnu")} value={String(y.annee ?? "inconnu")}>
              {y.annee ?? "Année inconnue"} ({y.count})
            </option>
          ))}
        </SearchableSelect>
        <SearchableSelect value={mois} onChange={(e) => setMois(e.target.value)} className="h-10 rounded-md border bg-card px-3 text-sm">
          <option value="tous">Tous les mois</option>
          {MOIS_LABELS.map((m, i) => <option key={m} value={String(i + 1)}>{m}</option>)}
          <option value="inconnu">Mois inconnu</option>
        </SearchableSelect>
        <SearchableSelect value={sexe} onChange={(e) => setSexe(e.target.value)} className="h-10 rounded-md border bg-card px-3 text-sm">
          <option value="">Tous les sexes</option>
          <option value="M">Garçon</option>
          <option value="F">Fille</option>
        </SearchableSelect>
        <SearchableSelect value={tranche} onChange={(e) => setTranche(e.target.value)} className="h-10 rounded-md border bg-card px-3 text-sm">
          <option value="">Toutes les tranches d'âge</option>
          {["0 à 28 jours", "29 jours à 35 mois", "3 à 6 ans", "7 à 11 ans", "12 à 15 ans", "Plus de 15 ans", "Inconnu"].map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </SearchableSelect>
      </div>

      <RapportFiltres
        value={q}
        onChange={setQ}
        placeholder="Rechercher un diagnostic, un nom, une adresse, un numéro…"
        resultats={filtered.length}
      />

      {loading ? (
        <div className="rounded-lg border bg-card p-8 text-center text-muted-foreground shadow-sm">Chargement des archives…</div>
      ) : (
        <>
          {/* Total & breakdown cards at the top */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="relative overflow-hidden rounded-xl border bg-gradient-to-br from-primary to-info p-5 text-primary-foreground shadow-soft sm:col-span-2 lg:col-span-3">
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium opacity-90">Total des consultations</p>
                  <p className="text-4xl font-semibold tracking-tight">{total}</p>
                  <p className="text-xs opacity-80">{sousTitre}</p>
                </div>
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/15 backdrop-blur-sm">
                  <BarChart3 className="h-7 w-7" />
                </div>
              </div>
              <div className="pointer-events-none absolute -right-6 -top-6 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
            </div>
            {sections.map((s, i) => (
              <StatCard key={s.titre} section={s} total={total} theme={CARD_THEMES[i % CARD_THEMES.length]} />
            ))}
          </div>

          <RapportArchivesStandard rows={filtered} sousTitre={sousTitre} />
        </>
      )}
    </div>
  );
}
