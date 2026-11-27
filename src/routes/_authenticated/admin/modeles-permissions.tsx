import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Plus, Save } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { FEATURES, FEATURE_GROUPS, type FeatureAccess } from "@/lib/features-catalog";
import { usePostes } from "@/hooks/use-postes";
import { ROLES, ROLE_LABELS, type AppRole } from "@/lib/permissions";
import { deriveFromRoles } from "@/components/FeaturePermissionsMatrix";
import { fonctionKey, parseTemplate, type TemplateKind, type TemplateMap } from "@/lib/permission-templates";

const TITLE = "Modèles de permissions — CHIRPEDIA";
const DESC = "Grille des permissions attribuées par défaut à chaque poste et à chaque fonction du personnel.";
export const Route = createFileRoute("/_authenticated/admin/modeles-permissions")({
  head: () => ({ meta: [{ title: TITLE }, { name: "description", content: DESC }, { property: "og:title", content: TITLE }, { property: "og:description", content: DESC }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: TemplatesPage,
});

type Col = { key: string; label: string };
const ACCESS_LABEL: Record<FeatureAccess, string> = { none: "Aucun", read: "Lecture", write: "Éditeur" };
const CELL_CLASS: Record<FeatureAccess, string> = { none: "bg-background text-muted-foreground", read: "bg-accent text-accent-foreground", write: "bg-primary/15 text-primary font-semibold" };

function TemplatesPage() {
  const { user } = useAuth();
  const { can, isAdmin, loading } = useRoles(user?.id);
  const qc = useQueryClient();
  const [kind, setKind] = useState<TemplateKind>("poste");
  const [draft, setDraft] = useState<Record<string, TemplateMap>>({});
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [newFonction, setNewFonction] = useState("");
  const [extra, setExtra] = useState<Col[]>([]);
  const [search, setSearch] = useState("");
  const allowed = can("rh.manage") || isAdmin;

  const { data: rows = [] } = useQuery({
    queryKey: ["permission-templates"], enabled: allowed,
    queryFn: async () => { const { data, error } = await supabase.from("permission_templates").select("kind, template_key, permissions"); if (error) throw error; return data; },
  });
  const { data: postes = [] } = usePostes(allowed);
  const { data: fonctions = [] } = useQuery({
    queryKey: ["rh-fonctions"], enabled: allowed,
    queryFn: async () => { const { data, error } = await supabase.from("rh_agents").select("fonction"); if (error) throw error; return data.map((d) => d.fonction).filter(Boolean) as string[]; },
  });

  useEffect(() => {
    const m: Record<string, TemplateMap> = {};
    for (const r of rows) if (r.kind === "fonction") m[`fonction:${r.template_key}`] = parseTemplate(r.permissions);
    for (const p of postes) m[`poste:${p.code}`] = parseTemplate(p.permissions);
    setDraft(m); setDirty(new Set());
  }, [rows, postes]);

  const cols: Col[] = useMemo(() => {
    if (kind === "poste") return postes.filter((p) => p.actif).map((p) => ({ key: p.code, label: p.libelle }));
    const map = new Map<string, string>();
    for (const f of fonctions) map.set(fonctionKey(f), f);
    for (const r of rows) if (r.kind === "fonction" && !map.has(r.template_key)) map.set(r.template_key, r.template_key);
    for (const c of extra) map.set(c.key, c.label);
    return [...map.entries()].map(([key, label]) => ({ key, label })).sort((a, b) => a.label.localeCompare(b.label, "fr"));
  }, [kind, fonctions, rows, extra, postes]);

  if (loading) return null;
  if (!allowed) return <p className="p-6 text-sm text-muted-foreground">Accès réservé aux administrateurs et chirurgiens.</p>;

  const id = (k: string) => `${kind}:${k}`;
  const setCell = (col: string, feat: string, v: FeatureAccess) => {
    if (!isAdmin) return;
    setDraft((d) => ({ ...d, [id(col)]: { ...(d[id(col)] ?? {}), [feat]: v } }));
    setDirty((s) => new Set(s).add(id(col)));
  };
  const setColumn = (col: string, v: FeatureAccess) => {
    if (!isAdmin) return;
    setDraft((d) => ({ ...d, [id(col)]: Object.fromEntries(FEATURES.map((f) => [f.key, v])) }));
    setDirty((s) => new Set(s).add(id(col)));
  };
  const replaceColumn = (col: string, map: TemplateMap) => {
    if (!isAdmin) return;
    setDraft((d) => ({ ...d, [id(col)]: { ...map } }));
    setDirty((s) => new Set(s).add(id(col)));
  };
  const setGroup = (col: string, group: string, v: FeatureAccess) => {
    if (!isAdmin) return;
    const keys = FEATURES.filter((f) => f.group === group).map((f) => f.key);
    setDraft((d) => ({ ...d, [id(col)]: { ...(d[id(col)] ?? {}), ...Object.fromEntries(keys.map((k) => [k, v])) } }));
    setDirty((s) => new Set(s).add(id(col)));
  };
  const onQuick = (col: string, value: string) => {
    if (!value) return;
    const [t, k] = value.split("|");
    if (t === "all") setColumn(col, k as FeatureAccess);
    else if (t === "role") replaceColumn(col, deriveFromRoles([k as AppRole]));
    else if (t === "copy") replaceColumn(col, draft[id(k!)] ?? {});
  };
  const visible = (f: { label: string; group: string }) => !search.trim() || `${f.label} ${f.group}`.toLowerCase().includes(search.trim().toLowerCase());
  const save = async () => {
    if (!dirty.size) return toast.info("Aucune modification");
    const keys = [...dirty];
    const payload = keys.filter((k) => k.startsWith("fonction:")).map((k) => ({ kind: "fonction", template_key: k.slice(9), permissions: draft[k] ?? {}, updated_by: user?.id ?? null, updated_at: new Date().toISOString() }));
    if (payload.length) {
      const { error } = await supabase.from("permission_templates").upsert(payload, { onConflict: "kind,template_key" });
      if (error) return toast.error(error.message);
    }
    for (const k of keys.filter((x) => x.startsWith("poste:"))) {
      const { error } = await supabase.from("postes").update({ permissions: draft[k] ?? {} }).eq("code", k.slice(6));
      if (error) return toast.error(error.message);
    }
    toast.success("Permissions enregistrées"); qc.invalidateQueries({ queryKey: ["permission-templates"] }); qc.invalidateQueries({ queryKey: ["postes"] });
  };
  const addFonction = () => {
    const label = newFonction.trim(); if (!label) return;
    setExtra((e) => [...e, { key: fonctionKey(label), label }]); setNewFonction("");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/admin/utilisateurs" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Utilisateurs</Link>
          <h1 className="text-2xl font-semibold uppercase">Modèles de permissions</h1>
          <p className="text-sm text-muted-foreground">Chaque poste ou fonction propose ces accès par défaut à la création d'un compte et depuis la fiche RH liée. Le modèle ne fait qu'ajouter des accès aux rôles ; il ne les retire jamais.</p>
        </div>
        {isAdmin ? <Button onClick={save} disabled={!dirty.size}><Save className="h-4 w-4" /> Enregistrer{dirty.size ? ` (${dirty.size})` : ""}</Button> : <Badge variant="softNeutral">Lecture seule</Badge>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(["poste", "fonction"] as const).map((k) => (
          <Button key={k} variant={kind === k ? "default" : "outline"} size="sm" onClick={() => setKind(k)}>{k === "poste" ? "Postes" : "Fonctions (fiches RH)"}</Button>
        ))}
        {kind === "fonction" && isAdmin && (
          <div className="flex gap-2"><Input value={newFonction} onChange={(e) => setNewFonction(e.target.value)} placeholder="Ajouter une fonction…" className="h-8 w-56" onKeyDown={(e) => e.key === "Enter" && addFonction()} /><Button size="sm" variant="outline" onClick={addFonction}><Plus className="h-4 w-4" /></Button></div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filtrer les fonctionnalités…" className="h-8 w-64" />
        <span>Astuce : « Réglage rapide » en tête de colonne part d'un rôle ou copie une autre colonne ; les boutons ∅ / L / É d'une rubrique règlent tout le groupe.</span>
      </div>
      {cols.length === 0 ? <p className="text-sm text-muted-foreground">Aucune fonction : renseignez-les dans les fiches RH ou ajoutez-en une.</p> : (
        <div className="max-h-[70vh] overflow-auto rounded-xl border bg-card">
          <table className="w-full text-xs">
            <thead className="sticky top-0 z-10 bg-muted">
              <tr>
                <th className="sticky left-0 bg-muted px-3 py-2 text-left">Fonctionnalité</th>
                {cols.map((c) => (
                  <th key={c.key} className="min-w-28 px-2 py-2 text-center">
                    <div className="font-semibold">{c.label}</div>
                    {isAdmin && <select aria-label={`Réglage rapide pour ${c.label}`} className="mt-1 w-full rounded border bg-background px-1 py-0.5 font-normal" value="" onChange={(e) => onQuick(c.key, e.target.value)}>
                      <option value="">Réglage rapide…</option>
                      <optgroup label="Tout mettre à">{(["none", "read", "write"] as const).map((a) => <option key={a} value={`all|${a}`}>{ACCESS_LABEL[a]}</option>)}</optgroup>
                      <optgroup label="Partir du rôle">{ROLES.map((r) => <option key={r} value={`role|${r}`}>{ROLE_LABELS[r]}</option>)}</optgroup>
                      <optgroup label="Copier la colonne">{cols.filter((o) => o.key !== c.key).map((o) => <option key={o.key} value={`copy|${o.key}`}>{o.label}</option>)}</optgroup>
                    </select>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FEATURE_GROUPS.filter((g) => FEATURES.some((f) => f.group === g && visible(f))).map((g) => [
                <tr key={g} className="bg-muted/50">
                  <td className="sticky left-0 bg-muted px-3 py-1 font-semibold uppercase text-muted-foreground">{g}</td>
                  {cols.map((c) => (
                    <td key={c.key} className="px-1 py-1 text-center">
                      {isAdmin && <div className="flex justify-center gap-0.5">{(["none", "read", "write"] as const).map((a) => (
                        <button key={a} type="button" title={`${g} : tout en ${ACCESS_LABEL[a]} pour ${c.label}`} onClick={() => setGroup(c.key, g, a)} className={`rounded px-1.5 py-0.5 text-[10px] ${CELL_CLASS[a]} border`}>{a === "none" ? "∅" : a === "read" ? "L" : "É"}</button>
                      ))}</div>}
                    </td>
                  ))}
                </tr>,
                ...FEATURES.filter((f) => f.group === g && visible(f)).map((f) => (
                  <tr key={f.key} className="border-t">
                    <td className="sticky left-0 bg-card px-3 py-1.5">{f.label}</td>
                    {cols.map((c) => {
                      const v = draft[id(c.key)]?.[f.key] ?? "none";
                      return (
                        <td key={c.key} className="px-1 py-1 text-center">
                          <select aria-label={`${f.label} — ${c.label}`} disabled={!isAdmin} value={v} onChange={(e) => setCell(c.key, f.key, e.target.value as FeatureAccess)} className={`w-full rounded border px-1 py-0.5 ${CELL_CLASS[v]}`}>
                            {(["none", "read", "write"] as const).map((a) => <option key={a} value={a}>{ACCESS_LABEL[a]}</option>)}
                          </select>
                        </td>
                      );
                    })}
                  </tr>
                )),
              ])}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
