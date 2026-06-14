import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/medical";
import { ArrowLeft, FileText, Printer, Download, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PrescriptionDialog } from "@/components/PrescriptionDialog";
import { downloadPrescriptionRecord, printPrescriptionRecord } from "@/lib/prescriptions-pdf";

export const Route = createFileRoute("/_authenticated/consultations/$id")({
  head: () => ({ meta: [{ title: "Consultation — CHIRPED" }] }),
  component: Page,
  errorComponent: ({ error }) => <div className="p-6 text-sm text-destructive">Erreur : {error.message}</div>,
  notFoundComponent: () => <div className="p-6 text-sm">Consultation introuvable.</div>,
});

type Patient = { id: string; prenom: string; nom: string; numero_dossier: string };
type Consult = {
  id: string;
  date_consultation: string;
  date_survenue: string | null;
  date_premier_soin: string | null;
  motif: string | null;
  plaintes: string | null;
  examen_clinique: string | null;
  conduite_a_tenir: string | null;
  diagnostic_principal: string | null;
  patient_id: string;
  patient: Patient | null;
};
type Prescription = {
  id: string; date_prescription: string; type: "laboratoire" | "imagerie";
  examens: string[]; notes: string | null;
};

function diffJours(a?: string | null, b?: string | null) {
  if (!a || !b) return null;
  const d = (new Date(b).getTime() - new Date(a).getTime()) / 86_400_000;
  return Number.isFinite(d) ? Math.round(d) : null;
}

function Page() {
  const { id } = Route.useParams();
  const router = useRouter();
  const [c, setC] = useState<Consult | null>(null);
  const [diag, setDiag] = useState<{ type: string; nom: string }[]>([]);
  const [presc, setPresc] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: cons } = await supabase
      .from("consultations")
      .select("id,date_consultation,date_survenue,date_premier_soin,motif,plaintes,examen_clinique,conduite_a_tenir,diagnostic_principal,patient_id,patient:patients!inner(id,prenom,nom,numero_dossier)")
      .eq("id", id).maybeSingle();
    setC(cons as unknown as Consult);
    if (cons) {
      const { data: d } = await supabase
        .from("consultation_diagnostics")
        .select("type,pathologie:pathologies(nom)")
        .eq("consultation_id", id);
      setDiag((d ?? []).map((x: { type: string; pathologie: { nom: string } | null }) => ({ type: x.type, nom: x.pathologie?.nom ?? "" })));
      const { data: p } = await supabase
        .from("prescriptions")
        .select("id,date_prescription,type,examens,notes")
        .eq("consultation_id", id)
        .order("date_prescription", { ascending: false });
      setPresc((p ?? []) as Prescription[]);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const delaiConsult = useMemo(() => diffJours(c?.date_survenue, c?.date_consultation), [c]);
  const delaiPEC = useMemo(() => diffJours(c?.date_consultation, c?.date_premier_soin), [c]);

  const supprimerPrescription = async (pid: string) => {
    if (!confirm("Supprimer cette prescription ?")) return;
    const { error } = await supabase.from("prescriptions").delete().eq("id", pid);
    if (error) return toast.error(error.message);
    toast.success("Supprimée"); load();
  };

  if (loading) return <div className="p-6 text-sm text-muted-foreground">Chargement…</div>;
  if (!c) return <div className="p-6 text-sm">Consultation introuvable.</div>;

  const principal = diag.filter((d) => d.type === "principal").map((d) => d.nom).join(", ") || c.diagnostic_principal;
  const secondaires = diag.filter((d) => d.type === "secondaire").map((d) => d.nom).join(", ");

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex items-center gap-3">
        <Link to="/consultations" className="inline-flex h-9 w-9 items-center justify-center rounded-md border bg-card hover:bg-accent"><ArrowLeft className="h-4 w-4" /></Link>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Consultation du {formatDate(c.date_consultation)}</h1>
          {c.patient && (
            <p className="text-sm text-muted-foreground">
              Patient : <Link to="/patients/$id" params={{ id: c.patient.id }} className="text-primary hover:underline">{c.patient.prenom} {c.patient.nom}</Link>
              <span className="ml-2 font-mono text-xs">{c.patient.numero_dossier}</span>
            </p>
          )}
        </div>
      </div>

      <section className="rounded-lg border bg-card p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold uppercase text-muted-foreground">Dates & délais</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Date de consultation">{formatDate(c.date_consultation)}</Field>
          <Field label="Date de survenue">{c.date_survenue ? formatDate(c.date_survenue) : "—"}</Field>
          <Field label="Date du premier soin">{c.date_premier_soin ? formatDate(c.date_premier_soin) : "—"}</Field>
        </div>
        <div className="mt-3 grid gap-3 rounded-md bg-secondary/40 p-3 text-sm sm:grid-cols-2">
          <div><b>Délai de consultation :</b> {delaiConsult == null ? "—" : `${delaiConsult} jour${Math.abs(delaiConsult) > 1 ? "s" : ""}`}</div>
          <div><b>Délai de prise en charge :</b> {delaiPEC == null ? "—" : `${delaiPEC} jour${Math.abs(delaiPEC) > 1 ? "s" : ""}`}</div>
        </div>
      </section>

      <section className="rounded-lg border bg-card p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold uppercase text-muted-foreground">Clinique</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Motif">{c.motif || "—"}</Field>
          <Field label="Diagnostic principal">{principal || "—"}</Field>
          <Field label="Diagnostics secondaires" className="sm:col-span-2">{secondaires || "—"}</Field>
          <Field label="Plaintes" className="sm:col-span-2">{c.plaintes || "—"}</Field>
          <Field label="Examen clinique" className="sm:col-span-2">{c.examen_clinique || "—"}</Field>
          <Field label="Conduite à tenir" className="sm:col-span-2">{c.conduite_a_tenir || "—"}</Field>
        </div>
      </section>

      <section className="rounded-lg border bg-card p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase text-muted-foreground">Prescriptions</h2>
          <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:bg-primary/90"><FileText className="h-4 w-4" />Prescrire des examens</button>
        </div>
        {presc.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune prescription.</p>
        ) : (
          <div className="overflow-hidden rounded-md border">
            <table className="w-full text-sm">
              <thead className="bg-secondary/60 text-left text-xs uppercase text-muted-foreground">
                <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Examens</th><th className="px-3 py-2 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y">
                {presc.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 whitespace-nowrap">{formatDate(p.date_prescription)}</td>
                    <td className="px-3 py-2 capitalize">{p.type}</td>
                    <td className="px-3 py-2 text-muted-foreground">{p.examens.slice(0, 4).join(", ")}{p.examens.length > 4 ? `, +${p.examens.length - 4}` : ""}</td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => printPrescriptionRecord(p.id)} title="Imprimer" className="inline-flex h-8 w-8 items-center justify-center rounded border hover:bg-accent"><Printer className="h-4 w-4" /></button>
                        <button onClick={() => downloadPrescriptionRecord(p.id)} title="Télécharger" className="inline-flex h-8 w-8 items-center justify-center rounded border hover:bg-accent"><Download className="h-4 w-4" /></button>
                        <button onClick={() => supprimerPrescription(p.id)} title="Supprimer" className="inline-flex h-8 w-8 items-center justify-center rounded border hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {c.patient && (
        <PrescriptionDialog
          open={open}
          onClose={() => { setOpen(false); load(); router.invalidate(); }}
          patientId={c.patient_id}
          patientLabel={`${c.patient.prenom} ${c.patient.nom}`}
          diagnosticPrincipal={principal}
          consultationId={c.id}
        />
      )}
    </div>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-sm">{children}</div>
    </div>
  );
}
