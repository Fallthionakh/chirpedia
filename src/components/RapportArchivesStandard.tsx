import { Fragment, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import {
  TRANCHES_CONS, TRANCHES_NOUV, EMPTY_TRANCHES,
  buildPathoGroupeIndex, resolveAllPathoGroupes,
  type TrancheCons,
} from "@/lib/rapports";
import { exportRapportCsv, exportRapportPdf, exportRapportXlsx } from "@/lib/rapports-export";
import type { ArchiveRow } from "@/lib/archives-export";

/** Tranche d'âge à partir de l'âge archivé exprimé en mois. */
function trancheFromMois(m: number | null | undefined): TrancheCons {
  if (m === null || m === undefined) return "hors";
  if (m <= 1) return "0_28j";
  if (m < 36) return "29j_35m";
  const ans = Math.floor(m / 12);
  if (ans <= 6) return "3_6a";
  if (ans <= 11) return "7_11a";
  if (ans <= 15) return "12_15a";
  return "hors";
}

type Row = {
  diag: string;
  M: number;
  F: number;
  age: Record<TrancheCons, number>;
  nouv: Record<TrancheCons, number>;
  totNouv: number;
  anciens: number;
  total: number;
};

type GroupData = { name: string; total: Row; children: Row[] };

function emptyRow(diag: string): Row {
  return { diag, M: 0, F: 0, age: { ...EMPTY_TRANCHES }, nouv: { ...EMPTY_TRANCHES }, totNouv: 0, anciens: 0, total: 0 };
}

export function RapportArchivesStandard({ rows, sousTitre }: { rows: ArchiveRow[]; sousTitre: string }) {
  const { data: idx } = useQuery({
    queryKey: ["patho-groupe-index"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const [pathosRes, groupesRes, synRes] = await Promise.all([
        supabase.from("pathologies").select("nom, groupe_id"),
        supabase.from("groupes_diagnostiques").select("id, nom"),
        supabase.from("diagnostic_synonymes").select("terme, libelle_normalise"),
      ]);
      return buildPathoGroupeIndex((pathosRes.data ?? []) as never[], (groupesRes.data ?? []) as never[], (synRes.data ?? []) as never[]);
    },
  });

  const groupsData = useMemo<GroupData[]>(() => {
    if (!idx) return [];
    const groups = new Map<string, { total: Row; children: Map<string, Row> }>();
    const accum = (r: Row, c: ArchiveRow) => {
      if (c.sexe === "M") r.M++;
      else if (c.sexe === "F") r.F++;
      const tr = trancheFromMois(c.age_mois);
      r.age[tr]++;
      const isNew = (c.frequence ?? "").toUpperCase().startsWith("NOUV");
      if (isNew) { r.totNouv++; r.nouv[tr]++; } else r.anciens++;
      r.total++;
    };
    for (const c of rows) {
      const doneGroups = new Set<string>();
      for (const { patho, groupe } of resolveAllPathoGroupes(c.diagnostic, idx)) {
        let g = groups.get(groupe);
        if (!g) { g = { total: emptyRow(groupe), children: new Map() }; groups.set(groupe, g); }
        let child = g.children.get(patho);
        if (!child) { child = emptyRow(patho); g.children.set(patho, child); }
        accum(child, c);
        if (!doneGroups.has(groupe)) { doneGroups.add(groupe); accum(g.total, c); }
      }
    }
    const arr = Array.from(groups.entries()).map(([name, g]) => ({
      name,
      total: g.total,
      children: Array.from(g.children.values()).sort((a, b) => b.total - a.total),
    }));
    arr.sort((a, b) => {
      if (a.name === "(sans groupe)") return 1;
      if (b.name === "(sans groupe)") return -1;
      return a.name.localeCompare(b.name);
    });
    return arr;
  }, [rows, idx]);

  const totals = useMemo(() => {
    const t = emptyRow("TOTAL");
    for (const g of groupsData) {
      const r = g.total;
      t.M += r.M; t.F += r.F;
      TRANCHES_CONS.forEach((x) => (t.age[x.key] += r.age[x.key]));
      TRANCHES_NOUV.forEach((x) => (t.nouv[x.key] += r.nouv[x.key]));
      t.totNouv += r.totNouv; t.anciens += r.anciens; t.total += r.total;
    }
    return t;
  }, [groupsData]);

  function buildExport() {
    const header = [
      "Groupe / Affection", "Sexe M", "Sexe F",
      ...TRANCHES_CONS.map((t) => "Age " + t.label),
      ...TRANCHES_NOUV.map((t) => "Nouv " + t.label),
      "Total nouveaux", "Anciens malades", "Total consultations",
    ];
    const sections = groupsData.map((g) => ({
      nom: g.name,
      lignes: g.children.map((r) => [
        r.diag, r.M, r.F,
        ...TRANCHES_CONS.map((t) => r.age[t.key]),
        ...TRANCHES_NOUV.map((t) => r.nouv[t.key]),
        r.totNouv, r.anciens, r.total,
      ] as (string | number)[]),
    }));
    const total = [
      totals.diag, totals.M, totals.F,
      ...TRANCHES_CONS.map((t) => totals.age[t.key]),
      ...TRANCHES_NOUV.map((t) => totals.nouv[t.key]),
      totals.totNouv, totals.anciens, totals.total,
    ];
    return {
      fichier: `rapport-archives-standard_${new Date().toISOString().slice(0, 10)}`,
      titre: "Rapport des consultations (archives)",
      sousTitre,
      header,
      body: [],
      sections,
      total,
    };
  }

  const colSpan = 3 + TRANCHES_CONS.length + TRANCHES_NOUV.length + 3;
  const cell = (v: number) => <td className="border px-2 py-1 text-center">{v || ""}</td>;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 text-primary" />
          <div>
            <CardTitle className="text-base">Rapport de consultations (modèle standard)</CardTitle>
            <p className="text-xs text-muted-foreground">{sousTitre} — répartition par groupe de pathologie puis par affection.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => exportRapportXlsx(buildExport())} disabled={groupsData.length === 0}>
            <FileSpreadsheet className="mr-1 h-4 w-4" /> Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportRapportCsv(buildExport())} disabled={groupsData.length === 0}>
            <Download className="mr-1 h-4 w-4" /> CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportRapportPdf(buildExport())} disabled={groupsData.length === 0}>
            <FileText className="mr-1 h-4 w-4" /> PDF
          </Button>
        </div>
      </CardHeader>
      <CardContent className="overflow-x-auto p-0">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="bg-muted/60 text-muted-foreground">
              <th rowSpan={2} className="sticky left-0 z-10 border bg-muted/60 px-3 py-2 text-left">Groupe / Affection</th>
              <th colSpan={2} className="border px-2 py-1">Sexe</th>
              <th colSpan={TRANCHES_CONS.length} className="border px-2 py-1">Âge</th>
              <th colSpan={TRANCHES_NOUV.length} className="border px-2 py-1">Nouveaux malades</th>
              <th rowSpan={2} className="border px-2 py-1">Tot. nv</th>
              <th rowSpan={2} className="border px-2 py-1">Anciens</th>
              <th rowSpan={2} className="border px-2 py-1">Csltations<br />Nouv+Anc</th>
            </tr>
            <tr className="bg-muted/40">
              <th className="border px-2 py-1">M</th>
              <th className="border px-2 py-1">F</th>
              {TRANCHES_CONS.map((t) => <th key={t.key} className="border px-2 py-1">{t.label}</th>)}
              {TRANCHES_NOUV.map((t) => <th key={"n" + t.key} className="border px-2 py-1">{t.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {groupsData.length === 0 && (
              <tr><td colSpan={colSpan} className="px-3 py-6 text-center text-muted-foreground">Aucune consultation archivée sur la période.</td></tr>
            )}
            {groupsData.map((g) => (
              <Fragment key={g.name}>
                <tr className="bg-primary/5">
                  <td colSpan={colSpan} className="border px-3 py-1.5 text-left text-[13px] font-semibold uppercase tracking-wide text-primary">{g.name}</td>
                </tr>
                {g.children.map((r) => (
                  <tr key={g.name + "|" + r.diag} className="hover:bg-muted/30">
                    <td className="sticky left-0 z-10 border bg-card px-3 py-1.5 pl-8 text-left">{r.diag}</td>
                    {cell(r.M)}{cell(r.F)}
                    {TRANCHES_CONS.map((t) => <Fragment key={t.key}>{cell(r.age[t.key])}</Fragment>)}
                    {TRANCHES_NOUV.map((t) => <Fragment key={"n" + t.key}>{cell(r.nouv[t.key])}</Fragment>)}
                    {cell(r.totNouv)}{cell(r.anciens)}{cell(r.total)}
                  </tr>
                ))}
                <tr className="bg-muted/40 font-semibold text-destructive">
                  <td className="sticky left-0 z-10 border bg-muted/40 px-3 py-1.5 text-left">TOTAL {g.name}</td>
                  {cell(g.total.M)}{cell(g.total.F)}
                  {TRANCHES_CONS.map((t) => <Fragment key={t.key}>{cell(g.total.age[t.key])}</Fragment>)}
                  {TRANCHES_NOUV.map((t) => <Fragment key={"n" + t.key}>{cell(g.total.nouv[t.key])}</Fragment>)}
                  {cell(g.total.totNouv)}{cell(g.total.anciens)}{cell(g.total.total)}
                </tr>
              </Fragment>
            ))}
            {groupsData.length > 0 && (
              <tr className="bg-primary/10 font-semibold">
                <td className="sticky left-0 z-10 border bg-primary/10 px-3 py-2 text-left">TOTAL</td>
                {cell(totals.M)}{cell(totals.F)}
                {TRANCHES_CONS.map((t) => <Fragment key={t.key}>{cell(totals.age[t.key])}</Fragment>)}
                {TRANCHES_NOUV.map((t) => <Fragment key={"n" + t.key}>{cell(totals.nouv[t.key])}</Fragment>)}
                {cell(totals.totNouv)}{cell(totals.anciens)}{cell(totals.total)}
              </tr>
            )}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
