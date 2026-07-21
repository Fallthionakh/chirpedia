import { createFileRoute } from "@tanstack/react-router";
import { RapportSejour } from "./hospitalisations";

export const Route = createFileRoute("/_authenticated/rapports/observations")({
  head: () => ({ meta: [{ title: "Rapport mises en observation — CHIRPED" }] }),
  component: () => <RapportSejour lockedType="observation" />,
});
