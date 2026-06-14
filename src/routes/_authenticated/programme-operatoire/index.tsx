import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/programme-operatoire/")({
  head: () => ({ meta: [{ title: "Programme opératoire — CHIRPED" }] }),
  beforeLoad: () => {
    throw redirect({ to: "/interventions" });
  },
  component: () => null,
});
