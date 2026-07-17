import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { FileText, Image as ImageIcon, Download, Trash2, Plus, X, Upload, FlaskConical, Scan, FileImage, FolderOpen } from "lucide-react";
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

  const openFile = async (path: string) => {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60 * 10);
    if (error || !data) return toast.error("Impossible d'ouvrir le document");
    window.open(data.signedUrl, "_blank");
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
            <Plus className="h-4 w-4" /> Ajouter un document
          </button>
        )}
      </div>

      {loading ? (
        <div className="text-center py-8 text-sm text-muted-foreground">Chargement…</div>
      ) : docs.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          Aucun document. Cliquez sur « Ajouter un document » pour téléverser un PDF ou une photo.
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
                        <button onClick={() => openFile(d.storage_path)} className="block truncate text-left text-sm font-medium hover:underline">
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
                        <button onClick={() => downloadFile(d.storage_path, d.titre || "document")} className="rounded-md p-2 hover:bg-accent" title="Télécharger">
                          <Download className="h-4 w-4" />
                        </button>
                        {!isSecretaire && (
                          <button onClick={() => del(d)} className="rounded-md p-2 text-destructive hover:bg-destructive/10" title="Supprimer">
                            <Trash2 className="h-4 w-4" />
                          </button>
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
    </div>
  );
}

function AddDocumentDialog({ patientId, types, onClose, onAdded, onTypeAdded }: {
  patientId: string; types: DocType[]; onClose: () => void; onAdded: () => void; onTypeAdded: (t: DocType) => void;
}) {
  const [typeId, setTypeId] = useState<string>("");
  const [titre, setTitre] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [addingType, setAddingType] = useState(false);
  const [newTypeLibelle, setNewTypeLibelle] = useState("");
  const [newTypeCat, setNewTypeCat] = useState<Categorie>("document");

  const submit = async () => {
    const t = types.find((x) => x.id === typeId);
    if (!t) return toast.error("Choisir un type");
    if (!file) return toast.error("Choisir un fichier");
    setBusy(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      const safeName = file.name.replace(/[^\w.\-]+/g, "_");
      const path = `${patientId}/${crypto.randomUUID()}-${safeName}`;
      const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined });
      if (upErr) throw upErr;
      const { error: insErr } = await (supabase.from("patient_documents") as any).insert({
        patient_id: patientId,
        type: t.libelle,
        categorie: t.categorie,
        titre: titre || file.name,
        description: description || null,
        storage_path: path,
        mime_type: file.type || null,
        taille: file.size,
        created_by: uid,
      });
      if (insErr) throw insErr;
      toast.success("Document ajouté");
      onAdded();
    } catch (e) {
      toast.error("Erreur", { description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const addType = async () => {
    const libelle = newTypeLibelle.trim();
    if (!libelle) return;
    const { data, error } = await (supabase.from("patient_document_types") as any)
      .insert({ libelle, categorie: newTypeCat }).select().single();
    if (error) return toast.error("Type déjà existant ou invalide");
    onTypeAdded(data as DocType);
    setTypeId((data as DocType).id);
    setAddingType(false);
    setNewTypeLibelle("");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-xl border bg-card shadow-xl">
        <header className="flex items-center justify-between border-b px-4 py-3">
          <h3 className="text-base font-semibold">Ajouter un document</h3>
          <button onClick={onClose} className="rounded-md p-1 hover:bg-accent"><X className="h-4 w-4" /></button>
        </header>
        <div className="space-y-4 p-4">
          <div>
            <label className="mb-1 block text-sm font-medium">Type *</label>
            {!addingType ? (
              <div className="flex gap-2">
                <select value={typeId} onChange={(e) => setTypeId(e.target.value)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                  <option value="">— Choisir —</option>
                  {types.map((t) => <option key={t.id} value={t.id}>{t.libelle} ({CAT_META[t.categorie].label})</option>)}
                </select>
                <button onClick={() => setAddingType(true)} className="inline-flex items-center gap-1 rounded-md border px-2 text-sm hover:bg-accent" title="Ajouter un type">
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="space-y-2 rounded-md border bg-muted/40 p-3">
                <input value={newTypeLibelle} onChange={(e) => setNewTypeLibelle(e.target.value)} placeholder="Libellé du type" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
                <select value={newTypeCat} onChange={(e) => setNewTypeCat(e.target.value as Categorie)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
                  <option value="imagerie">Imagerie</option>
                  <option value="laboratoire">Laboratoire</option>
                  <option value="document">Document</option>
                  <option value="image">Image</option>
                </select>
                <div className="flex justify-end gap-2">
                  <button onClick={() => { setAddingType(false); setNewTypeLibelle(""); }} className="rounded-md px-3 py-1.5 text-sm hover:bg-accent">Annuler</button>
                  <button onClick={addType} className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:bg-primary/90">Ajouter le type</button>
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Titre</label>
            <input value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="ex. Bilan biologique 12/06" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Description</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Fichier * (PDF ou image)</label>
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed bg-background px-3 py-4 text-sm hover:bg-accent">
              <Upload className="h-4 w-4" />
              {file ? <span className="truncate">{file.name} · {formatSize(file.size)}</span> : <span className="text-muted-foreground">Cliquer pour choisir un fichier</span>}
              <input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="hidden" />
            </label>
          </div>
        </div>
        <footer className="flex justify-end gap-2 border-t px-4 py-3">
          <button onClick={onClose} className="rounded-md px-3 py-2 text-sm hover:bg-accent">Annuler</button>
          <button onClick={submit} disabled={busy || !typeId || !file} className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
            {busy ? "Envoi…" : "Ajouter"}
          </button>
        </footer>
      </div>
    </div>
  );
}
