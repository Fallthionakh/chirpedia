import { createFileRoute, Link } from "@tanstack/react-router";
import { Stethoscope, ShieldCheck, Activity, Users } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CHIRPED — Gestion de la Chirurgie Pédiatrique" },
      { name: "description", content: "Application complète de gestion du service de chirurgie pédiatrique : patients, consultations, hospitalisations, interventions." },
      { property: "og:title", content: "CHIRPED — Gestion de la Chirurgie Pédiatrique" },
      { property: "og:description", content: "Plateforme hospitalière dédiée au service de chirurgie pédiatrique." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-secondary/40 to-background">
      <header className="border-b bg-card/60 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <div className="font-semibold leading-tight">CHIRPED</div>
              <div className="text-xs text-muted-foreground">Chirurgie Pédiatrique</div>
            </div>
          </div>
          <Link to="/auth" className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90">
            Se connecter
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-20">
        <div className="max-w-3xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            Plateforme hospitalière sécurisée
          </div>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Gestion intégrée du service de <span className="text-primary">chirurgie pédiatrique</span>
          </h1>
          <p className="mt-5 text-lg text-muted-foreground">
            Dossiers patients, consultations, hospitalisations et interventions chirurgicales —
            centralisés, traçables et accessibles à l'équipe soignante.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/auth" className="inline-flex items-center rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90">
              Accéder à l'application
            </Link>
          </div>
        </div>

        <div className="mt-20 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Users, t: "Patients", d: "Dossier complet avec antécédents et devenir." },
            { icon: Stethoscope, t: "Consultations", d: "Motif, examen, diagnostics multiples." },
            { icon: Activity, t: "Interventions", d: "Compte rendu opératoire et suites." },
            { icon: ShieldCheck, t: "Sécurité", d: "Accès par rôle, audit des modifications." },
          ].map((f) => (
            <div key={f.t} className="rounded-lg border bg-card p-5 shadow-sm">
              <f.icon className="h-6 w-6 text-primary" />
              <div className="mt-3 font-semibold">{f.t}</div>
              <div className="mt-1 text-sm text-muted-foreground">{f.d}</div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
