import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Stethoscope, Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";


export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [
    { title: "Connexion — CHIRPED" },
    { name: "description", content: "Connectez-vous à votre espace soignant CHIRPED ou demandez un nouveau mot de passe." },
    { property: "og:title", content: "Connexion — CHIRPED" },
    { property: "og:description", content: "Accès à votre espace soignant et demande de renouvellement du mot de passe." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  validateSearch: (s: Record<string, unknown>): { next?: string } => ({
    next: typeof s.next === "string" && s.next.startsWith("/") && !s.next.startsWith("//") ? s.next : undefined,
  }),
  component: AuthPage,
});

const CONFIRM_MESSAGE =
  "Votre nouveau mot de passe a été transmis à l'administrateur. Il sera actif dès son approbation ; l'ancien sera alors supprimé. Pour toute information, veuillez vous rapprocher de Dr DANIEL. Merci";

function AuthPage() {
  const navigate = useNavigate();
  const { next } = Route.useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSending, setForgotSending] = useState(false);
  const [newPwd, setNewPwd] = useState("");
  const [newPwd2, setNewPwd2] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [recoverySending, setRecoverySending] = useState(false);
  const [recoverySent, setRecoverySent] = useState(false);

  const sendRecoveryEmail = async () => {
    const address = forgotEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      toast.error("Saisissez l’adresse e-mail de votre compte.");
      return;
    }
    setRecoverySending(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(address, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setRecoverySent(true);
    } catch {
      toast.error("Le lien n’a pas pu être envoyé. Réessayez dans quelques minutes.");
    } finally {
      setRecoverySending(false);
    }
  };

  const submitForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd.length < 8) { toast.error("Le mot de passe doit contenir au moins 8 caractères."); return; }
    if (newPwd !== newPwd2) { toast.error("Les deux mots de passe ne correspondent pas."); return; }
    setForgotSending(true);
    try {
      await fetch("/api/public/password-reset-request", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: forgotEmail.trim(), password: newPwd }),
      });
    } catch {
      /* message identique quoi qu'il arrive */
    } finally {
      setForgotSending(false);
      setForgotOpen(false);
      setNewPwd(""); setNewPwd2("");
      setConfirmOpen(true);
    }
  };


  const goNext = () => {
    if (next) {
      window.location.href = next;
    } else {
      navigate({ to: "/dashboard", replace: true });
    }
  };

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled && data.session) {
        if (next) window.location.href = next;
        else navigate({ to: "/dashboard", replace: true });
      }
    });
    return () => { cancelled = true; };
  }, [navigate, next]);

  const toFrError = (message: string) => {
    if (message.toLowerCase().includes("invalid login credentials")) return "Email ou mot de passe incorrect.";
    if (message.toLowerCase().includes("email not confirmed")) return "L'adresse email n'est pas encore confirmée.";
    if (message.toLowerCase().includes("user banned")) return "Ce compte est suspendu.";
    return message;
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const normalizedEmail = email.trim().toLowerCase();
    try {
      let { error, data: loginData } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
      if (error && password.trim() !== password) {
        ({ error, data: loginData } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password: password.trim() }));
      }
      if (error) throw error;
      // Attendre explicitement que la session soit reconnue avant d'ouvrir une page protégée
      if (!loginData.session) {
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData.session) throw new Error("Session non établie");
      }
      toast.success("Connexion réussie");
      goNext();
    } catch (err: unknown) {
      const raw = err instanceof Error ? err.message : "Une erreur est survenue";
      toast.error(toFrError(raw));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-secondary via-background to-accent/30 px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Stethoscope className="h-6 w-6" />
          </div>
          <div>
            <div className="font-semibold leading-tight">CHIRPED</div>
            <div className="text-xs text-muted-foreground">Chirurgie Pédiatrique</div>
          </div>
        </Link>
        <div className="rounded-xl border bg-card p-6 shadow-sm">
          <h1 className="text-xl font-semibold">Connexion</h1>
          <p className="mt-1 text-sm text-muted-foreground">Accédez à votre espace soignant.</p>
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <Field label="Email" type="email" value={email} onChange={setEmail} required />
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-foreground">Mot de passe</span>
              <div className="relative">
                <input
                  type={showPwd ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  className="w-full rounded-md border bg-background px-3 py-2 pr-10 text-sm outline-none ring-ring focus:border-ring focus:ring-2"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((s) => !s)}
                  aria-label={showPwd ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  className="absolute inset-y-0 right-2 flex items-center text-muted-foreground hover:text-foreground"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setForgotEmail(email);
                  setRecoverySent(false);
                  setForgotOpen(true);
                }}
                className="text-sm font-medium text-primary hover:underline"
              >
                Mot de passe oublié ?
              </button>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
            >
              {loading ? "Chargement…" : "Se connecter"}
            </button>
          </form>
        </div>
      </div>

      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-lg sm:max-w-md" onOpenAutoFocus={(event) => event.preventDefault()}>
          <DialogHeader className="gap-2 text-left">
            <DialogTitle className="pr-6 leading-snug">Créer un nouveau mot de passe</DialogTitle>
            <DialogDescription className="text-justify leading-relaxed">
              Saisissez l’adresse e-mail utilisée lors de la création de votre compte, puis choisissez et confirmez votre nouveau mot de passe.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 border-b pb-4">
            <p className="text-justify text-sm leading-relaxed text-muted-foreground">Vous ne pouvez plus vous connecter, même en tant qu’administrateur ? Recevez un lien personnel par e-mail pour choisir un nouveau mot de passe sans attendre une approbation.</p>
            <Field label="Adresse e-mail pour le lien" type="email" value={forgotEmail} onChange={setForgotEmail} autoComplete="off" />
            <Button type="button" variant="outline" className="h-auto min-h-11 w-full whitespace-normal" disabled={recoverySending || forgotSending} onClick={sendRecoveryEmail}>
              <Mail className="mr-2 h-4 w-4 shrink-0" />
              {recoverySending ? "Envoi du lien…" : "Recevoir un lien de réinitialisation"}
            </Button>
            {recoverySent && <p role="status" className="text-justify text-sm leading-relaxed text-success">Si cette adresse correspond à un compte, un lien de réinitialisation vous sera envoyé. Consultez votre boîte de réception et les courriers indésirables.</p>}
          </div>
          <form onSubmit={submitForgot} autoComplete="off" className="space-y-4">
            <p className="text-sm font-medium">Ou soumettre un mot de passe à approbation</p>
            <Field label="Adresse e-mail du compte" type="email" value={forgotEmail} onChange={setForgotEmail} autoComplete="off" required />
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-foreground">Nouveau mot de passe</span>
              <div className="relative">
                <input type={showNew ? "text" : "password"} value={newPwd} onChange={(e) => setNewPwd(e.target.value)} required minLength={8} autoComplete="new-password" autoCapitalize="none"
                  className="w-full rounded-md border bg-background px-3 py-2 pr-10 text-sm outline-none ring-ring focus:border-ring focus:ring-2" />
                <Button variant="ghost" size="icon" type="button" onClick={() => setShowNew((v) => !v)} aria-label={showNew ? "Masquer le mot de passe" : "Afficher le mot de passe"} className="absolute right-1 top-0.5 text-muted-foreground">
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-foreground">Confirmer le mot de passe</span>
              <input type={showNew ? "text" : "password"} value={newPwd2} onChange={(e) => setNewPwd2(e.target.value)} required minLength={8} autoComplete="new-password" autoCapitalize="none"
                className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none ring-ring focus:border-ring focus:ring-2" />
              {newPwd2 && (
                <span className={`mt-1 block text-xs font-medium ${newPwd === newPwd2 ? "text-success" : "text-destructive"}`}>
                  {newPwd === newPwd2 ? "Les mots de passe correspondent" : "Les mots de passe ne correspondent pas"}
                </span>
              )}
            </label>
            <div className="rounded-md border border-border bg-muted/50 p-4 text-sm leading-relaxed">
              <div className="mb-2 flex items-center gap-2 font-semibold text-foreground">
                <LockKeyhole className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                Votre mot de passe est confidentiel
              </div>
              <p className="text-justify text-foreground">Veuillez noter et conserver ce mot de passe dans un endroit sûr. Il est personnel et strictement confidentiel : ne le communiquez à personne.</p>
              <p className="mt-2 text-justify text-muted-foreground">Après approbation de votre demande, ce nouveau mot de passe remplacera l’ancien.</p>
            </div>
            <Button
              type="submit"
              disabled={forgotSending}
              className="h-11 w-full"
            >
              {forgotSending ? "Envoi…" : "Créer le mot de passe"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Demande envoyée</AlertDialogTitle>
            <AlertDialogDescription className="text-justify leading-relaxed">{CONFIRM_MESSAGE}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setConfirmOpen(false)}>OK</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}


function Field({ label, value, onChange, type = "text", required, minLength, autoComplete }: { label: string; value: string; onChange: (v: string) => void; type?: string; required?: boolean; minLength?: number; autoComplete?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-foreground">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        autoCapitalize="none"
        spellCheck={false}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none ring-ring focus:border-ring focus:ring-2"
      />
    </label>
  );
}
