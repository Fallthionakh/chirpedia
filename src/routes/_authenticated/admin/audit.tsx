import { SearchableSelect } from "@/components/SearchableSelect";
import { SmartSearch, matchesQuery } from "@/components/SmartSearch";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ShieldAlert, Download } from "lucide-react";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { listAuditLog } from "@/lib/audit.functions";

export const Route = createFileRoute("/_authenticated/admin/audit")({
  head: () => ({ meta: [{ title: "Journal d’audit — CHIRPEDIA" }, { name: "description", content: "Historique des actions et modifications réalisées dans CHIRPEDIA." }, { property: "og:title", content: "Journal d’audit — CHIRPEDIA" }, { property: "og:description", content: "Consulter les actions tracées et leurs auteurs." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AuditPage,
  errorComponent: ({ error }) => (
    <div className="mx-auto max-w-lg rounded-lg border bg-card p-6 text-center">
      <ShieldAlert className="mx-auto h-8 w-8 text-destructive" />
      <h1 className="mt-3 text-lg font-semibold">Erreur du journal d'audit</h1>
      <p className="mt-1 text-sm text-muted-foreground">{(error as Error | undefined)?.message ?? "Erreur inconnue"}</p>
    </div>
  ),
  notFoundComponent: () => <div className="p-6 text-sm">Page introuvable.</div>,
});

function AuditPage() {
  const { user } = useAuth();
  const { loading, can } = useRoles(user?.id);
  const allowed = can("audit.view");
  const list = useServerFn(listAuditLog);

  const [module, setModule] = useState("");
  const [q, setQ] = useState("");
  const { data, isLoading } = useQuery({
    queryKey: ["audit", { module }],
    queryFn: () => list({ data: { module: module || undefined, limit: 500 } }),
    enabled: allowed,
  });

  const modules = useMemo(() => {
    const s = new Set<string>(); (data ?? []).forEach((r) => r.table_name && s.add(r.table_name));
    return Array.from(s).sort();
  }, [data]);

  if (loading) return <div className="text-sm text-muted-foreground">Chargement…</div>;
  if (!allowed) {
    return (
      <div className="mx-auto max-w-md rounded-lg border bg-card p-6 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-destructive" />
        <h1 className="mt-3 text-lg font-semibold">Accès refusé</h1>
        <p className="mt-1 text-sm text-muted-foreground">Réservé aux administrateurs.</p>
      </div>
    );
  }

  function downloadCSV() {
    const rows = data ?? [];
    const header = ["Date", "Utilisateur", "Email", "Action", "Module", "Référence", "Détails"];
    const lines = [header.join(",")].concat(rows.map((r) => [
      new Date(r.created_at).toISOString(),
      JSON.stringify(r.user_name ?? ""),
      JSON.stringify(r.user_email ?? ""),
      JSON.stringify(r.action),
      JSON.stringify(r.table_name),
      JSON.stringify(r.row_id ?? ""),
      JSON.stringify(JSON.stringify(r.details ?? null)),
    ].join(",")));
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `audit-${new Date().toISOString().slice(0,10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Journal d'audit</h1>
          <p className="text-sm text-muted-foreground">Historique des actions sensibles (500 dernières lignes).</p>
        </div>
        <div className="flex items-end gap-2">
          <label className="text-sm">
            <span className="mb-1 block text-xs text-muted-foreground">Module</span>
            <SearchableSelect value={module} onChange={(e) => setModule(e.target.value)} className="rounded-md border bg-background px-2 py-1.5 text-sm">
              <option value="">Tous</option>
              {modules.map((m) => <option key={m} value={m}>{m}</option>)}
            </SearchableSelect>
          </label>
          <button onClick={downloadCSV} className="inline-flex items-center gap-1 rounded-md border px-3 py-2 text-sm hover:bg-muted">
            <Download className="h-4 w-4" /> CSV
          </button>
        </div>
      </div>

      <SmartSearch value={q} onSubmit={setQ} placeholder="Rechercher : utilisateur, email, action, module, référence, détails…" />
      <div className="rounded-lg border bg-card">
        {isLoading ? (
          <div className="p-4 text-sm text-muted-foreground">Chargement…</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Utilisateur</th>
                  <th className="px-3 py-2">Action</th>
                  <th className="px-3 py-2">Module</th>
                  <th className="px-3 py-2">Référence</th>
                  <th className="px-3 py-2">Détails</th>
                </tr>
              </thead>
              <tbody>
                {(data ?? []).filter((r) => matchesQuery([r.user_name, r.user_email, r.action, r.table_name, r.row_id, r.details, new Date(r.created_at).toLocaleString("fr-FR")], q)).map((r) => (
                  <tr key={r.id} className="border-t align-top">
                    <td className="px-3 py-2 whitespace-nowrap">{new Date(r.created_at).toLocaleString("fr-FR")}</td>
                    <td className="px-3 py-2">
                      <div className="font-medium">{r.user_name || "—"}</div>
                      <div className="text-xs text-muted-foreground">{r.user_email || ""}</div>
                    </td>
                    <td className="px-3 py-2"><span className="rounded-md border bg-muted/40 px-2 py-0.5 text-xs">{r.action}</span></td>
                    <td className="px-3 py-2">{r.table_name}</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">{r.row_id ?? "—"}</td>
                    <td className="px-3 py-2"><pre className="max-w-md whitespace-pre-wrap text-xs text-muted-foreground">{r.details ? JSON.stringify(r.details, null, 0) : "—"}</pre></td>
                  </tr>
                ))}
                {(data ?? []).length === 0 && (
                  <tr><td colSpan={6} className="px-3 py-6 text-center text-sm text-muted-foreground">Aucune entrée.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
