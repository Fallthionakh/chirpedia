// Documents joints à l'exéat (tout format) : enregistrés dans les documents du patient (bucket patient-documents),
// type « Document de sortie », repérés par une description propre au séjour. Aucune table supplémentaire.
import { useCallback, useEffect, useState } from "react";
import { Eye, FileText, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/medical";

export const EXEAT_DOC_TYPE = "Document de sortie";
export const EXEAT_DOC_BUCKET = "patient-documents";
export const EXEAT_DOC_MAX = 50 * 1024 * 1024;

/** Description qui rattache un document au séjour (lisible dans l'onglet Documents du patient). */
export function exeatDocMarker(hospitalisationId: string, dateEntree: string): string {
  return `Exéat — séjour du ${formatDate(dateEntree)} (réf. ${hospitalisationId.slice(0, 8)})`;
}

function taille(n: number | null | undefined) {
  if (!n) return "";
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} Ko`;
  return `${(n / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}

/** Envoie les fichiers dans les documents du patient ; renvoie les noms des fichiers en échec. */
export async function uploadExeatDocuments(patientId: string, marker: string, files: File[]): Promise<string[]> {
  if (!files.length) return [];
  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id ?? null;
  const echecs: string[] = [];
  for (const file of files) {
    const safeName = file.name.replace(/[^\w.-]+/g, "_");
    const path = `${patientId}/${crypto.randomUUID()}-${safeName}`;
    const up = await supabase.storage.from(EXEAT_DOC_BUCKET).upload(path, file, { contentType: file.type || undefined });
    if (up.error) { echecs.push(file.name); continue; }
    const ins = await supabase.from("patient_documents").insert({
      patient_id: patientId, type: EXEAT_DOC_TYPE, categorie: "document",
      titre: file.name.replace(/\.[^.]+$/, "") || file.name, description: marker,
      storage_path: path, mime_type: file.type || null, taille: file.size, created_by: uid,
    } as never);
    if (ins.error) {
      await supabase.storage.from(EXEAT_DOC_BUCKET).remove([path]);
      echecs.push(file.name);
    }
  }
  return echecs;
}

type DocExistant = { id: string; titre: string | null; storage_path: string; taille: number | null };

/** Bloc « Documents de sortie » du formulaire d'exéat : documents déjà joints + fichiers à joindre à la validation. */
export function ExeatDocuments({ open, patientId, marker, files, onFilesChange }: {
  open: boolean; patientId: string; marker: string; files: File[]; onFilesChange: (f: File[]) => void;
}) {
  const [existants, setExistants] = useState<DocExistant[]>([]);

  const charger = useCallback(async () => {
    const { data, error } = await supabase.from("patient_documents")
      .select("id,titre,storage_path,taille")
      .eq("patient_id", patientId).eq("type", EXEAT_DOC_TYPE).eq("description", marker)
      .is("deleted_at", null).order("created_at");
    if (!error) setExistants((data ?? []) as DocExistant[]);
  }, [patientId, marker]);
  useEffect(() => { if (open) void charger(); }, [open, charger]);

  const ajouter = (list: FileList | null) => {
    if (!list?.length) return;
    const ok: File[] = [];
    for (const f of Array.from(list)) {
      if (f.size > EXEAT_DOC_MAX) toast.error(`« ${f.name} » dépasse 50 Mo`);
      else ok.push(f);
    }
    onFilesChange([...files, ...ok]);
  };

  const voir = async (d: DocExistant) => {
    const { data, error } = await supabase.storage.from(EXEAT_DOC_BUCKET).createSignedUrl(d.storage_path, 600);
    if (error || !data) return toast.error("Document inaccessible");
    window.open(data.signedUrl, "_blank", "noopener");
  };

  return (
    <div className="rounded-md border p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">Documents de sortie ({existants.length + files.length})</span>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent">
          <Paperclip className="h-4 w-4" />Joindre un document
          <input type="file" multiple className="hidden" onChange={(e) => { ajouter(e.target.files); e.currentTarget.value = ""; }} />
        </label>
      </div>
      {existants.length === 0 && files.length === 0 ? (
        <p className="text-xs italic text-muted-foreground">Aucun document joint. Tous formats acceptés (PDF, Word, Excel, photos…), 50 Mo max par fichier.</p>
      ) : (
        <ul className="space-y-1.5">
          {existants.map((d) => (
            <li key={d.id} className="flex items-center gap-2 rounded bg-secondary/50 px-3 py-2 text-xs">
              <FileText className="h-4 w-4 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate font-medium" title={d.titre ?? ""}>{d.titre}</span>
              <span className="text-muted-foreground">{taille(d.taille)}</span>
              <button type="button" onClick={() => void voir(d)} className="text-primary hover:underline" aria-label={`Visionner ${d.titre ?? "le document"}`}><Eye className="h-4 w-4" /></button>
            </li>
          ))}
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-2 rounded border border-dashed px-3 py-2 text-xs">
              <Paperclip className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate" title={f.name}>{f.name}</span>
              <span className="text-muted-foreground">{taille(f.size)} · joint à la validation</span>
              <button type="button" onClick={() => onFilesChange(files.filter((_, j) => j !== i))} className="text-destructive" aria-label={`Retirer ${f.name}`}><X className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
