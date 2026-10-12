import { useEffect, useState } from "react";
import { Download, Eye, FileText, Image as ImageIcon, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

const BUCKET = "patient-documents";
type Doc = { id: string; titre: string | null; storage_path: string; mime_type: string | null; taille: number | null; created_at: string; created_by: string | null };

/** Documents et photos joints à une fiche de surveillance anesthésique (rangés aussi dans le dossier patient). */
export function AnestheticMonitoringFiles({ patientId, sourceKey, canWrite, userId }: { patientId: string; sourceKey: string; canWrite: boolean; userId?: string }) {
  const prefix = `${patientId}/anesthesie/${sourceKey.replace(/[^a-zA-Z0-9_-]/g, "_")}/`;
  const [docs, setDocs] = useState<Doc[]>([]);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const { data, error } = await supabase.from("patient_documents").select("id,titre,storage_path,mime_type,taille,created_at,created_by")
      .eq("patient_id", patientId).is("deleted_at", null).like("storage_path", `${prefix}%`).order("created_at", { ascending: false });
    if (error) toast.error(error.message); else setDocs((data ?? []) as Doc[]);
  };
  useEffect(() => { void load(); }, [prefix]); // eslint-disable-line react-hooks/exhaustive-deps

  const upload = async (list: FileList | null) => {
    if (!list?.length || !userId) return;
    setBusy(true);
    let ok = 0;
    for (const file of Array.from(list)) {
      if (file.size > 20 * 1024 * 1024) { toast.error(`${file.name} : fichier trop lourd (20 Mo max)`); continue; }
      const path = `${prefix}${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined });
      if (upErr) { toast.error(`${file.name} : ${upErr.message}`); continue; }
      const isImage = file.type.startsWith("image/");
      const { error } = await supabase.from("patient_documents").insert({
        patient_id: patientId, storage_path: path, titre: file.name, mime_type: file.type || null, taille: file.size,
        type: "Surveillance anesthésique", categorie: isImage ? "image" : "document", created_by: userId,
        description: "Joint à la fiche de surveillance anesthésique",
      });
      if (error) { await supabase.storage.from(BUCKET).remove([path]); toast.error(`${file.name} : ${error.message}`); continue; }
      ok++;
    }
    setBusy(false);
    if (ok) toast.success(`${ok} fichier${ok > 1 ? "s" : ""} ajouté${ok > 1 ? "s" : ""}`);
    void load();
  };

  const url = async (d: Doc, download: boolean) => {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(d.storage_path, 300, download ? { download: d.titre ?? true } : undefined);
    if (error || !data) { toast.error(error?.message ?? "Fichier inaccessible"); return; }
    window.open(data.signedUrl, "_blank");
  };

  const remove = async (d: Doc) => {
    if (!window.confirm(`Retirer « ${d.titre ?? "ce fichier"} » ?`)) return;
    const { error } = await supabase.from("patient_documents").update({ deleted_at: new Date().toISOString(), deleted_by: userId, deletion_reason: "Retiré de la fiche de surveillance" }).eq("id", d.id);
    if (error) toast.error(error.message); else void load();
  };

  return (
    <details open className="border-b pb-4">
      <summary className="cursor-pointer py-2 font-semibold">Documents et photos ({docs.length})</summary>
      {canWrite && (
        <label className={`mt-2 flex cursor-pointer items-center gap-2 rounded-md border border-dashed bg-background px-3 py-3 text-sm hover:bg-accent ${busy ? "pointer-events-none opacity-60" : ""}`}>
          <Upload className="h-4 w-4" />
          <span className="text-muted-foreground">{busy ? "Envoi en cours…" : "Ajouter des photos ou documents (plusieurs possibles)"}</span>
          <input type="file" multiple accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx" capture={undefined} className="hidden" onChange={(e) => { void upload(e.target.files); e.currentTarget.value = ""; }} />
        </label>
      )}
      {docs.length === 0 ? <p className="py-3 text-sm text-muted-foreground">Aucun fichier joint.</p> : (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm">
              {d.mime_type?.startsWith("image/") ? <ImageIcon className="h-4 w-4 shrink-0 text-primary" /> : <FileText className="h-4 w-4 shrink-0 text-primary" />}
              <span className="min-w-0 flex-1 truncate" title={d.titre ?? ""}>{d.titre ?? "Fichier"}</span>
              <Button size="icon" variant="ghost" title="Visionner" aria-label="Visionner" onClick={() => void url(d, false)}><Eye /></Button>
              <Button size="icon" variant="ghost" title="Télécharger" aria-label="Télécharger" onClick={() => void url(d, true)}><Download /></Button>
              {canWrite && d.created_by === userId && <Button size="icon" variant="ghost" title="Retirer" aria-label="Retirer" onClick={() => void remove(d)}><Trash2 /></Button>}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
