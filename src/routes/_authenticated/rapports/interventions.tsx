import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Download, FileSpreadsheet, FileText, Scissors, Users, ListChecks, Activity } from "lucide-react";
import { exportRapportCsv, exportRapportPdf, exportRapportXlsx } from "@/lib/rapports-export";
import { PatientsCellDialog, type CellPatient } from "@/components/PatientsCellDialog";
import { RapportPastilles, type Pastille } from "@/components/RapportPastilles";
import { normalizeDiag } from "@/lib/rapports";
import { RapportFiltres, matchRapport } from "@/components/RapportFiltres";

export const Route = createFileRoute("/_authenticated/rapports/interventions")({
  head: () => ({
    meta: [
      { title: "Rapport des interventions chirurgicales — CHIRPED" },
      { name: "description", content: "Répartition des interventions chirurgicales par pathologie opérée sur une période, avec export Excel, CSV et PDF." },
      { property: "og:title", content: "Rapport des interventions chirurgicales — CHIRPED" },
      { property: "og:description", content: "Totaux par pathologie chirurgicale et exports pour la période sélectionnée." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RapportInterventions,
});

type Ligne = { label: string; total: number; M: number; F: number; patients: CellPatient[] };

function firstOfMonth() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}
const today = () => new Date().toISOString().slice(0, 10);

const MARQUEURS = new Set(["express", "a definir", "à définir", "a définir", "à definir", "non precise", "non précisé"]);

function libelleActe(type: string | null, indication: string | null, diagnostic: string | null): string {
  const t = (type ?? "").trim();
  if (t && !MARQUEURS.has(t.toLowerCase())) return t;
  const i = (indication ?? "").trim();
  if (i) return i;
  const d = (diagnostic ?? "").trim();
  if (d) return d;
  return "(non précisé)";
}

async function fetchInterventions(from: string, to: string): Promise<Ligne[]> {
  const [interRes, progRes] = await Promise.all([
    supabase
      .from("interventions")
      .select("id, type_intervention, diagnostic_postop, diagnostic_preop, date_operatoire, patient_id, patients(prenom, nom, numero_dossier, sexe)")
      .is("deleted_at", null)
      .gte("date_operatoire", from)
      .lte("date_operatoire", to),
    supabase
      .from("programmation_interventions")
      .select("id, type_intervention, indication, diagnostic, date_prevue, intervention_id, patient_id, patients(prenom, nom, numero_dossier, sexe)")
      .is("deleted_at", null)
      .eq("statut", "realise")
      .is("intervention_id", null)
      .gte("date_prevue", from)
      .lte("date_prevue", to),
  ]);

  type Src = { type: string | null; date: string; patient_id: string; p: any };
  const src: Src[] = [
    ...((interRes.data ?? []) as any[]).map((r) => ({
      type: libelleActe(r.type_intervention, null, r.diagnostic_postop ?? r.diagnostic_preop),
      date: r.date_operatoire,
      patient_id: r.patient_id,
      p: r.patients,
    })),
    ...((progRes.data ?? []) as any[]).map((r) => ({
      type: libelleActe(r.type_intervention, r.indication, r.diagnostic),
      date: r.date_prevue,
      patient_id: r.patient_id,
      p: r.patients,
    })),
  ];


  const map = new Map<string, Ligne>();
  for (const s of src) {
    // Une intervention peut lister plusieurs types séparés par « , » ou « / »
    const types = String(s.type ?? "")
      .split(/[,;/]|(?:\s+\+\s+)/)
      .map((t) => t.trim())
      .filter(Boolean);
    const labels = types.length ? types : ["(non précisé)"];
    for (const raw of labels) {
      const label = normalizeDiag(raw) || raw.toUpperCase();
      let l = map.get(label);
      if (!l) { l = { label, total: 0, M: 0, F: 0, patients: [] }; map.set(label, l); }
      l.total++;
      if (s.p?.sexe === "M") l.M++;
      else if (s.p?.sexe === "F") l.F++;
      if (s.p) l.patients.push({ id: s.patient_id, prenom: s.p.prenom, nom: s.p.nom, numero_dossier: s.p.numero_dossier, date: s.date });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
}

function RapportInterventions() {
  const [from, setFrom] = useState(firstOfMonth());
  const [to, setTo] = useState(today());
  const [q, setQ] = useState("");
  const [cell, setCell] = useState<{ title: string; patients: CellPatient[] } | null>(null);

  const { data: toutes = [], isFetching: loading } = useQuery({
    queryKey: ["rapport-interventions", from, to],
    queryFn: () => fetchInterventions(from, to),
    enabled: !!from && !!to,
    staleTime: 0,
    refetchOnMount: "always",
    placeholderData: (prev) => prev,
  });

  const lignes = useMemo(() => toutes.filter((l) => matchRapport(l.label, q)), [toutes, q]);

  const totals = useMemo(() => {
    const t = { total: 0, M: 0, F: 0, patients: [] as CellPatient[] };
    for (const l of lignes) { t.total += l.total; t.M += l.M; t.F += l.F; t.patients.push(...l.patients); }
    return t;
  }, [lignes]);

  const pct = (v: number) => (totals.total ? (v / totals.total) * 100 : 0);
  const pastilles: Pastille[] = [
    { label: "Interventions", valeur: totals.total, hint: "Total période", icon: Scissors, tone: 1, patients: totals.patients },
    { label: "Pathologies opérées", valeur: lignes.length, hint: "Types distincts", icon: ListChecks, tone: 2 },
    { label: "Garçons", valeur: totals.M, pct: pct(totals.M), icon: Users, tone: 3 },
    { label: "Filles", valeur: totals.F, pct: pct(totals.F), icon: Users, tone: 4 },
    {
      label: "Moyenne / jour",
      valeur: Number(
        (totals.total / Math.max(1, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000) + 1)).toFixed(1),
      ),
      icon: Activity,
      tone: 5,
    },
  ];

  function buildExport() {
    return {
      fichier: `rapport-interventions_${from}_${to}`,
      titre: "Rapport des interventions chirurgicales",
      sousTitre: `Période du ${from} au ${to}`,
      header: ["PATHOLOGIES CHIRURGICALES", "TOTAL"],
      body: lignes.map((l) => [l.label, l.total] as (string | number)[]),
      total: ["TOTAL", totals.total] as (string | number)[],
      indicateurs: [
        ["Garçons", totals.M],
        ["Filles", totals.F],
        ["Pathologies opérées", lignes.length],
      ] as (string | number)[][],
    };
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Rapport des interventions chirurgicales</h1>
          <p className="text-sm text-muted-foreground">Totaux par pathologie chirurgicale opérée sur la période.</p>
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
          <Button variant="outline" size="sm" onClick={() => exportRapportXlsx(buildExport())} disabled={!lignes.length}>
            <FileSpreadsheet className="mr-1 h-4 w-4" /> Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportRapportCsv(buildExport())} disabled={!lignes.length}>
            <Download className="mr-1 h-4 w-4" /> CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportRapportPdf(buildExport())} disabled={!lignes.length}>
            <FileText className="mr-1 h-4 w-4" /> PDF
          </Button>
        </div>
      </div>

      <RapportPastilles
        items={pastilles}
        loading={loading}
        onSelect={(p) => p.patients?.length && setCell({ title: `TOTAL — ${p.label}`, patients: p.patients })}
      />

      <RapportFiltres value={q} onChange={setQ} placeholder="Rechercher un acte ou une pathologie opérée…" resultats={lignes.length} />


      <Card>
        <CardHeader className="flex flex-row items-center gap-2 pb-3">
          <FileSpreadsheet className="h-4 w-4 text-primary" />
          <CardTitle className="text-base">Tableau récapitulatif</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-muted/60 text-muted-foreground">
                <th className="border px-3 py-2 text-left font-bold uppercase">Pathologies chirurgicales</th>
                <th className="w-32 border px-3 py-2 text-center font-bold uppercase">Total</th>
              </tr>
            </thead>
            <tbody>
              {lignes.length === 0 && (
                <tr><td colSpan={2} className="px-3 py-6 text-center text-muted-foreground">Aucune intervention sur la période.</td></tr>
              )}
              {lignes.map((l) => (
                <tr key={l.label} className="hover:bg-muted/30">
                  <td className="border px-3 py-1.5 font-medium">{l.label}</td>
                  <td className="border px-3 py-1.5 text-center">
                    <button
                      type="button"
                      className="font-semibold underline-offset-2 hover:underline"
                      onClick={() => setCell({ title: `${l.label} — ${l.total} intervention(s)`, patients: l.patients })}
                    >
                      {l.total || ""}
                    </button>
                  </td>
                </tr>
              ))}
              {lignes.length > 0 && (
                <tr className="bg-primary/10 font-bold text-destructive">
                  <td className="border px-3 py-2">TOTAL</td>
                  <td className="border px-3 py-2 text-center">{totals.total}</td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <PatientsCellDialog
        open={!!cell}
        onOpenChange={(v) => !v && setCell(null)}
        title={cell?.title ?? ""}
        patients={cell?.patients ?? []}
      />
    </div>
  );
}
