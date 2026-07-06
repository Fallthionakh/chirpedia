import { auth, defineMcp } from "@lovable.dev/mcp-js";
import searchPatients from "./tools/search-patients";
import getPatient from "./tools/get-patient";
import listConsultations from "./tools/list-consultations";

const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";

export default defineMcp({
  name: "chirped-mcp",
  title: "CHIRPED",
  version: "0.1.0",
  instructions:
    "Tools to search patient records and read consultations from the signed-in clinician's CHIRPED account. All calls are scoped to the authenticated user via RLS.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [searchPatients, getPatient, listConsultations],
});
