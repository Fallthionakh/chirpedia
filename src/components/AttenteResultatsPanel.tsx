import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/medical";
import { FlaskConical, Phone, Eye, Plus, ChevronDown } from "lucide-react";
import { toast } from "sonner";

type Row = {
  id: string;
  date_consultation: string;
  diagnostic_principal: string | null;
  patient: { id: string; prenom: string; nom: string; numero_dossier: string; telephone_parent: string | null } | null;
};

function joursDepuis(d: string) {
  const t = new Date(d.slice(0, 10) + "T00:00:00").getTime();
  return Math.max(0, Math.round((Date.now() - t) / 86_400_000));
}

/** Patients attendus avec leurs résultats (sans date de rendez-vous fixée). */
export function AttenteResultatsPanel({ canAct }: { canAct: boolean }) {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    let alive = true;
    supabase
      .from("consultations")
      .select("id,date_consultation,diagnostic_principal,patient:patients!inner(id,prenom,nom,numero_dossier,telephone_parent)")
      .eq("statut", "attente_resultat")
      .is("deleted_at", null)
      .order("date_consultation", { ascending: true })
      .limit(200)
      .then(({ data }) => { if (alive) setRows((data ?? []) as unknown as Row[]); });
    return () => { alive = false; };
  }, []);

  if (rows.length === 0) return null;

  const nouvelle = async (r: Row) => {
    if (!r.patient) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("consultations") as any).update({ statut: "termine" }).eq("id", r.id);
    if (error) { toast.error(error.message); return; }
    navigate({ to: "/consultations/nouveau", search: { patient_id: r.patient.id } as never });
  };

  return (
    <div className="rounded-lg border border-sky-500/40 bg-sky-500/5">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between px-4 py-3 text-left">
        <span className="flex items-center gap-2 font-semibold text-sky-700 dark:text-sky-300">
          <FlaskConical className="h-4 w-4" /> Attente de résultats
          <span className="rounded-full bg-sky-600 px-2 py-0.5 text-xs text-primary-foreground">{rows.length}</span>
        </span>
        <ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ul className="divide-y border-t border-sky-500/20">
          {rows.map((r) => {
            const j = joursDepuis(r.date_consultation);
            return (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
                <div className="min-w-0">
                  <div className="font-medium">{r.patient?.prenom} {r.patient?.nom} <span className="font-mono text-xs text-muted-foreground">{r.patient?.numero_dossier}</span></div>
                  <div className="text-xs text-muted-foreground">
                    Vu le {formatDate(r.date_consultation)} · <span className={j > 14 ? "font-semibold text-destructive" : ""}>il y a {j} jour{j > 1 ? "s" : ""}</span>
                    {r.diagnostic_principal ? ` · ${r.diagnostic_principal}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {r.patient?.telephone_parent && (
                    <a href={`tel:${r.patient.telephone_parent}`} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent"><Phone className="h-3.5 w-3.5" />{r.patient.telephone_parent}</a>
                  )}
                  <button onClick={() => navigate({ to: "/consultations/$id", params: { id: r.id } })} className="inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent"><Eye className="h-3.5 w-3.5" />Consulter</button>
                  {canAct && <button onClick={() => nouvelle(r)} className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-xs text-primary-foreground hover:bg-primary/90"><Plus className="h-3.5 w-3.5" />Nouvelle consultation</button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
