import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Archive, Eye } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { searchAndScore } from "@/lib/smart-search";
import { ArchiveRecordDialog, type ArchiveRecord } from "@/components/ArchiveRecordDialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { ListPagination } from "@/components/ListPagination";
import { useListPagination } from "@/hooks/use-list-pagination";

/** Archive matches supplement local lists without turning historic rows into live records. */
export function ArchiveSearchResults({ query }: { query: string }) {
  const { user } = useAuth();
  const { can, loading: rolesLoading } = useRoles(user?.id);
  const allowed = !rolesLoading && can("archives.read");
  const [selected, setSelected] = useState<ArchiveRecord | null>(null);
  const archives = useQuery({
    queryKey: ["complete-search-archives", user?.id],
    enabled: allowed && !!query.trim(),
    staleTime: 300_000,
    queryFn: async () => {
      const { data, error } = await fetchAllRows((from, to) => supabase.from("archives_consultations")
        .select("id,numero_dossier,nom,prenom,adresse,age_texte,sexe,telephone,revoyez_vous,diagnostic,mois_cs,frequence,annee,mois,age_mois")
        .order("annee", { ascending: false, nullsFirst: false }).order("mois", { ascending: false }).order("id").range(from, to));
      if (error) throw new Error(error.message);
      return (data ?? []) as ArchiveRecord[];
    },
  });
  const matches = useMemo(() => searchAndScore(archives.data ?? [], query,
    [{ get: (row: ArchiveRecord) => Object.values(row).filter((v) => v !== row.id).join(" ") }])
    .map(({ row }) => row), [archives.data, query]);
  const pagination = useListPagination(matches, query);
  if (!allowed || !query.trim()) return null;
  if (archives.isPending) return <p className="px-1 text-xs text-muted-foreground">Recherche dans les archives…</p>;
  if (archives.isError) return <p role="alert" className="text-xs text-destructive">La recherche dans les archives a échoué. <Button variant="link" size="sm" onClick={() => archives.refetch()}>Réessayer</Button></p>;
  if (!matches.length) return null;
  return (
    <>
      <Accordion type="single" collapsible defaultValue="archives">
        <AccordionItem value="archives" className="border-border/70">
          <AccordionTrigger className="py-2 text-primary"><span className="flex items-center gap-2"><Archive className="h-4 w-4" />Archives ({matches.length})</span></AccordionTrigger>
          <AccordionContent className="pb-0">
            <ul className="divide-y">
              {pagination.rows.map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div className="min-w-0 break-words"><span className="font-medium">{row.prenom} {row.nom}</span><span className="ml-2 text-xs text-muted-foreground">{row.numero_dossier} · {row.annee ?? "Année inconnue"}</span><p className="text-xs text-muted-foreground">{row.diagnostic ?? "—"}</p></div>
                <Button variant="outline" size="sm" onClick={() => setSelected(row)}><Eye />Consulter</Button>
              </li>)}
            </ul>
            <ListPagination {...pagination} />
          </AccordionContent>
        </AccordionItem>
      </Accordion>
      <ArchiveRecordDialog record={selected} onClose={() => setSelected(null)} onSaved={(record) => { setSelected(record); archives.refetch(); }} />
    </>
  );
}