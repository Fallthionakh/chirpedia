import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, Fragment } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Download, FileSpreadsheet } from "lucide-react";
import { PatientsCellDialog, type CellPatient } from "@/components/PatientsCellDialog";
import {
  TRANCHES_CONS,
  TRANCHES_NOUV,
  EMPTY_TRANCHES,
  trancheAtDate,
  trancheNouvAtDate,
  downloadCSV,
  buildPathoGroupeIndex,
  resolvePathoGroupe,
  type TrancheCons,
  type TrancheNouv,
} from "@/lib/rapports";

export const Route = createFileRoute("/_authenticated/rapports/consultations")({
  component: RapportConsultations,
});

type Row = {
  diag: string;
  M: number;
  F: number;
  age: Record<TrancheCons, number>;
  nouv: Record<TrancheNouv, number>;
  totNouv: number;
  anciens: number;
  deces: number;
  total: number;
  patients: Record<string, CellPatient[]>;
};

type GroupData = { name: string; total: Row; children: Row[] };

function emptyRow(diag: string): Row {
  return {
    diag,
    M: 0, F: 0,
    age: { ...EMPTY_TRANCHES },
    nouv: { ...EMPTY_TRANCHES },
    totNouv: 0, anciens: 0, deces: 0, total: 0,
    patients: {},
  };
}

function firstOfMonth() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}
function today() {
  return new Date().toISOString().slice(0, 10);
}

async function fetchRapport(from: string, to: string): Promise<GroupData[]> {
  const [consRes, pathosRes, groupesRes] = await Promise.all([
    supabase
      .from("consultations")
      .select("date_consultation, diagnostic_principal, patient_id, statut, patients!inner(id, prenom, nom, numero_dossier, date_naissance, sexe, tranche_age)")
      .is("deleted_at", null)
      .gte("date_consultation", from)
      .lte("date_consultation", to)
      .order("date_consultation", { ascending: true }),
    supabase.from("pathologies").select("nom, groupe_id"),
    supabase.from("groupes_diagnostiques").select("id, nom"),
  ]);
  const idx = buildPathoGroupeIndex((pathosRes.data ?? []) as any[], (groupesRes.data ?? []) as any[]);
  const rows = (consRes.data ?? []) as any[];

  const patientIds = Array.from(new Set(rows.map((c) => c.patient_id)));
  const priorPatients = new Set<string>();
  if (patientIds.length > 0) {
    const { data: prior } = await supabase
      .from("consultations")
      .select("patient_id")
      .is("deleted_at", null)
      .in("patient_id", patientIds)
      .lt("date_consultation", from);
    for (const p of prior ?? []) priorPatients.add((p as any).patient_id);
  }

  const firstInPeriod = new Map<string, string>();
  for (const c of rows) {
    if (priorPatients.has(c.patient_id)) continue;
    if (!firstInPeriod.has(c.patient_id)) firstInPeriod.set(c.patient_id, c.date_consultation);
  }

  const groups = new Map<string, { total: Row; children: Map<string, Row> }>();
  const accum = (r: Row, c: any, isNew: boolean, cp: CellPatient | null) => {
    const push = (key: string) => { if (!cp) return; (r.patients[key] ||= []).push(cp); };
    const p = c.patients;
    const sx = p?.sexe;
    if (sx === "M" || sx === "masculin") { r.M++; push("M"); }
    else if (sx === "F" || sx === "feminin") { r.F++; push("F"); }
    const tr = trancheAtDate(p?.date_naissance, c.date_consultation, p?.tranche_age);
    r.age[tr]++; push(`age:${tr}`);
    if (isNew) {
      r.totNouv++; push("totNouv");
      const tn = trancheNouvAtDate(p?.date_naissance, c.date_consultation, p?.tranche_age);
      r.nouv[tn]++; push(`nouv:${tn}`);
    } else {
      r.anciens++; push("anciens");
    }
    if (c.statut === "arrive_decede") { r.deces++; push("deces"); }
    r.total++; push("total");
  };

  for (const c of rows) {
    const { patho, groupe } = resolvePathoGroupe(c.diagnostic_principal, idx);
    let g = groups.get(groupe);
    if (!g) { g = { total: emptyRow(groupe), children: new Map() }; groups.set(groupe, g); }
    let child = g.children.get(patho);
    if (!child) { child = emptyRow(patho); g.children.set(patho, child); }
    const p = c.patients;
    const cp: CellPatient | null = p ? { id: p.id, prenom: p.prenom, nom: p.nom, numero_dossier: p.numero_dossier, date: c.date_consultation } : null;
    const isNew = !priorPatients.has(c.patient_id) && firstInPeriod.get(c.patient_id) === c.date_consultation;
    accum(child, c, isNew, cp);
    accum(g.total, c, isNew, cp);
  }

  const arr: GroupData[] = Array.from(groups.entries()).map(([name, g]) => ({
    name,
    total: g.total,
    children: Array.from(g.children.values()).sort((a, b) => a.diag.localeCompare(b.diag)),
  }));
  arr.sort((a, b) => {
    if (a.name === "(sans groupe)") return 1;
    if (b.name === "(sans groupe)") return -1;
    return a.name.localeCompare(b.name);
  });
  return arr;
}

function RapportConsultations() {
  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(today());

  const { data: groupsData = [], isFetching: loading } = useQuery({
    queryKey: ["rapport-consultations", from, to],
    queryFn: () => fetchRapport(from, to),
    enabled: !!from && !!to,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });

  const totals = useMemo(() => {
    const t = emptyRow("TOTAL");
    for (const g of groupsData) {
      const r = g.total;
      t.M += r.M; t.F += r.F;
      TRANCHES_CONS.forEach((x) => (t.age[x.key] += r.age[x.key]));
      TRANCHES_NOUV.forEach((x) => (t.nouv[x.key] += r.nouv[x.key]));
      t.totNouv += r.totNouv; t.anciens += r.anciens; t.deces += r.deces; t.total += r.total;
      for (const [k, v] of Object.entries(r.patients)) (t.patients[k] ||= []).push(...v);
    }
    return t;
  }, [groupsData]);

  const [cell, setCell] = useState<{ title: string; patients: CellPatient[] } | null>(null);
  const openCell = (diag: string, key: string, list: CellPatient[] | undefined) => {
    if (!list || list.length === 0) return;
    setCell({ title: `${diag} — ${key}`, patients: list });
  };

  function exportCSV() {
    const header = [
      "Groupe / Affection",
      "Sexe M", "Sexe F",
      ...TRANCHES_CONS.map((t) => "Age " + t.label),
      ...TRANCHES_NOUV.map((t) => "Nouv " + t.label),
      "Total nouveaux", "Anciens malades", "Décès", "Total consultations",
    ];
    const body: (string | number)[][] = [];
    for (const g of groupsData) {
      body.push([
        `▸ ${g.name}`, g.total.M, g.total.F,
        ...TRANCHES_CONS.map((t) => g.total.age[t.key]),
        ...TRANCHES_NOUV.map((t) => g.total.nouv[t.key]),
        g.total.totNouv, g.total.anciens, g.total.deces, g.total.total,
      ]);
      for (const r of g.children) {
        body.push([
          `    ${r.diag}`, r.M, r.F,
          ...TRANCHES_CONS.map((t) => r.age[t.key]),
          ...TRANCHES_NOUV.map((t) => r.nouv[t.key]),
          r.totNouv, r.anciens, r.deces, r.total,
        ]);
      }
    }
    const tot = [
      totals.diag, totals.M, totals.F,
      ...TRANCHES_CONS.map((t) => totals.age[t.key]),
      ...TRANCHES_NOUV.map((t) => totals.nouv[t.key]),
      totals.totNouv, totals.anciens, totals.deces, totals.total,
    ];
    downloadCSV(`rapport-consultations_${from}_${to}.csv`, [header, ...body, tot]);
  }

  const colSpan = 3 + TRANCHES_CONS.length + TRANCHES_NOUV.length + 4;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Rapport des consultations</h1>
          <p className="text-sm text-muted-foreground">Répartition par groupe de pathologie puis par affection.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Label htmlFor="from" className="text-xs">Du</Label>
            <Input id="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9" />
          </div>
          <div>
            <Label htmlFor="to" className="text-xs">Au</Label>
            <Input id="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9" />
          </div>
          <Button variant="outline" size="sm" onClick={exportCSV}><Download className="mr-1 h-4 w-4" /> CSV</Button>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center gap-2 pb-3">
          <FileSpreadsheet className="h-4 w-4 text-primary" />
          <CardTitle className="text-base">Tableau récapitulatif</CardTitle>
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
                <th rowSpan={2} className="border px-2 py-1">Décès</th>
                <th rowSpan={2} className="border px-2 py-1">Csltations<br />Nouv+Anc</th>
              </tr>
              <tr className="bg-muted/40">
                <th className="border px-2 py-1">M</th>
                <th className="border px-2 py-1">F</th>
                {TRANCHES_CONS.map((t) => <th key={t.key} className="border px-2 py-1">{t.label}</th>)}
                {TRANCHES_NOUV.map((t) => <th key={t.key} className="border px-2 py-1">{t.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {loading && (<tr><td colSpan={colSpan} className="px-3 py-6 text-center text-muted-foreground">Chargement…</td></tr>)}
              {!loading && groupsData.length === 0 && (<tr><td colSpan={colSpan} className="px-3 py-6 text-center text-muted-foreground">Aucune consultation sur la période.</td></tr>)}
              {groupsData.map((g) => {
                const GCell = ({ k, val }: { k: string; val: number }) => (
                  <td className="border px-2 py-1 text-center">
                    {val ? (
                      <button type="button" className="w-full text-primary underline-offset-2 hover:underline" onClick={() => openCell(g.name, k, g.total.patients[k])}>{val}</button>
                    ) : ""}
                  </td>
                );
                return (
                  <Fragment key={g.name}>
                    <tr className="bg-primary/5">
                      <td className="sticky left-0 z-10 border bg-primary/5 px-3 py-1.5 text-left text-[13px] font-semibold uppercase tracking-wide text-primary">{g.name}</td>
                      <GCell k="M" val={g.total.M} />
                      <GCell k="F" val={g.total.F} />
                      {TRANCHES_CONS.map((t) => <GCell key={t.key} k={`age:${t.key}`} val={g.total.age[t.key]} />)}
                      {TRANCHES_NOUV.map((t) => <GCell key={t.key} k={`nouv:${t.key}`} val={g.total.nouv[t.key]} />)}
                      <GCell k="totNouv" val={g.total.totNouv} />
                      <GCell k="anciens" val={g.total.anciens} />
                      <GCell k="deces" val={g.total.deces} />
                      <GCell k="total" val={g.total.total} />
                    </tr>
                    {g.children.map((r) => {
                      const Cell = ({ k, val, className = "" }: { k: string; val: number; className?: string }) => (
                        <td className={`border px-2 py-1 text-center ${className}`}>
                          {val ? (
                            <button type="button" className="w-full text-primary underline-offset-2 hover:underline" onClick={() => openCell(r.diag, k, r.patients[k])}>{val}</button>
                          ) : ""}
                        </td>
                      );
                      return (
                        <tr key={g.name + "|" + r.diag} className="hover:bg-muted/30">
                          <td className="sticky left-0 z-10 border bg-card px-3 py-1.5 pl-8 text-left">{r.diag}</td>
                          <Cell k="M" val={r.M} />
                          <Cell k="F" val={r.F} />
                          {TRANCHES_CONS.map((t) => <Cell key={t.key} k={`age:${t.key}`} val={r.age[t.key]} />)}
                          {TRANCHES_NOUV.map((t) => <Cell key={t.key} k={`nouv:${t.key}`} val={r.nouv[t.key]} />)}
                          <Cell k="totNouv" val={r.totNouv} className="font-medium" />
                          <Cell k="anciens" val={r.anciens} />
                          <Cell k="deces" val={r.deces} />
                          <Cell k="total" val={r.total} className="font-semibold" />
                        </tr>
                      );
                    })}
                  </Fragment>
                );
              })}
              {groupsData.length > 0 && (
                <tr className="bg-primary/10 font-semibold">
                  <td className="sticky left-0 z-10 border bg-primary/10 px-3 py-2 text-left">TOTAL</td>
                  <td className="border px-2 py-1 text-center"><button type="button" className="w-full text-primary hover:underline" onClick={() => openCell("TOTAL", "M", totals.patients.M)}>{totals.M}</button></td>
                  <td className="border px-2 py-1 text-center"><button type="button" className="w-full text-primary hover:underline" onClick={() => openCell("TOTAL", "F", totals.patients.F)}>{totals.F}</button></td>
                  {TRANCHES_CONS.map((t) => <td key={t.key} className="border px-2 py-1 text-center"><button type="button" className="w-full text-primary hover:underline" onClick={() => openCell("TOTAL", t.label, totals.patients[`age:${t.key}`])}>{totals.age[t.key]}</button></td>)}
                  {TRANCHES_NOUV.map((t) => <td key={t.key} className="border px-2 py-1 text-center"><button type="button" className="w-full text-primary hover:underline" onClick={() => openCell("TOTAL", `Nouv ${t.label}`, totals.patients[`nouv:${t.key}`])}>{totals.nouv[t.key]}</button></td>)}
                  <td className="border px-2 py-1 text-center"><button type="button" className="w-full text-primary hover:underline" onClick={() => openCell("TOTAL", "Nouveaux", totals.patients.totNouv)}>{totals.totNouv}</button></td>
                  <td className="border px-2 py-1 text-center"><button type="button" className="w-full text-primary hover:underline" onClick={() => openCell("TOTAL", "Anciens", totals.patients.anciens)}>{totals.anciens}</button></td>
                  <td className="border px-2 py-1 text-center"><button type="button" className="w-full text-primary hover:underline" onClick={() => openCell("TOTAL", "Décès", totals.patients.deces)}>{totals.deces}</button></td>
                  <td className="border px-2 py-1 text-center"><button type="button" className="w-full text-primary hover:underline" onClick={() => openCell("TOTAL", "Consultations", totals.patients.total)}>{totals.total}</button></td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
      <PatientsCellDialog open={!!cell} onOpenChange={(v) => !v && setCell(null)} title={cell?.title ?? ""} patients={cell?.patients ?? []} />
    </div>
  );
}
