import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Users, Stethoscope, BedDouble, Scissors, TrendingUp } from "lucide-react";
import { formatDate, calculerAge } from "@/lib/medical";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Tableau de bord — CHIRPED" }] }),
  component: Dashboard,
});

type Periode = "jour" | "semaine" | "mois" | "annee";

function debutPeriode(p: Periode): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  if (p === "jour") return d;
  if (p === "semaine") { d.setDate(d.getDate() - 7); return d; }
  if (p === "mois") { d.setMonth(d.getMonth() - 1); return d; }
  d.setFullYear(d.getFullYear() - 1);
  return d;
}

function Dashboard() {
  const [periode, setPeriode] = useState<Periode>("mois");
  const [stats, setStats] = useState({ patients: 0, consultations: 0, hospitalisations: 0, interventions: 0 });
  const [derniers, setDerniers] = useState<Array<{ id: string; numero_dossier: string; prenom: string; nom: string; date_naissance: string; created_at: string }>>([]);

  useEffect(() => {
    const since = debutPeriode(periode).toISOString();
    (async () => {
      const [p, c, h, i, recent] = await Promise.all([
        supabase.from("patients").select("id", { count: "exact", head: true }).gte("created_at", since),
        supabase.from("consultations").select("id", { count: "exact", head: true }).gte("created_at", since),
        supabase.from("hospitalisations").select("id", { count: "exact", head: true }).gte("created_at", since),
        supabase.from("interventions").select("id", { count: "exact", head: true }).gte("created_at", since),
        supabase.from("patients").select("id,numero_dossier,prenom,nom,date_naissance,created_at").order("created_at", { ascending: false }).limit(8),
      ]);
      setStats({
        patients: p.count ?? 0,
        consultations: c.count ?? 0,
        hospitalisations: h.count ?? 0,
        interventions: i.count ?? 0,
      });
      setDerniers(recent.data ?? []);
    })();
  }, [periode]);

  const cards = [
    { label: "Patients enregistrés", value: stats.patients, icon: Users, color: "text-primary bg-primary/10", to: "/patients" as const },
    { label: "Consultations", value: stats.consultations, icon: Stethoscope, color: "text-success bg-success/10", to: "/consultations" as const },
    { label: "Hospitalisations", value: stats.hospitalisations, icon: BedDouble, color: "text-chart-3 bg-chart-3/10", to: "/hospitalisations" as const },
    { label: "Interventions", value: stats.interventions, icon: Scissors, color: "text-chart-4 bg-chart-4/10", to: "/interventions" as const },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tableau de bord</h1>
          <p className="text-sm text-muted-foreground">Activité du service sur la période sélectionnée.</p>
        </div>
        <div className="flex rounded-md border bg-card p-1 text-sm">
          {(["jour", "semaine", "mois", "annee"] as Periode[]).map((p) => (
            <button
              key={p}
              onClick={() => setPeriode(p)}
              className={`rounded px-3 py-1.5 capitalize transition ${periode === p ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {p === "annee" ? "Année" : p}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.label} to={c.to} className="rounded-lg border bg-card p-5 shadow-sm transition hover:border-primary/50 hover:shadow-md">
            <div className="flex items-start justify-between">
              <div className={`flex h-10 w-10 items-center justify-center rounded-md ${c.color}`}>
                <c.icon className="h-5 w-5" />
              </div>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="mt-4 text-3xl font-semibold">{c.value}</div>
            <div className="text-sm text-muted-foreground">{c.label}</div>
          </Link>
        ))}
      </div>


      <div className="rounded-lg border bg-card shadow-sm">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="font-semibold">Derniers patients enregistrés</h2>
          <Link to="/patients" className="text-sm text-primary hover:underline">Voir tous</Link>
        </div>
        <div className="divide-y">
          {derniers.length === 0 && <div className="p-6 text-center text-sm text-muted-foreground">Aucun patient enregistré.</div>}
          {derniers.map((p) => (
            <Link key={p.id} to="/patients/$id" params={{ id: p.id }} className="flex items-center justify-between px-5 py-3 hover:bg-accent/40">
              <div>
                <div className="font-medium">{p.prenom} {p.nom}</div>
                <div className="text-xs text-muted-foreground">N° {p.numero_dossier} · {calculerAge(p.date_naissance)}</div>
              </div>
              <div className="text-xs text-muted-foreground">{formatDate(p.created_at)}</div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
