import { useState } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DestinatairesPicker, SELECTION_VIDE, type SelectionDestinataires } from "@/components/echanges/DestinatairesPicker";
import { PiecesJointesInput } from "@/components/echanges/PiecesJointesInput";
import { resoudreDestinataires, type Contact } from "@/lib/echanges";
import { envoyerMessage } from "@/lib/echanges-api";

export function NouveauMessageDialog({ open, onOpenChange, contacts, moi, onSent }: {
  open: boolean; onOpenChange: (o: boolean) => void; contacts: Contact[]; moi: string; onSent: (id: string) => void;
}) {
  const [sel, setSel] = useState<SelectionDestinataires>(SELECTION_VIDE);
  const [sujet, setSujet] = useState("");
  const [corps, setCorps] = useState("");
  const [fichiers, setFichiers] = useState<File[]>([]);
  const [envoi, setEnvoi] = useState<string | null>(null);
  const ids = resoudreDestinataires(contacts, sel, moi);

  const reinitialiser = () => { setSel(SELECTION_VIDE); setSujet(""); setCorps(""); setFichiers([]); };

  const envoyer = async () => {
    if (sel.tous && !window.confirm(`Envoyer ce message à tous les utilisateurs (${ids.length}) ?`)) return;
    setEnvoi("Envoi du message…");
    try {
      const id = await envoyerMessage({ auteurId: moi, destinataires: ids, sujet, corps, fichiers, onProgress: setEnvoi });
      toast.success(`Message envoyé à ${ids.length} destinataire${ids.length > 1 ? "s" : ""}`);
      reinitialiser();
      onOpenChange(false);
      onSent(id);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Envoi impossible");
    } finally {
      setEnvoi(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !envoi && onOpenChange(o)}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Nouveau message</DialogTitle>
          <DialogDescription>Choisissez les destinataires : tous, un ou plusieurs postes, ou des personnes.</DialogDescription>
        </DialogHeader>
        <DestinatairesPicker contacts={contacts} moi={moi} value={sel} onChange={setSel} />
        <div className="space-y-3 border-t pt-3">
          <Input placeholder="Objet (facultatif)" maxLength={200} value={sujet} onChange={(e) => setSujet(e.target.value)} />
          <Textarea placeholder="Votre message…" rows={6} maxLength={20000} value={corps} onChange={(e) => setCorps(e.target.value)} />
          <PiecesJointesInput fichiers={fichiers} onChange={setFichiers} disabled={!!envoi} />
        </div>
        <DialogFooter className="items-center gap-2">
          {envoi && <span className="mr-auto text-sm text-muted-foreground">{envoi}</span>}
          <Button variant="ghost" disabled={!!envoi} onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button disabled={!!envoi || ids.length === 0 || (!corps.trim() && fichiers.length === 0)} onClick={() => void envoyer()}>
            <Send className="h-4 w-4" />Envoyer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
