import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Download, FileSpreadsheet } from "lucide-react";
import { PatientsCellDialog, type CellPatient } from "@/components/PatientsCellDialog";
import {
  TRANCHES_CONS,
  EMPTY_TRANCHES,
  trancheAtDate,
  normalizeDiag,
  joursEntre,
  downloadCSV,
  buildPathoGroupeIndex,
  resolveGroupeName,
  type TrancheCons,
} from "@/lib/rapports";

type GroupBy = "pathologie" | "groupe";


export const Route = createFileRoute("/_authenticated/rapports/hospitalisations")({
  component: RapportHospi,
});

type Row = {
  diag: string;
  M: number;
  F: number;
  age: Record<TrancheCons, number>;
  mldes: number;
  journees: number;
  deces: Record<TrancheCons, number>;
  totDC: number;
  patients: Record<string, CellPatient[]>;
};

function firstOfMonth() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}
function today() {
  return new Date().toISOString().slice(0, 10);
}

function RapportHospi() {
  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(today());
  const [lits, setLits] = useState<number>(30);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [groupBy, setGroupBy] = useState<GroupBy>("pathologie");

  useEffect(() => { void load(); /* eslint-disable-next-line */ }, [from, to, groupBy]);

  async function load() {
    if (!from || !to) { setRows([]); return; }
    setLoading(true);
    try {
      const [hospiRes, pathosRes, groupesRes] = await Promise.all([
        supabase
          .from("hospitalisations")
          .select("id, date_entree, date_sortie, diagnostic_sortie, diagnostic_entree, discharge_reason, patient_id, patients(id, prenom, nom, numero_dossier, date_naissance, sexe, tranche_age)")
          .gte("date_entree", from)
          .lte("date_entree", to)
          .order("date_entree", { ascending: true }),
        groupBy === "groupe" ? supabase.from("pathologies").select("nom, groupe_id") : Promise.resolve({ data: [] as any[] }),
        groupBy === "groupe" ? supabase.from("groupes_diagnostiques").select("id, nom") : Promise.resolve({ data: [] as any[] }),
      ]);
      if (hospiRes.error) throw hospiRes.error;
      const idx = groupBy === "groupe" ? buildPathoGroupeIndex((pathosRes.data ?? []) as any[], (groupesRes.data ?? []) as any[]) : null;

      const map = new Map<string, Row>();
      for (const h of (hospiRes.data ?? []) as any[]) {
        const src = h.diagnostic_sortie || h.diagnostic_entree;
        const diag = idx ? resolveGroupeName(src, idx) : normalizeDiag(src);

        let existing = map.get(diag);
        if (!existing) {
          existing = {
            diag, M: 0, F: 0,
            age: { ...EMPTY_TRANCHES },
            mldes: 0, journees: 0,
            deces: { ...EMPTY_TRANCHES },
            totDC: 0,
            patients: {},
          };
          map.set(diag, existing);
        }
        const r: Row = existing;
        const p = h.patients;
        const cp: CellPatient | null = p ? { id: p.id, prenom: p.prenom, nom: p.nom, numero_dossier: p.numero_dossier, date: h.date_entree } : null;
        const push = (key: string) => { if (!cp) return; (r.patients[key] ||= []).push(cp); };
        const sx = p?.sexe;
        if (sx === "M" || sx === "masculin") { r.M++; push("M"); }
        else if (sx === "F" || sx === "feminin") { r.F++; push("F"); }
        const tr = trancheAtDate(p?.date_naissance, h.date_entree, p?.tranche_age);
        r.age[tr]++; push(`age:${tr}`);
        r.mldes++; push("mldes");
        r.journees += joursEntre(h.date_entree, h.date_sortie);
        if (h.discharge_reason === "Décès") {
          r.deces[tr]++; push(`deces:${tr}`);
          r.totDC++; push("totDC");
        }
      }
      setRows(Array.from(map.values()).sort((a, b) => a.diag.localeCompare(b.diag)));
    } catch (e) {
      console.error("Rapport hospitalisations — échec de chargement:", e);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }

  const totals = useMemo(() => {
    const t: Row = {
      diag: "TOTAL", M: 0, F: 0,
      age: { ...EMPTY_TRANCHES },
      mldes: 0, journees: 0,
      deces: { ...EMPTY_TRANCHES }, totDC: 0,
      patients: {},
    };
    for (const r of rows) {
      t.M += r.M; t.F += r.F; t.mldes += r.mldes; t.journees += r.journees; t.totDC += r.totDC;
      TRANCHES_CONS.forEach((x) => { t.age[x.key] += r.age[x.key]; t.deces[x.key] += r.deces[x.key]; });
      for (const [k, v] of Object.entries(r.patients)) (t.patients[k] ||= []).push(...v);
    }
    return t;
  }, [rows]);

  const [cell, setCell] = useState<{ title: string; patients: CellPatient[] } | null>(null);
  const openCell = (diag: string, key: string, list: CellPatient[] | undefined) => {
    if (!list || list.length === 0) return;
    setCell({ title: `${diag} — ${key}`, patients: list });
  };

  const indicateurs = useMemo(() => {
    const jours = Math.max(1, joursEntre(from, to) + 1);
    const capacite = lits * jours;
    const dms = totals.mldes > 0 ? totals.journees / totals.mldes : 0;
    const tom = capacite > 0 ? totals.journees / capacite : 0;
    const irl = lits > 0 && totals.mldes > 0 ? (capacite - totals.journees) / totals.mldes : 0;
    const pctDC = totals.mldes > 0 ? totals.totDC / totals.mldes : 0;
    return { dms, tom, irl, pctDC, jours };
  }, [totals, from, to, lits]);

  function exportCSV() {
    const header = [
      "Affection",
      "Sexe M", "Sexe F",
      ...TRANCHES_CONS.map((t) => "Age " + t.label),
      "Mldes hospi", "Journées hosp",
      ...TRANCHES_CONS.map((t) => "Décès " + t.label),
      "Total DC",
    ];
    const body = rows.map((r) => [
      r.diag, r.M, r.F,
      ...TRANCHES_CONS.map((t) => r.age[t.key]),
      r.mldes, r.journees,
      ...TRANCHES_CONS.map((t) => r.deces[t.key]),
      r.totDC,
    ]);
    const tot = [
      totals.diag, totals.M, totals.F,
      ...TRANCHES_CONS.map((t) => totals.age[t.key]),
      totals.mldes, totals.journees,
      ...TRANCHES_CONS.map((t) => totals.deces[t.key]),
      totals.totDC,
    ];
    const ind = [
      ["DMS", indicateurs.dms.toFixed(2)],
      ["IRL", indicateurs.irl.toFixed(2)],
      ["TOM", (indicateurs.tom * 100).toFixed(2) + " %"],
      ["% Décès", (indicateurs.pctDC * 100).toFixed(2) + " %"],
    ];
    const suffix = groupBy === "groupe" ? "par-groupe" : "par-pathologie";
    downloadCSV(`rapport-hospitalisations-${suffix}_${from}_${to}.csv`, [header, ...body, tot, [], ...ind]);

  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Rapport des hospitalisations</h1>
          <p className="text-sm text-muted-foreground">Affections, sexe, âge, journées d'hospitalisation et décès.</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Label className="text-xs">Regroupement</Label>
            <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)} className="h-9 rounded-md border bg-background px-2 text-sm">
              <option value="pathologie">Par pathologie</option>
              <option value="groupe">Par groupe de pathologie</option>
            </select>
          </div>
          <div><Label htmlFor="from" className="text-xs">Du</Label><Input id="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9" /></div>
          <div><Label htmlFor="to" className="text-xs">Au</Label><Input id="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9" /></div>
          <div><Label htmlFor="lits" className="text-xs">Lits</Label><Input id="lits" type="number" min={1} value={lits} onChange={(e) => setLits(Number(e.target.value) || 0)} className="h-9 w-20" /></div>
          <Button variant="outline" size="sm" onClick={exportCSV}><Download className="mr-1 h-4 w-4" /> CSV</Button>
        </div>

      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "DMS (jours)", value: indicateurs.dms.toFixed(2), hint: "Durée moyenne de séjour" },
          { label: "IRL (jours)", value: indicateurs.irl.toFixed(2), hint: "Intervalle de rotation des lits" },
          { label: "TOM", value: (indicateurs.tom * 100).toFixed(1) + " %", hint: "Taux d'occupation moyen" },
          { label: "% Décès", value: (indicateurs.pctDC * 100).toFixed(1) + " %", hint: `${totals.totDC} / ${totals.mldes} hospi.` },
        ].map((k) => (
          <Card key={k.label}><CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{k.label}</div>
            <div className="mt-1 text-2xl font-semibold tracking-tight">{k.value}</div>
            <div className="text-[11px] text-muted-foreground">{k.hint}</div>
          </CardContent></Card>
        ))}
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
                <th rowSpan={2} className="sticky left-0 z-10 border bg-muted/60 px-3 py-2 text-left">{groupBy === "groupe" ? "Groupe de pathologie" : "Affection"}</th>
                <th colSpan={2} className="border px-2 py-1">Sexe</th>
                <th colSpan={TRANCHES_CONS.length} className="border px-2 py-1">Âge</th>
                <th rowSpan={2} className="border px-2 py-1">Mldes hospi</th>
                <th rowSpan={2} className="border px-2 py-1">Journées hosp</th>
                <th colSpan={TRANCHES_CONS.length} className="border px-2 py-1">Nbre décès</th>
                <th rowSpan={2} className="border px-2 py-1">Total DC</th>
              </tr>
              <tr className="bg-muted/40">
                <th className="border px-2 py-1">M</th>
                <th className="border px-2 py-1">F</th>
                {TRANCHES_CONS.map((t) => <th key={"a"+t.key} className="border px-2 py-1">{t.label}</th>)}
                {TRANCHES_CONS.map((t) => <th key={"d"+t.key} className="border px-2 py-1">{t.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {loading && (<tr><td colSpan={20} className="px-3 py-6 text-center text-muted-foreground">Chargement…</td></tr>)}
              {!loading && rows.length === 0 && (<tr><td colSpan={20} className="px-3 py-6 text-center text-muted-foreground">Aucune hospitalisation sur la période.</td></tr>)}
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
                    {TRANCHES_CONS.map((t) => <Cell key={"a"+t.key} k={`age:${t.key}`} val={r.age[t.key]} />)}
                    <Cell k="mldes" val={r.mldes} className="font-medium" />
                    <td className="border px-2 py-1 text-center">{r.journees || ""}</td>
                    {TRANCHES_CONS.map((t) => <Cell key={"d"+t.key} k={`deces:${t.key}`} val={r.deces[t.key]} />)}
                    <Cell k="totDC" val={r.totDC} className="font-semibold" />
                  </tr>
                );
              })}
              {rows.length > 0 && (
                <tr className="bg-primary/10 font-semibold">
                  <td className="sticky left-0 z-10 border bg-primary/10 px-3 py-2 text-left">TOTAL</td>
                  <td className="border px-2 py-1 text-center"><button type="button" className="w-full text-primary hover:underline" onClick={() => openCell("TOTAL", "M", totals.patients.M)}>{totals.M}</button></td>
                  <td className="border px-2 py-1 text-center"><button type="button" className="w-full text-primary hover:underline" onClick={() => openCell("TOTAL", "F", totals.patients.F)}>{totals.F}</button></td>
                  {TRANCHES_CONS.map((t) => <td key={"a"+t.key} className="border px-2 py-1 text-center"><button type="button" className="w-full text-primary hover:underline" onClick={() => openCell("TOTAL", t.label, totals.patients[`age:${t.key}`])}>{totals.age[t.key]}</button></td>)}
                  <td className="border px-2 py-1 text-center"><button type="button" className="w-full text-primary hover:underline" onClick={() => openCell("TOTAL", "Hospitalisés", totals.patients.mldes)}>{totals.mldes}</button></td>
                  <td className="border px-2 py-1 text-center">{totals.journees}</td>
                  {TRANCHES_CONS.map((t) => <td key={"d"+t.key} className="border px-2 py-1 text-center"><button type="button" className="w-full text-primary hover:underline" onClick={() => openCell("TOTAL", `Décès ${t.label}`, totals.patients[`deces:${t.key}`])}>{totals.deces[t.key]}</button></td>)}
                  <td className="border px-2 py-1 text-center"><button type="button" className="w-full text-primary hover:underline" onClick={() => openCell("TOTAL", "Décès", totals.patients.totDC)}>{totals.totDC}</button></td>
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
