import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { FileText, Image as ImageIcon, Download, Trash2, Plus, X, Upload, FlaskConical, Scan, FileImage, FolderOpen, Eye, Pencil } from "lucide-react";
import { useSoftDeleteCtx } from "@/components/DeleteReasonDialog";
import { useIsSecretaire } from "@/hooks/use-role";

type Categorie = "imagerie" | "laboratoire" | "document" | "image";
type DocType = { id: string; libelle: string; categorie: Categorie };
type Doc = {
  id: string; patient_id: string; type: string; categorie: Categorie;
  titre: string | null; description: string | null;
  storage_path: string; mime_type: string | null; taille: number | null;
  created_at: string;
};

const BUCKET = "patient-documents";

const CAT_META: Record<Categorie, { label: string; icon: typeof FileText; tone: string }> = {
  imagerie: { label: "Imagerie", icon: Scan, tone: "text-violet-600 bg-violet-50 dark:bg-violet-950/40" },
  laboratoire: { label: "Laboratoire", icon: FlaskConical, tone: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40" },
  document: { label: "Documents", icon: FolderOpen, tone: "text-blue-600 bg-blue-50 dark:bg-blue-950/40" },
  image: { label: "Images", icon: FileImage, tone: "text-amber-600 bg-amber-50 dark:bg-amber-950/40" },
};

function formatSize(n: number | null) {
  if (!n) return "";
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} Ko`;
  return `${(n / 1024 / 1024).toFixed(1)} Mo`;
}

export default function DocumentsTab({ patientId, onChange }: { patientId: string; onChange?: () => void }) {
  const ask = useSoftDeleteCtx();
  const isSecretaire = useIsSecretaire();
  const [docs, setDocs] = useState<Doc[]>([]);
  const [types, setTypes] = useState<DocType[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [viewer, setViewer] = useState<{ doc: Doc; url: string } | null>(null);
  const [editing, setEditing] = useState<Doc | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: d }, { data: t }] = await Promise.all([
      (supabase.from("patient_documents") as any).select("*").eq("patient_id", patientId).is("deleted_at", null).order("created_at", { ascending: false }),
      (supabase.from("patient_document_types") as any).select("*").order("libelle"),
    ]);
    setDocs((d as Doc[]) ?? []);
    setTypes((t as DocType[]) ?? []);
    setLoading(false);
  }, [patientId]);

  useEffect(() => { load(); }, [load]);

  const grouped = useMemo(() => {
    const out: Record<Categorie, Doc[]> = { imagerie: [], laboratoire: [], document: [], image: [] };
    for (const d of docs) out[d.categorie]?.push(d);
    return out;
  }, [docs]);

  const signedUrl = async (path: string) => {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 10);
    if (error || !data) { toast.error("Impossible d'ouvrir le document"); return null; }
    return data.signedUrl;
  };
  const viewFile = async (d: Doc) => {
    const url = await signedUrl(d.storage_path);
    if (url) setViewer({ doc: d, url });
  };
  const downloadFile = async (path: string, name: string) => {
    const { data, error } = await supabase.storage.from(BUCKET).download(path);
    if (error || !data) return toast.error("Erreur téléchargement");
    const url = URL.createObjectURL(data);
    const a = document.createElement("a");
    a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
  };
  const del = (d: Doc) => {
    ask("patient_documents" as any, d.id, {
      label: d.titre || d.type,
      onDone: () => { load(); onChange?.(); },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Documents du patient</h2>
          <p className="text-sm text-muted-foreground">PDF, images, comptes rendus, résultats d'examens…</p>
        </div>
        {!isSecretaire && (
          <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
            <Plus className="h-4 w-4" /> Ajouter des documents
          </button>
        )}
      </div>

      {loading ? (
        <div className="text-center py-8 text-sm text-muted-foreground">Chargement…</div>
      ) : docs.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          Aucun document. Cliquez sur « Ajouter des documents » pour téléverser des PDF ou des photos.
        </div>
      ) : (
        (Object.keys(CAT_META) as Categorie[]).map((cat) => {
          const list = grouped[cat];
          if (!list.length) return null;
          const meta = CAT_META[cat];
          const Icon = meta.icon;
          return (
            <section key={cat} className="rounded-xl border bg-card">
              <header className={`flex items-center gap-2 border-b px-4 py-2.5 text-sm font-medium ${meta.tone} rounded-t-xl`}>
                <Icon className="h-4 w-4" />
                {meta.label}
                <span className="ml-auto text-xs opacity-70">{list.length}</span>
              </header>
              <ul className="divide-y">
                {list.map((d) => {
                  const isImg = (d.mime_type ?? "").startsWith("image/");
                  return (
                    <li key={d.id} className="flex items-center gap-3 px-4 py-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-md bg-muted">
                        {isImg ? <ImageIcon className="h-5 w-5 text-muted-foreground" /> : <FileText className="h-5 w-5 text-muted-foreground" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <button onClick={() => viewFile(d)} className="block truncate text-left text-sm font-medium hover:underline">
                          {d.titre || d.storage_path.split("/").pop()}
                        </button>
                        <div className="mt-0.5 flex flex-wrap gap-2 text-xs text-muted-foreground">
                          <span className="rounded bg-muted px-1.5 py-0.5">{d.type}</span>
                          <span>{new Date(d.created_at).toLocaleDateString("fr-FR")}</span>
                          {d.taille && <span>{formatSize(d.taille)}</span>}
                          {d.description && <span className="truncate">— {d.description}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button onClick={() => viewFile(d)} className="rounded-md p-2 hover:bg-accent" title="Visionner">
                          <Eye className="h-4 w-4" />
                        </button>
                        <button onClick={() => downloadFile(d.storage_path, d.titre || "document")} className="rounded-md p-2 hover:bg-accent" title="Télécharger">
                          <Download className="h-4 w-4" />
                        </button>
                        {!isSecretaire && (
                          <>
                            <button onClick={() => setEditing(d)} className="rounded-md p-2 hover:bg-accent" title="Modifier">
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button onClick={() => del(d)} className="rounded-md p-2 text-destructive hover:bg-destructive/10" title="Supprimer">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}

      {open && (
        <AddDocumentDialog
          patientId={patientId}
          types={types}
          onClose={() => setOpen(false)}
          onAdded={() => { setOpen(false); load(); onChange?.(); }}
          onTypeAdded={(nt) => setTypes((prev) => [...prev, nt].sort((a, b) => a.libelle.localeCompare(b.libelle)))}
        />
      )}

      {editing && (
        <EditDocumentDialog
          doc={editing}
          types={types}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); onChange?.(); }}
          onTypeAdded={(nt) => setTypes((prev) => [...prev, nt].sort((a, b) => a.libelle.localeCompare(b.libelle)))}
        />
      )}

      {viewer && <ViewerDialog doc={viewer.doc} url={viewer.url} onClose={() => setViewer(null)} onDownload={() => downloadFile(viewer.doc.storage_path, viewer.doc.titre || "document")} />}
    </div>
  );
}

function ViewerDialog({ doc, url, onClose, onDownload }: { doc: Doc; url: string; onClose: () => void; onDownload: () => void }) {
  const mime = doc.mime_type ?? "";
  const isImg = mime.startsWith("image/");
  const isPdf = mime === "application/pdf";
  const isVideo = mime.startsWith("video/");
  const isAudio = mime.startsWith("audio/");
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/80">
      <header className="flex items-center gap-3 border-b border-white/10 bg-black/60 px-4 py-2.5 text-white">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{doc.titre || doc.storage_path.split("/").pop()}</div>
          <div className="truncate text-xs opacity-70">{doc.type} · {formatSize(doc.taille)}</div>
        </div>
        <button onClick={onDownload} className="inline-flex items-center gap-1 rounded-md bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20"><Download className="h-4 w-4" /> Télécharger</button>
        <a href={url} target="_blank" rel="noreferrer" className="rounded-md bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20">Ouvrir</a>
        <button onClick={onClose} className="rounded-md p-1.5 hover:bg-white/20"><X className="h-5 w-5" /></button>
      </header>
      <div className="flex flex-1 items-center justify-center overflow-auto p-4">
        {isImg ? (
          <img src={url} alt={doc.titre ?? ""} className="max-h-full max-w-full object-contain" />
        ) : isPdf ? (
          <iframe src={url} className="h-full w-full rounded-md bg-white" title={doc.titre ?? "PDF"} />
        ) : isVideo ? (
          <video src={url} controls className="max-h-full max-w-full" />
        ) : isAudio ? (
          <audio src={url} controls />
        ) : (
          <div className="text-center text-white">
            <p className="mb-3">Aperçu non disponible pour ce type de fichier.</p>
            <a href={url} target="_blank" rel="noreferrer" className="rounded-md bg-white/20 px-4 py-2 text-sm hover:bg-white/30">Ouvrir dans un nouvel onglet</a>
          </div>
        )}
      </div>
    </div>
  );
}

function TypeSelector({ types, value, onChange, onTypeAdded }: {
  types: DocType[]; value: string; onChange: (id: string) => void; onTypeAdded: (t: DocType) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [libelle, setLibelle] = useState("");
  const [cat, setCat] = useState<Categorie>("document");
  const addType = async () => {
    const l = libelle.trim();
    if (!l) return;
    const { data, error } = await (supabase.from("patient_document_types") as any).insert({ libelle: l, categorie: cat }).select().single();
    if (error) return toast.error("Type déjà existant ou invalide");
    onTypeAdded(data as DocType);
    onChange((data as DocType).id);
    setAdding(false); setLibelle("");
  };
  if (adding) {
    return (
      <div className="space-y-2 rounded-md border bg-muted/40 p-3">
        <input value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Libellé du type" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
        <select value={cat} onChange={(e) => setCat(e.target.value as Categorie)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
          <option value="imagerie">Imagerie</option>
          <option value="laboratoire">Laboratoire</option>
          <option value="document">Document</option>
          <option value="image">Image</option>
        </select>
        <div className="flex justify-end gap-2">
          <button onClick={() => { setAdding(false); setLibelle(""); }} className="rounded-md px-3 py-1.5 text-sm hover:bg-accent">Annuler</button>
          <button onClick={addType} className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:bg-primary/90">Ajouter le type</button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex gap-2">
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
        <option value="">— Choisir —</option>
        {types.map((t) => <option key={t.id} value={t.id}>{t.libelle} ({CAT_META[t.categorie].label})</option>)}
      </select>
      <button onClick={() => setAdding(true)} className="inline-flex items-center gap-1 rounded-md border px-2 text-sm hover:bg-accent" title="Ajouter un type">
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

type FileRow = { file: File; typeId: string; titre: string };

function AddDocumentDialog({ patientId, types, onClose, onAdded, onTypeAdded }: {
  patientId: string; types: DocType[]; onClose: () => void; onAdded: () => void; onTypeAdded: (t: DocType) => void;
}) {
  const [rows, setRows] = useState<FileRow[]>([]);
  const [defaultTypeId, setDefaultTypeId] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const next: FileRow[] = Array.from(files).map((f) => ({ file: f, typeId: defaultTypeId, titre: f.name.replace(/\.[^.]+$/, "") }));
    setRows((prev) => [...prev, ...next]);
  };

  const submit = async () => {
    if (!rows.length) return toast.error("Choisir au moins un fichier");
    if (rows.some((r) => !r.typeId)) return toast.error("Choisir un type pour chaque fichier");
    setBusy(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      let ok = 0;
      for (const r of rows) {
        const t = types.find((x) => x.id === r.typeId);
        if (!t) continue;
        const safeName = r.file.name.replace(/[^\w.\-]+/g, "_");
        const path = `${patientId}/${crypto.randomUUID()}-${safeName}`;
        const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, r.file, { contentType: r.file.type || undefined });
        if (upErr) { toast.error(`Échec: ${r.file.name}`); continue; }
        const { error: insErr } = await (supabase.from("patient_documents") as any).insert({
          patient_id: patientId,
          type: t.libelle, categorie: t.categorie,
          titre: r.titre || r.file.name,
          description: description || null,
          storage_path: path, mime_type: r.file.type || null, taille: r.file.size,
          created_by: uid,
        });
        if (insErr) { toast.error(`DB: ${r.file.name}`); continue; }
        ok++;
      }
      toast.success(`${ok} document(s) ajouté(s)`);
      onAdded();
    } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border bg-card shadow-xl">
        <header className="flex items-center justify-between border-b px-4 py-3">
          <h3 className="text-base font-semibold">Ajouter des documents</h3>
          <button onClick={onClose} className="rounded-md p-1 hover:bg-accent"><X className="h-4 w-4" /></button>
        </header>
        <div className="space-y-4 overflow-y-auto p-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Type par défaut (appliqué aux nouveaux fichiers)</label>
            <TypeSelector types={types} value={defaultTypeId} onChange={setDefaultTypeId} onTypeAdded={onTypeAdded} />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Description (commune)</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </div>

          <div>
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed bg-background px-3 py-4 text-sm hover:bg-accent">
              <Upload className="h-4 w-4" />
              <span className="text-muted-foreground">Cliquer pour choisir un ou plusieurs fichiers (PDF, images…)</span>
              <input type="file" multiple accept="application/pdf,image/*" onChange={(e) => { addFiles(e.target.files); e.currentTarget.value = ""; }} className="hidden" />
            </label>
          </div>

          {rows.length > 0 && (
            <ul className="space-y-2">
              {rows.map((r, i) => (
                <li key={i} className="rounded-md border p-3">
                  <div className="mb-2 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <span className="flex-1 truncate text-sm font-medium">{r.file.name}</span>
                    <span className="text-xs text-muted-foreground">{formatSize(r.file.size)}</span>
                    <button onClick={() => setRows((prev) => prev.filter((_, j) => j !== i))} className="rounded-md p-1 text-destructive hover:bg-destructive/10"><X className="h-4 w-4" /></button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                    <input value={r.titre} onChange={(e) => setRows((prev) => prev.map((x, j) => j === i ? { ...x, titre: e.target.value } : x))} placeholder="Titre" className="rounded-md border bg-background px-3 py-1.5 text-sm" />
                    <select value={r.typeId} onChange={(e) => setRows((prev) => prev.map((x, j) => j === i ? { ...x, typeId: e.target.value } : x))} className="rounded-md border bg-background px-3 py-1.5 text-sm">
                      <option value="">— Type —</option>
                      {types.map((t) => <option key={t.id} value={t.id}>{t.libelle}</option>)}
                    </select>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <footer className="flex justify-end gap-2 border-t px-4 py-3">
          <button onClick={onClose} className="rounded-md px-3 py-2 text-sm hover:bg-accent">Annuler</button>
          <button onClick={submit} disabled={busy || rows.length === 0} className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
            {busy ? "Envoi…" : `Ajouter ${rows.length || ""}`}
          </button>
        </footer>
      </div>
    </div>
  );
}

function EditDocumentDialog({ doc, types, onClose, onSaved, onTypeAdded }: {
  doc: Doc; types: DocType[]; onClose: () => void; onSaved: () => void; onTypeAdded: (t: DocType) => void;
}) {
  const [titre, setTitre] = useState(doc.titre ?? "");
  const [description, setDescription] = useState(doc.description ?? "");
  const initialType = types.find((t) => t.libelle === doc.type);
  const [typeId, setTypeId] = useState(initialType?.id ?? "");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const t = types.find((x) => x.id === typeId);
      const patch: any = { titre: titre || null, description: description || null };
      if (t) { patch.type = t.libelle; patch.categorie = t.categorie; }
      const { error } = await (supabase.from("patient_documents") as any).update(patch).eq("id", doc.id);
      if (error) throw error;
      toast.success("Document modifié");
      onSaved();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-xl border bg-card shadow-xl">
        <header className="flex items-center justify-between border-b px-4 py-3">
          <h3 className="text-base font-semibold">Modifier le document</h3>
          <button onClick={onClose} className="rounded-md p-1 hover:bg-accent"><X className="h-4 w-4" /></button>
        </header>
        <div className="space-y-4 p-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Type</label>
            <TypeSelector types={types} value={typeId} onChange={setTypeId} onTypeAdded={onTypeAdded} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Titre</label>
            <input value={titre} onChange={(e) => setTitre(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">Description</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </div>
        </div>
        <footer className="flex justify-end gap-2 border-t px-4 py-3">
          <button onClick={onClose} className="rounded-md px-3 py-2 text-sm hover:bg-accent">Annuler</button>
          <button onClick={save} disabled={busy} className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
            {busy ? "Enregistrement…" : "Enregistrer"}
          </button>
        </footer>
      </div>
    </div>
  );
}
