import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/components/DashboardView";
import { PasswordResetAlerts } from "@/components/PasswordResetAlerts";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Tableau de bord — CHIRPEDIA" }, { name: "description", content: "Activité du service et guide utilisateur CHIRPEDIA." }, { property: "og:title", content: "Tableau de bord — CHIRPEDIA" }, { property: "og:description", content: "Activité du service et guide utilisateur CHIRPEDIA." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: DashboardPage,
});

function DashboardPage() {
  const { user } = useAuth();
  return (
    <>
      <PasswordResetAlerts userId={user?.id} variant="card" />
      <Dashboard section="dashboard" />
    </>
  );
}
