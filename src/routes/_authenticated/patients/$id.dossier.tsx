import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate, DEVENIRS, STRUCTURES_REFERENCE, ageDisplay, typeAgeFor } from "@/lib/medical";
import { ArrowLeft, Printer, FileImage } from "lucide-react";
import { BackButton } from "@/components/BackButton";

export const Route = createFileRoute("/_authenticated/patients/$id/dossier")({
  head: () => ({ meta: [{ title: "Dossier complet — CHIRPED" }] }),
  component: DossierComplet,
});

const today = () => new Date().toISOString().slice(0, 10);
const yearAgo = () => { const d = new Date(); d.setFullYear(d.getFullYear() - 5); return d.toISOString().slice(0, 10); };

type Patient = Record<string, string | null>;

function DossierComplet() {
  const { id } = Route.useParams();
  const [from, setFrom] = useState(yearAgo());
  const [to, setTo] = useState(today());
  const [patient, setPatient] = useState<Patient | null>(null);
  const [consultations, setConsultations] = useState<Record<string, unknown>[]>([]);
  const [hospis, setHospis] = useState<Record<string, unknown>[]>([]);
  const [intervs, setIntervs] = useState<Record<string, unknown>[]>([]);
  const [examens, setExamens] = useState<Array<Record<string, unknown> & { signedUrl?: string }>>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: p } = await supabase.from("patients").select("*").eq("id", id).single();
    setPatient(p as Patient);
    const [c, h, i, e] = await Promise.all([
      supabase.from("consultations").select("*").eq("patient_id", id).gte("date_consultation", from).lte("date_consultation", to).order("date_consultation"),
      supabase.from("hospitalisations").select("*").eq("patient_id", id).gte("date_entree", from).lte("date_entree", to).order("date_entree"),
      supabase.from("interventions").select("*").eq("patient_id", id).gte("date_operatoire", from).lte("date_operatoire", to).order("date_operatoire"),
      supabase.from("examens" as never).select("*").eq("patient_id", id).gte("date_examen", from).lte("date_examen", to).order("date_examen"),
    ]);
    setConsultations((c.data ?? []) as Record<string, unknown>[]);
    setHospis((h.data ?? []) as Record<string, unknown>[]);
    setIntervs((i.data ?? []) as Record<string, unknown>[]);
    const exList = ((e.data ?? []) as unknown) as Array<Record<string, unknown> & { fichier_path?: string | null; fichier_mime?: string | null }>;
    const withUrls = await Promise.all(exList.map(async (ex) => {
      if (ex.fichier_path) {
        const { data } = await supabase.storage.from("examens").createSignedUrl(ex.fichier_path, 600);
        return { ...ex, signedUrl: data?.signedUrl };
      }
      return ex;
    }));
    setExamens(withUrls);
    setLoading(false);
  }, [id, from, to]);

  useEffect(() => { load(); }, [load]);

  if (!patient) return <div className="p-8 text-center text-muted-foreground">Chargement…</div>;

  const structure = STRUCTURES_REFERENCE.find((s) => s.value === patient.structure_reference)?.label ?? "—";
  const devenirLabel = DEVENIRS.find((d) => d.value === patient.devenir)?.label;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <Link to="/patients/$id" params={{ id }} className="inline-flex h-9 w-9 items-center justify-center rounded-md border bg-card hover:bg-accent"><ArrowLeft className="h-4 w-4" /></Link>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Dossier médical complet</h1>
            <p className="text-sm text-muted-foreground">Filtrer par période, puis imprimer ou enregistrer en PDF.</p>
          </div>
        </div>
        <div className="flex items-end gap-2">
          <label className="block text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">Du</span>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">Au</span>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <button onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Printer className="h-4 w-4" />Imprimer / PDF</button>
        </div>
      </div>

      {loading && <div className="rounded-lg border bg-card p-8 text-center text-sm text-muted-foreground">Chargement…</div>}

      <div className="print-area space-y-6 rounded-lg border bg-card p-6 shadow-sm print:border-0 print:shadow-none">
        <header className="border-b pb-4">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs text-muted-foreground">CHIRPED — Dossier médical</div>
              <h2 className="text-2xl font-bold">{patient.prenom} {patient.nom}</h2>
              <div className="mt-1 text-sm text-muted-foreground">
                N° {patient.numero_dossier} · {patient.sexe === "M" ? "Garçon" : patient.sexe === "F" ? "Fille" : "Indéterminé"} · {ageDisplay(patient)}{typeAgeFor(patient) ? ` · ${typeAgeFor(patient)}` : ""}{patient.date_naissance ? ` · Né(e) le ${formatDate(patient.date_naissance)}` : ""}
              </div>
            </div>
            <div className="text-right text-xs text-muted-foreground">
              <div>Période du {formatDate(from)} au {formatDate(to)}</div>
              <div>Édité le {formatDate(new Date())}</div>
            </div>
          </div>
        </header>

        <Section title="Identité & contact">
          <KV k="Adresse" v={patient.adresse} />
          <KV k="Téléphone parent" v={patient.telephone_parent} />
          <KV k="Personne à contacter" v={patient.personne_a_contacter} />
          <KV k="Téléphone urgence" v={patient.telephone_urgence} />
          <KV k="Couverture médicale" v={patient.couverture_medicale} />
          <KV k="Structure de référence" v={structure} />
        </Section>

        <Section title="Antécédents">
          <KV k="Médicaux" v={patient.atcd_medicaux} />
          <KV k="Chirurgicaux" v={patient.atcd_chirurgicaux} />
          <KV k="Allergiques" v={patient.atcd_allergiques} />
          <KV k="Médicamenteux" v={patient.atcd_medicamenteux} />
          <KV k="Familiaux — malformations" v={patient.atcd_familiaux_malformations} />
          <KV k="Familiaux — héréditaires" v={patient.atcd_familiaux_hereditaires} />
          <KV k="Familiaux — autres" v={patient.atcd_familiaux_autres} />
        </Section>

        <Section title={`Consultations (${consultations.length})`}>
          {consultations.length === 0 ? <Empty /> : consultations.map((c) => (
            <div key={c.id as string} className="break-inside-avoid rounded border p-3">
              <div className="mb-1 text-sm font-semibold">{formatDate(c.date_consultation as string)}</div>
              <KV k="Motif" v={c.motif as string} />
              <KV k="Plaintes" v={c.plaintes as string} />
              <KV k="Examen clinique" v={c.examen_clinique as string} />
              <KV k="Diagnostic principal" v={c.diagnostic_principal as string} />
              <KV k="Conduite à tenir" v={c.conduite_a_tenir as string} />
            </div>
          ))}
        </Section>

        <Section title={`Hospitalisations (${hospis.length})`}>
          {hospis.length === 0 ? <Empty /> : hospis.map((h) => {
            const dev = DEVENIRS.find((d) => d.value === h.devenir)?.label;
            return (
              <div key={h.id as string} className="break-inside-avoid rounded border p-3">
                <div className="mb-1 text-sm font-semibold">{formatDate(h.date_entree as string)} → {h.discharge_date ? formatDate(h.discharge_date as string) : (h.date_sortie ? formatDate(h.date_sortie as string) : "En cours")}</div>
                <KV k="Service / lit" v={`${(h.service as string) ?? "—"} ${h.lit ? "· lit " + h.lit : ""}`} />
                <KV k="Motif" v={h.motif as string} />
                <KV k="Diagnostic d'entrée" v={h.diagnostic_entree as string} />
                <KV k="Diagnostic de sortie" v={h.diagnostic_sortie as string} />
                <KV k="Devenir" v={dev} />
                <KV k="Commentaire devenir" v={h.devenir_commentaire as string} />
                <KV k="Observations" v={h.observations as string} />
                <KV k="Motif d'exéat" v={h.discharge_reason as string} />
                <KV k="Résumé de sortie" v={h.discharge_summary as string} />
                <KV k="Traitement de sortie" v={h.discharge_treatment as string} />
              </div>
            );
          })}
        </Section>

        <Section title={`Interventions (${intervs.length})`}>
          {intervs.length === 0 ? <Empty /> : intervs.map((i) => (
            <div key={i.id as string} className="break-inside-avoid rounded border p-3">
              <div className="mb-1 text-sm font-semibold">{formatDate(i.date_operatoire as string)} — {(i.type_intervention as string) ?? "—"}</div>
              <KV k="Diag. préop" v={i.diagnostic_preop as string} />
              <KV k="Diag. postop" v={i.diagnostic_postop as string} />
              <KV k="Chirurgien" v={i.chirurgien as string} />
              <KV k="Aide" v={i.aide_operatoire as string} />
              <KV k="Anesthésiste" v={i.anesthesiste as string} />
              <KV k="Type anesthésie" v={i.type_anesthesie as string} />
              <KV k="Compte rendu" v={i.compte_rendu as string} />
              <KV k="Évolution" v={i.evolution as string} />
              <KV k="Complications" v={i.complications as string} />
              <KV k="Observation postop" v={i.observation_postop as string} />
            </div>
          ))}
        </Section>

        <Section title={`Examens complémentaires (${examens.length})`}>
          {examens.length === 0 ? <Empty /> : examens.map((ex) => {
            const isImage = (ex.fichier_mime as string | undefined)?.startsWith("image/");
            return (
              <div key={ex.id as string} className="break-inside-avoid rounded border p-3">
                <div className="mb-1 flex items-center justify-between text-sm">
                  <span className="font-semibold">{formatDate(ex.date_examen as string)} — {ex.titre as string}</span>
                  <span className="text-xs text-muted-foreground uppercase">{ex.type as string}</span>
                </div>
                <KV k="Description" v={ex.description as string} />
                {ex.signedUrl && isImage && (
                  <img src={ex.signedUrl} alt={ex.titre as string} className="mt-2 max-h-96 rounded border object-contain" />
                )}
                {ex.signedUrl && !isImage && (
                  <a href={ex.signedUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm text-primary underline print:no-underline">
                    <FileImage className="h-4 w-4" />{ex.fichier_nom as string}
                  </a>
                )}
              </div>
            );
          })}
        </Section>

        <Section title="Devenir global du patient">
          <KV k="Statut" v={devenirLabel} />
          <KV k="Date" v={patient.devenir_date ? formatDate(patient.devenir_date) : null} />
          <KV k="Commentaire" v={patient.devenir_commentaire} />
        </Section>
      </div>

      <style>{`
        @media print {
          @page { margin: 14mm; }
          body { background: white !important; }
          aside, header.app-header, nav, .print\\:hidden { display: none !important; }
          .print-area { box-shadow: none !important; border: 0 !important; padding: 0 !important; }
        }
      `}</style>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="border-b pb-1 text-sm font-bold uppercase tracking-wide text-primary">{title}</h3>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function KV({ k, v }: { k: string; v: React.ReactNode }) {
  if (!v) return null;
  return (
    <div className="grid grid-cols-4 gap-2 text-sm">
      <div className="text-muted-foreground">{k}</div>
      <div className="col-span-3 whitespace-pre-wrap">{v}</div>
    </div>
  );
}

function Empty() {
  return <div className="text-sm italic text-muted-foreground">Aucun élément sur cette période.</div>;
}
