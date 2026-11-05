import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/DashboardView";

export const Route = createFileRoute("/_authenticated/agenda")({
  head: () => ({ meta: [{ title: "Agenda chirurgical — CHIRPEDIA" }, { name: "description", content: "Rendez-vous et charge journalière du service." }, { property: "og:title", content: "Agenda chirurgical — CHIRPEDIA" }, { property: "og:description", content: "Rendez-vous et charge journalière du service." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AgendaPage,
});

function AgendaPage() {
  return <Dashboard section="agenda" />;
}
