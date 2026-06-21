import { useState, useEffect, createContext, useContext, useCallback, type ReactNode } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

type AskOpts = { label?: string; onDone?: () => void };
type Ctx = (table: string, id: string, opts?: AskOpts) => void;

const DeleteCtx = createContext<Ctx | null>(null);

export function DeleteReasonDialog({
  open, onClose, table, id, label, onDone,
}: {
  open: boolean;
  onClose: () => void;
  table: string;
  id: string | null;
  label?: string;
  onDone?: () => void;
}) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (open) setReason(""); }, [open]);

  const confirmDelete = async () => {
    if (!id) return;
    if (!reason.trim()) return toast.error("Veuillez renseigner un motif");
    setSaving(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const q: any = supabase.from(table as never);
      const { error } = await q.update({
        deleted_at: new Date().toISOString(),
        deletion_reason: reason.trim(),
        deleted_by: u.user?.id ?? null,
      }).eq("id", id);
      if (error) throw error;
      toast.success("Enregistrement marqué supprimé");
      onDone?.();
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur lors de la suppression");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <Trash2 className="h-5 w-5" /> Confirmer la suppression
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          {label && <div className="rounded-md bg-secondary/50 px-3 py-2"><b>Élément :</b> {label}</div>}
          <p className="text-muted-foreground">
            L'enregistrement sera conservé pour traçabilité mais marqué comme supprimé.
            Les actions (voir, imprimer, télécharger, modifier) seront désactivées.
          </p>
          <label className="block">
            <span className="mb-1 block text-xs font-medium">Motif de la suppression *</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              autoFocus
              placeholder="Expliquez la raison…"
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            />
          </label>
        </div>
        <DialogFooter>
          <button onClick={onClose} disabled={saving} className="rounded-md border px-4 py-2 text-sm">Annuler</button>
          <button
            onClick={confirmDelete}
            disabled={saving || !reason.trim()}
            className="inline-flex items-center gap-2 rounded-md bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground hover:bg-destructive/90 disabled:opacity-60"
          >
            <Trash2 className="h-4 w-4" /> {saving ? "Suppression…" : "Confirmer"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SoftDeleteProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; table: string; id: string | null; label?: string; onDone?: () => void }>({
    open: false, table: "", id: null,
  });
  const ask = useCallback<Ctx>((table, id, opts) => {
    setState({ open: true, table, id, label: opts?.label, onDone: opts?.onDone });
  }, []);
  const close = () => setState((s) => ({ ...s, open: false }));
  return (
    <DeleteCtx.Provider value={ask}>
      {children}
      <DeleteReasonDialog
        open={state.open}
        onClose={close}
        table={state.table}
        id={state.id}
        label={state.label}
        onDone={state.onDone}
      />
    </DeleteCtx.Provider>
  );
}

export function useSoftDeleteCtx(): Ctx {
  const ctx = useContext(DeleteCtx);
  if (!ctx) throw new Error("useSoftDeleteCtx must be used within <SoftDeleteProvider>");
  return ctx;
}

/**
 * Local hook for pages that mount the dialog themselves (no provider).
 * Returns { ask, dialog } — render {dialog} once in the component tree.
 */
export function useSoftDelete() {
  const [state, setState] = useState<{ open: boolean; table: string; id: string | null; label?: string; onDone?: () => void }>({
    open: false, table: "", id: null,
  });
  const ask: Ctx = (table, id, opts) =>
    setState({ open: true, table, id, label: opts?.label, onDone: opts?.onDone });
  const close = () => setState((s) => ({ ...s, open: false }));
  const dialog = (
    <DeleteReasonDialog
      open={state.open}
      onClose={close}
      table={state.table}
      id={state.id}
      label={state.label}
      onDone={state.onDone}
    />
  );
  return { ask, dialog };
}
