import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound, Copy, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { listPasswordResetRequests, resolvePasswordResetRequest } from "@/lib/password-resets.functions";

export function elapsedSince(iso: string, now = Date.now()) {
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return "à l'instant";
  if (m < 60) return `il y a ${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `il y a ${h} h ${String(m % 60).padStart(2, "0")}`;
  const d = Math.floor(h / 24);
  return `il y a ${d} j ${h % 24} h`;
}

function genPassword() {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%";
  const a = new Uint32Array(12);
  crypto.getRandomValues(a);
  return Array.from(a, (n) => chars[n % chars.length]).join("");
}

export function PasswordResetAlerts({ userId, variant = "banner" }: { userId: string | undefined; variant?: "banner" | "card" }) {
  const list = useServerFn(listPasswordResetRequests);
  const resolve = useServerFn(resolvePasswordResetRequest);
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["password-reset-requests", userId],
    queryFn: () => list(),
    enabled: !!userId,
    refetchInterval: 60_000,
    retry: false,
  });
  const [open, setOpen] = useState<null | { id: string; email: string; nom: string | null; proposed: boolean }>(null);
  const [pwd, setPwd] = useState("");
  const [done, setDone] = useState<null | { email: string; pwd: string }>(null);
  const mut = useMutation({
    mutationFn: (v: { requestId: string; password?: string; dismiss?: boolean; approve?: boolean }) => resolve({ data: v }),
    onSuccess: (_, v) => {
      qc.setQueriesData<{ allowed: boolean; requests: { id: string }[] }>({ queryKey: ["password-reset-requests"] }, (cached) => cached ? { ...cached, requests: cached.requests.filter((r) => r.id !== v.requestId) } : cached);
      qc.invalidateQueries({ queryKey: ["password-reset-requests"] });
      if (v.approve) toast.success("Mot de passe de l'agent activé : l'ancien est supprimé.");
      else if (!v.dismiss && open && v.password) setDone({ email: open.email, pwd: v.password });
      else toast.success("Demande classée");
      setOpen(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reqs = data?.allowed ? data.requests : [];
  if (!reqs.length && !done) return null;
  const message = done
    ? `Bonjour, votre mot de passe CHIRPEDIA a été réinitialisé.\nIdentifiant : ${done.email}\nNouveau mot de passe : ${done.pwd}\nMerci de le changer après connexion.`
    : "";

  return (
    <>
      {reqs.length > 0 && (
        <div className={variant === "card" ? "mb-4 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3" : "border-b border-border bg-warning/10 px-3 py-2 sm:px-4 lg:px-8"} translate="no">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <KeyRound className="h-4 w-4 text-warning" />
            <span className="font-semibold">Mot de passe oublié{variant === "card" ? ` (${reqs.length})` : ""} :</span>
            {reqs.map((r) => (
              <button key={r.id} type="button"
                onClick={() => { setOpen(r); setPwd(genPassword()); }}
                className="rounded-full bg-card px-3 py-1 text-xs font-semibold shadow-sm ring-1 ring-border hover:bg-accent">
                {r.nom || r.email} · {new Date(r.created_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })} · <span className="text-warning">{elapsedSince(r.created_at)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Définir un nouveau mot de passe</DialogTitle>
            <DialogDescription>{open?.nom ? `${open.nom} — ` : ""}{open?.email}</DialogDescription>
          </DialogHeader>
          {open?.proposed && (
            <div className="rounded-md bg-success/10 p-3 text-sm">
              <p className="font-medium">L'agent a choisi son propre mot de passe.</p>
              <p className="text-muted-foreground">Approuvez pour l'activer (vous ne le voyez pas), ou définissez-en un autre ci-dessous.</p>
              <Button className="mt-2" disabled={mut.isPending} onClick={() => open && mut.mutate({ requestId: open.id, approve: true })}>Approuver son mot de passe</Button>
            </div>
          )}
          <label className="text-sm font-medium" htmlFor="new-pwd">Ou nouveau mot de passe</label>
          <div className="flex gap-2">
            <Input id="new-pwd" value={pwd} onChange={(e) => setPwd(e.target.value)} />
            <Button type="button" variant="outline" onClick={() => setPwd(genPassword())}><Wand2 className="h-4 w-4" />Générer</Button>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="ghost" disabled={mut.isPending} onClick={() => open && mut.mutate({ requestId: open.id, dismiss: true })}>Classer sans changer</Button>
            <Button disabled={mut.isPending || pwd.length < 8} onClick={() => open && mut.mutate({ requestId: open.id, password: pwd })}>Enregistrer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!done} onOpenChange={(o) => !o && setDone(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mot de passe changé</DialogTitle>
            <DialogDescription>Envoyez ce message à l'agent (WhatsApp, SMS ou email).</DialogDescription>
          </DialogHeader>
          <pre className="whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">{message}</pre>
          <DialogFooter className="gap-2">
            {done && (
              <Button variant="outline" asChild>
                <a href={`mailto:${done.email}?subject=${encodeURIComponent("Nouveau mot de passe CHIRPEDIA")}&body=${encodeURIComponent(message)}`}>Envoyer par email</a>
              </Button>
            )}
            <Button onClick={() => { navigator.clipboard.writeText(message); toast.success("Message copié"); }}><Copy className="h-4 w-4" />Copier</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
