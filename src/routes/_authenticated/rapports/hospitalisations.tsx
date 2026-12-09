import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, Fragment } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Download, FileSpreadsheet, FileText, BedDouble, CalendarDays, HeartCrack, Users, Baby } from "lucide-react";
import { exportRapportCsv, exportRapportPdf, exportRapportXlsx } from "@/lib/rapports-export";
import { PatientsCellDialog, type CellPatient } from "@/components/PatientsCellDialog";
import { RapportPastilles, type Pastille } from "@/components/RapportPastilles";
import { RapportFiltres, filterGroups } from "@/components/RapportFiltres";
import { fetchDiagnosticIndex } from "@/lib/diagnostic-reference";
import { isDecesHospitalisation } from "@/lib/deces";
import {
  TRANCHES_CONS,
  EMPTY_TRANCHES,
  trancheAtDate,
  joursEntre,
  
  resolveAllPathoGroupes,
  type TrancheCons,
} from "@/lib/rapports";

export const Route = createFileRoute("/_authenticated/rapports/hospitalisations")({
  head: () => ({ meta: [
    { title: "Rapport des hospitalisations — CHIRPEDIA" },
    { name: "description", content: "Rapport des séjours par pathologie et groupe diagnostique." },
    { property: "og:title", content: "Rapport des hospitalisations — CHIRPEDIA" },
    { property: "og:description", content: "Indicateurs des séjours hospitaliers par groupe diagnostique." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: () => <RapportSejour lockedType={null} />,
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

type GroupData = { name: string; total: Row; children: Row[] };

function emptyRow(diag: string): Row {
  return {
    diag, M: 0, F: 0,
    age: { ...EMPTY_TRANCHES },
    mldes: 0, journees: 0,
    deces: { ...EMPTY_TRANCHES }, totDC: 0,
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

export function RapportSejour({ lockedType }: { lockedType: "hospitalisation" | "observation" | null }) {
  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(today());
  const [lits, setLits] = useState<number>(30);
  const [typeSejour, setTypeSejour] = useState<"hospitalisation" | "observation">(lockedType ?? "hospitalisation");
  const [loading, setLoading] = useState(false);
  const [allGroups, setGroupsData] = useState<GroupData[]>([]);
  const [q, setQ] = useState("");
  const groupsData = useMemo(() => filterGroups(allGroups, q), [allGroups, q]);

  useEffect(() => { void load(); /* eslint-disable-next-line */ }, [from, to, typeSejour]);

  useEffect(() => {
    const refresh = () => { if (document.visibilityState === "visible") void load(); };
    window.addEventListener("focus", refresh);
    window.addEventListener("diagnostic-reference-changed", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("diagnostic-reference-changed", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
    // eslint-disable-next-line
  }, [from, to, typeSejour]);

  async function load() {
    if (!from || !to) { setGroupsData([]); return; }
    setLoading(true);
    try {
      const [hospiRes, idx] = await Promise.all([
        supabase
          .from("hospitalisations")
          .select("id, date_entree, date_sortie, diagnostic_sortie, diagnostic_entree, discharge_reason, patient_id, type_sejour, patients!inner(id, prenom, nom, numero_dossier, date_naissance, sexe, tranche_age, deleted_at)")
          .is("deleted_at", null)
          .is("patients.deleted_at", null)
          .in("type_sejour", typeSejour === "observation" ? ["observation"] : ["hospitalisation", "express"])
          .eq("pending_admission", false)
          .gte("date_entree", from)
          .lte("date_entree", to)
          .order("date_entree", { ascending: true }),
        fetchDiagnosticIndex(),
      ]);

      if (hospiRes.error) throw hospiRes.error;

      const groups = new Map<string, { total: Row; children: Map<string, Row> }>();

      const accum = (r: Row, h: any, cp: CellPatient | null) => {
        const push = (key: string) => { if (!cp) return; (r.patients[key] ||= []).push(cp); };
        const p = h.patients;
        const sx = p?.sexe;
        if (sx === "M" || sx === "masculin") { r.M++; push("M"); }
        else if (sx === "F" || sx === "feminin") { r.F++; push("F"); }
        const tr = trancheAtDate(p?.date_naissance, h.date_entree, p?.tranche_age);
        r.age[tr]++; push(`age:${tr}`);
        r.mldes++; push("mldes");
        r.journees += joursEntre(h.date_entree, h.date_sortie);
        if (isDecesHospitalisation(h.discharge_reason)) {
          r.deces[tr]++; push(`deces:${tr}`);
          r.totDC++; push("totDC");
        }
      };

      for (const h of (hospiRes.data ?? []) as any[]) {
        const src = h.diagnostic_sortie || h.diagnostic_entree;
        const p = h.patients;
        const cp: CellPatient | null = p ? { id: p.id, prenom: p.prenom, nom: p.nom, numero_dossier: p.numero_dossier, date: h.date_entree } : null;
        const doneGroups = new Set<string>();
        for (const { patho, groupe } of resolveAllPathoGroupes(src, idx)) {
          let g = groups.get(groupe);
          if (!g) { g = { total: emptyRow(groupe), children: new Map() }; groups.set(groupe, g); }
          let child = g.children.get(patho);
          if (!child) { child = emptyRow(patho); g.children.set(patho, child); }
          accum(child, h, cp);
          if (!doneGroups.has(groupe)) { doneGroups.add(groupe); accum(g.total, h, cp); }
        }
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
      setGroupsData(arr);
    } catch (e) {
      console.error("Rapport hospitalisations — échec de chargement:", e);
      setGroupsData([]);
    } finally {
      setLoading(false);
    }
  }

  const totals = useMemo(() => {
    const t = emptyRow("TOTAL");
    for (const g of groupsData) {
      for (const r of g.children) {
        t.M += r.M; t.F += r.F; t.mldes += r.mldes; t.journees += r.journees; t.totDC += r.totDC;
        TRANCHES_CONS.forEach((x) => { t.age[x.key] += r.age[x.key]; t.deces[x.key] += r.deces[x.key]; });
        for (const [k, v] of Object.entries(r.patients)) (t.patients[k] ||= []).push(...v);
      }
    }
    return t;
  }, [groupsData]);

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

  const pctT = (v: number) => (totals.mldes ? (v / totals.mldes) * 100 : 0);
  const libelleSejour = typeSejour === "observation" ? "Mises en observation" : "Hospitalisations";
  const pastillesCles: Pastille[] = [
    { label: libelleSejour, valeur: totals.mldes, hint: "Total période", icon: BedDouble, tone: 1, patients: totals.patients.mldes },
    { label: "Journées d'hospitalisation", valeur: totals.journees, hint: `${indicateurs.jours} jour(s)`, icon: CalendarDays, tone: 2 },
    { label: "Décès", valeur: totals.totDC, pct: pctT(totals.totDC), icon: HeartCrack, tone: 5, patients: totals.patients.totDC },
    { label: "Garçons / Filles", valeur: totals.M, hint: `${totals.M} M · ${totals.F} F`, icon: Users, tone: 4, patients: totals.patients.M },
    { label: "DMS (jours)", valeur: Number(indicateurs.dms.toFixed(2)), hint: "Durée moyenne de séjour", icon: CalendarDays, tone: 3 },
  ];
  const pastillesAge: Pastille[] = TRANCHES_CONS.map((t, i) => ({
    label: t.label,
    valeur: totals.age[t.key],
    pct: pctT(totals.age[t.key]),
    icon: Baby,
    tone: ((i % 5) + 1) as 1 | 2 | 3 | 4 | 5,
    patients: totals.patients[`age:${t.key}`],
  }));

  function buildExport() {

    const libelle = typeSejour === "observation" ? "mises en observation" : "hospitalisations";
    const header = [
      "Groupe / Affection",
      "Sexe M", "Sexe F",
      ...TRANCHES_CONS.map((t) => "Age " + t.label),
      "Mldes hospi", "Journées hosp",
      ...TRANCHES_CONS.map((t) => "Décès " + t.label),
      "Total DC",
    ];
    const sections = groupsData.map((g) => ({
      nom: g.name,
      lignes: g.children.map((r) => [
        r.diag, r.M, r.F,
        ...TRANCHES_CONS.map((t) => r.age[t.key]),
        r.mldes, r.journees,
        ...TRANCHES_CONS.map((t) => r.deces[t.key]),
        r.totDC,
      ] as (string | number)[]),
    }));
    const total = [
      totals.diag, totals.M, totals.F,
      ...TRANCHES_CONS.map((t) => totals.age[t.key]),
      totals.mldes, totals.journees,
      ...TRANCHES_CONS.map((t) => totals.deces[t.key]),
      totals.totDC,
    ];
    const lignesInd: (string | number)[][] = [
      ["DMS (jours)", indicateurs.dms.toFixed(2)],
      ["IRL (jours)", indicateurs.irl.toFixed(2)],
      ["TOM", (indicateurs.tom * 100).toFixed(2) + " %"],
      ["% Décès", (indicateurs.pctDC * 100).toFixed(2) + " %"],
      ["Lits", lits],
    ];
    return {
      fichier: `rapport-${typeSejour === "observation" ? "observations" : "hospitalisations"}_${from}_${to}`,
      titre: `Rapport des ${libelle}`,
      sousTitre: `Période du ${from} au ${to}`,
      header,
      body: [],
      sections,
      total,
      indicateurs: lignesInd,
    };
  }


  const colSpan = 3 + TRANCHES_CONS.length + 2 + TRANCHES_CONS.length + 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Rapport des {typeSejour === "observation" ? "mises en observation" : "hospitalisations"}</h1>
          <p className="text-sm text-muted-foreground">Répartition par groupe de pathologie puis par affection.</p>
          {lockedType === null && (
            <div className="mt-2 inline-flex overflow-hidden rounded-md border bg-card text-xs">
              <button type="button" onClick={() => setTypeSejour("hospitalisation")} className={`px-3 py-1.5 font-medium ${typeSejour === "hospitalisation" ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`}>Hospitalisations</button>
              <button type="button" onClick={() => setTypeSejour("observation")} className={`px-3 py-1.5 font-medium ${typeSejour === "observation" ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`}>Mises en observation</button>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div><Label htmlFor="from" className="text-xs">Du</Label><Input id="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9" /></div>
          <div><Label htmlFor="to" className="text-xs">Au</Label><Input id="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9" /></div>
          <div><Label htmlFor="lits" className="text-xs">Lits</Label><Input id="lits" type="number" min={1} value={lits} onChange={(e) => setLits(Number(e.target.value) || 0)} className="h-9 w-20" /></div>
          <Button variant="outline" size="sm" onClick={() => exportRapportXlsx(buildExport())}><FileSpreadsheet className="mr-1 h-4 w-4" /> Excel</Button>
          <Button variant="outline" size="sm" onClick={() => exportRapportCsv(buildExport())}><Download className="mr-1 h-4 w-4" /> CSV</Button>
          <Button variant="outline" size="sm" onClick={() => exportRapportPdf(buildExport())}><FileText className="mr-1 h-4 w-4" /> PDF</Button>
        </div>
      </div>

      <div className="space-y-3">
        <RapportPastilles
          items={pastillesCles}
          loading={loading}
          onSelect={(p) => setCell({ title: `TOTAL — ${p.label}`, patients: p.patients ?? [] })}
        />
        <RapportPastilles
          items={pastillesAge}
          loading={loading}
          onSelect={(p) => setCell({ title: `TOTAL — ${p.label}`, patients: p.patients ?? [] })}
        />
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

      <RapportFiltres value={q} onChange={setQ} resultats={groupsData.reduce((s, g) => s + g.children.length, 0)} />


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
              {loading && (<tr><td colSpan={colSpan} className="px-3 py-6 text-center text-muted-foreground">Chargement…</td></tr>)}
              {!loading && groupsData.length === 0 && (<tr><td colSpan={colSpan} className="px-3 py-6 text-center text-muted-foreground">Aucune hospitalisation sur la période.</td></tr>)}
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
                      <td colSpan={colSpan} className="border px-3 py-1.5 text-left text-[13px] font-semibold uppercase tracking-wide text-primary">{g.name}</td>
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
                          {TRANCHES_CONS.map((t) => <Cell key={"a"+t.key} k={`age:${t.key}`} val={r.age[t.key]} />)}
                          <Cell k="mldes" val={r.mldes} className="font-medium" />
                          <td className="border px-2 py-1 text-center">{r.journees || ""}</td>
                          {TRANCHES_CONS.map((t) => <Cell key={"d"+t.key} k={`deces:${t.key}`} val={r.deces[t.key]} />)}
                          <Cell k="totDC" val={r.totDC} className="font-semibold" />
                        </tr>
                      );
                    })}
                    <tr className="bg-muted/40 font-semibold text-destructive">
                      <td className="sticky left-0 z-10 border bg-muted/40 px-3 py-1.5 text-left">TOTAL {g.name}</td>
                      <GCell k="M" val={g.total.M} />
                      <GCell k="F" val={g.total.F} />
                      {TRANCHES_CONS.map((t) => <GCell key={"a"+t.key} k={`age:${t.key}`} val={g.total.age[t.key]} />)}
                      <GCell k="mldes" val={g.total.mldes} />
                      <td className="border px-2 py-1 text-center">{g.total.journees || ""}</td>
                      {TRANCHES_CONS.map((t) => <GCell key={"d"+t.key} k={`deces:${t.key}`} val={g.total.deces[t.key]} />)}
                      <GCell k="totDC" val={g.total.totDC} />
                    </tr>
                  </Fragment>
                );
              })}
              {groupsData.length > 0 && (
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
