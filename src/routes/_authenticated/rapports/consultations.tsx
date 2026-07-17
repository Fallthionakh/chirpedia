import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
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
  normalizeDiag,
  downloadCSV,
  buildPathoGroupeIndex,
  resolveGroupeName,
  type TrancheCons,
  type TrancheNouv,
} from "@/lib/rapports";

export const Route = createFileRoute("/_authenticated/rapports/consultations")({
  component: RapportConsultations,
});

type GroupBy = "pathologie" | "groupe";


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

function firstOfMonth() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}
function today() {
  return new Date().toISOString().slice(0, 10);
}

async function fetchRapport(from: string, to: string, groupBy: GroupBy): Promise<Row[]> {
  const [consRes, pathosRes, groupesRes] = await Promise.all([
    supabase
      .from("consultations")
      .select("date_consultation, diagnostic_principal, patient_id, statut, patients!inner(id, prenom, nom, numero_dossier, date_naissance, sexe, tranche_age)")
      .gte("date_consultation", from)
      .lte("date_consultation", to)
      .order("date_consultation", { ascending: true }),
    groupBy === "groupe" ? supabase.from("pathologies").select("nom, groupe_id") : Promise.resolve({ data: [] as any[] }),
    groupBy === "groupe" ? supabase.from("groupes_diagnostiques").select("id, nom") : Promise.resolve({ data: [] as any[] }),
  ]);
  const idx = groupBy === "groupe" ? buildPathoGroupeIndex((pathosRes.data ?? []) as any[], (groupesRes.data ?? []) as any[]) : null;

  const rows = (consRes.data ?? []) as any[];

  const patientIds = Array.from(new Set(rows.map((c) => c.patient_id)));
  const priorPatients = new Set<string>();
  if (patientIds.length > 0) {
    const { data: prior } = await supabase
      .from("consultations")
      .select("patient_id")
      .in("patient_id", patientIds)
      .lt("date_consultation", from);
    for (const p of prior ?? []) priorPatients.add((p as any).patient_id);
  }

  const firstInPeriod = new Map<string, string>();
  for (const c of rows) {
    if (priorPatients.has(c.patient_id)) continue;
    if (!firstInPeriod.has(c.patient_id)) firstInPeriod.set(c.patient_id, c.date_consultation);
  }

  const map = new Map<string, Row>();
  for (const c of rows) {
    const diag = idx ? resolveGroupeName(c.diagnostic_principal, idx) : normalizeDiag(c.diagnostic_principal);
    let r = map.get(diag);
    if (!r) {
      r = { diag, M: 0, F: 0, age: { ...EMPTY_TRANCHES }, nouv: { ...EMPTY_TRANCHES }, totNouv: 0, anciens: 0, deces: 0, total: 0, patients: {} };
      map.set(diag, r);
    }
    const row: Row = r;
    const p = c.patients;
    const cp: CellPatient | null = p ? { id: p.id, prenom: p.prenom, nom: p.nom, numero_dossier: p.numero_dossier, date: c.date_consultation } : null;
    const push = (key: string) => { if (!cp) return; (row.patients[key] ||= []).push(cp); };
    const sx = p?.sexe;
    if (sx === "M" || sx === "masculin") { row.M++; push("M"); }
    else if (sx === "F" || sx === "feminin") { row.F++; push("F"); }
    const tr = trancheAtDate(p?.date_naissance, c.date_consultation, p?.tranche_age);
    row.age[tr]++; push(`age:${tr}`);
    const isNew = !priorPatients.has(c.patient_id) && firstInPeriod.get(c.patient_id) === c.date_consultation;
    if (isNew) {
      row.totNouv++; push("totNouv");
      const tn = trancheNouvAtDate(p?.date_naissance, c.date_consultation, p?.tranche_age);
      row.nouv[tn]++; push(`nouv:${tn}`);
    } else {
      row.anciens++; push("anciens");
    }
    if (c.statut === "arrive_decede") { row.deces++; push("deces"); }
    row.total++; push("total");
  }
  return Array.from(map.values()).sort((a, b) => a.diag.localeCompare(b.diag));
}

function RapportConsultations() {
  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(today());
  const [groupBy, setGroupBy] = useState<GroupBy>("pathologie");

  const { data: rows = [], isFetching: loading } = useQuery({
    queryKey: ["rapport-consultations", from, to, groupBy],
    queryFn: () => fetchRapport(from, to, groupBy),
    enabled: !!from && !!to,
    staleTime: 60_000,
    placeholderData: (prev) => prev,
  });



  const totals = useMemo(() => {
    const t: Row = {
      diag: "TOTAL",
      M: 0,
      F: 0,
      age: { ...EMPTY_TRANCHES },
      nouv: { ...EMPTY_TRANCHES },
      totNouv: 0,
      anciens: 0,
      deces: 0,
      total: 0,
      patients: {},
    };
    for (const r of rows) {
      t.M += r.M; t.F += r.F;
      TRANCHES_CONS.forEach((x) => (t.age[x.key] += r.age[x.key]));
      TRANCHES_NOUV.forEach((x) => (t.nouv[x.key] += r.nouv[x.key]));
      t.totNouv += r.totNouv; t.anciens += r.anciens; t.deces += r.deces; t.total += r.total;
      for (const [k, v] of Object.entries(r.patients)) (t.patients[k] ||= []).push(...v);
    }
    return t;
  }, [rows]);

  const [cell, setCell] = useState<{ title: string; patients: CellPatient[] } | null>(null);
  const openCell = (diag: string, key: string, list: CellPatient[] | undefined) => {
    if (!list || list.length === 0) return;
    setCell({ title: `${diag} — ${key}`, patients: list });
  };

  function exportCSV() {
    const header = [
      "Affection / Consultation",
      "Sexe M", "Sexe F",
      ...TRANCHES_CONS.map((t) => "Age " + t.label),
      ...TRANCHES_NOUV.map((t) => "Nouv " + t.label),
      "Total nouveaux", "Anciens malades", "Décès", "Total consultations",
    ];
    const body = rows.map((r) => [
      r.diag, r.M, r.F,
      ...TRANCHES_CONS.map((t) => r.age[t.key]),
      ...TRANCHES_NOUV.map((t) => r.nouv[t.key]),
      r.totNouv, r.anciens, r.deces, r.total,
    ]);
    const tot = [
      totals.diag, totals.M, totals.F,
      ...TRANCHES_CONS.map((t) => totals.age[t.key]),
      ...TRANCHES_NOUV.map((t) => totals.nouv[t.key]),
      totals.totNouv, totals.anciens, totals.deces, totals.total,
    ];
    const suffix = groupBy === "groupe" ? "par-groupe" : "par-pathologie";
    downloadCSV(`rapport-consultations-${suffix}_${from}_${to}.csv`, [header, ...body, tot]);

  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Rapport des consultations</h1>
          <p className="text-sm text-muted-foreground">Répartition par affection, sexe, âge et statut (nouveau / ancien).</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Label className="text-xs">Regroupement</Label>
            <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)} className="h-9 rounded-md border bg-background px-2 text-sm">
              <option value="pathologie">Par pathologie</option>
              <option value="groupe">Par groupe de pathologie</option>
            </select>
          </div>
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
                <th rowSpan={2} className="sticky left-0 z-10 border bg-muted/60 px-3 py-2 text-left">{groupBy === "groupe" ? "Groupe de pathologie" : "Affection / Consultation"}</th>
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
              {loading && (<tr><td colSpan={20} className="px-3 py-6 text-center text-muted-foreground">Chargement…</td></tr>)}
              {!loading && rows.length === 0 && (<tr><td colSpan={20} className="px-3 py-6 text-center text-muted-foreground">Aucune consultation sur la période.</td></tr>)}
              {rows.map((r) => {
                const Cell = ({ k, val, className = "" }: { k: string; val: number; className?: string }) => (
                  <td className={`border px-2 py-1 text-center ${className}`}>
                    {val ? (
                      <button type="button" className="w-full text-primary underline-offset-2 hover:underline" onClick={() => openCell(r.diag, k, r.patients[k])}>{val}</button>
                    ) : ""}
                  </td>
                );
                return (
                  <tr key={r.diag} className="hover:bg-muted/30">
                    <td className="sticky left-0 z-10 border bg-card px-3 py-1.5 text-left font-medium">{r.diag}</td>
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
              {rows.length > 0 && (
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
