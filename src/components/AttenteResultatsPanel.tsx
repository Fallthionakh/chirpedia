import { WhatsAppBouton } from "@/components/WhatsAppEnvoi";
import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/medical";
import { FlaskConical, Phone, Eye, Plus, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import { splitAwaitingResults } from "@/lib/awaiting-results";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { SmartSearch } from "@/components/SmartSearch";
import { searchAndScore } from "@/lib/smart-search";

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
export function AttenteResultatsPanel({ canAct, query = "" }: { canAct: boolean; query?: string }) {
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState(true);
  const [localQuery, setLocalQuery] = useState("");

  useEffect(() => {
    let alive = true;
    fetchAllRows((from, to) => supabase
      .from("consultations")
      .select("id,date_consultation,diagnostic_principal,patient:patients!inner(id,prenom,nom,numero_dossier,telephone_parent)")
      .eq("statut", "attente_resultat")
      .is("deleted_at", null)
      .order("date_consultation", { ascending: true })
      .order("id")
      .range(from, to))
      .then(({ data, error }) => { if (!alive) return; if (error) { toast.error("Impossible de charger les attentes de résultats"); return; } setRows((data ?? []) as unknown as Row[]); });
    return () => { alive = false; };
  }, []);

  if (rows.length === 0) return null;
  const filtered = searchAndScore(rows, [query, localQuery].filter(Boolean).join(" "), [{ get: (row) => `${row.patient?.prenom ?? ""} ${row.patient?.nom ?? ""} ${row.patient?.numero_dossier ?? ""} ${row.patient?.telephone_parent ?? ""} ${row.diagnostic_principal ?? ""} ${row.date_consultation} ${formatDate(row.date_consultation)}` }]).map(({ row }) => row);
  const { visible, remaining } = splitAwaitingResults(filtered);

  const nouvelle = async (r: Row) => {
    if (!r.patient) return;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase.from("consultations") as any).update({ statut: "termine" }).eq("id", r.id);
    if (error) { toast.error(error.message); return; }
    navigate({ to: "/consultations/nouveau", search: { patient_id: r.patient.id } as never });
  };

  const renderRows = (items: Row[]) => (
        <ul className="divide-y divide-info/20">
          {items.map((r) => {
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
                    <Button asChild variant="outline" size="sm"><a href={`tel:${r.patient.telephone_parent}`}><Phone className="h-3.5 w-3.5" />{r.patient.telephone_parent}</a></Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => navigate({ to: "/consultations/$id", params: { id: r.id } })}><Eye className="h-3.5 w-3.5" />Consulter</Button>
                  {canAct && <Button size="sm" onClick={() => nouvelle(r)}><Plus className="h-3.5 w-3.5" />Nouvelle consultation</Button>}
                </div>
              </li>
            );
          })}
        </ul>
  );

  return (
    <section aria-label="Attente de résultats" className="rounded-lg border border-info/40 bg-info/5">
      <Button variant="ghost" type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="h-auto w-full justify-between whitespace-normal px-4 py-3 text-left hover:bg-info/10">
        <span className="flex items-center gap-2 font-semibold text-info">
          <FlaskConical className="h-4 w-4" /> Attente de résultats
          <span className="rounded-full bg-info/15 px-2 py-0.5 text-xs">{filtered.length}{query || localQuery ? ` / ${rows.length}` : ""}</span>
        </span>
        <ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
      </Button>
      {open && (
        <div className="border-t border-info/20">
          <div className="flex items-center gap-2 px-4 py-2"><WhatsAppBouton modele="resultats" titre="Relancer par WhatsApp les patients en attente de résultats" candidats={filtered.filter((r) => r.patient).map((r) => ({ patientId: r.patient!.id, date: r.date_consultation, contexte: `Vu le ${formatDate(r.date_consultation)}` }))} /><div className="min-w-0 flex-1"><SmartSearch value={localQuery} onSubmit={setLocalQuery} includeArchives={false} placeholder="Rechercher : patient, dossier, téléphone, diagnostic…" /></div></div>
          {filtered.length === 0 && <p className="px-4 py-3 text-sm text-muted-foreground">Aucune attente correspondant à la recherche.</p>}
          {renderRows(visible)}
          {remaining.length > 0 && (
            <Accordion type="single" collapsible>
              <AccordionItem value="remaining" className="border-b-0 border-t border-info/20">
                <AccordionTrigger className="px-4 py-3 text-info">Autres attentes de résultats ({remaining.length})</AccordionTrigger>
                <AccordionContent className="pb-0">{renderRows(remaining)}</AccordionContent>
              </AccordionItem>
            </Accordion>
          )}
        </div>
      )}
    </section>
  );
}
