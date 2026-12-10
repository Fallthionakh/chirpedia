import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Stethoscope, Eye, EyeOff, Mail, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";


export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [
    { title: "Connexion — CHIRPED" },
    { name: "description", content: "Connectez-vous à votre espace soignant CHIRPED ou recevez un lien pour choisir un nouveau mot de passe." },
    { property: "og:title", content: "Connexion — CHIRPED" },
    { property: "og:description", content: "Accès à votre espace soignant et récupération du mot de passe par e-mail." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  validateSearch: (s: Record<string, unknown>): { next?: string } => ({
    next: typeof s.next === "string" && s.next.startsWith("/") && !s.next.startsWith("//") ? s.next : undefined,
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const { next } = Route.useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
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
        <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-lg sm:max-w-sm" onOpenAutoFocus={(event) => event.preventDefault()}>
          <DialogHeader className="gap-2 text-left">
            <DialogTitle className="pr-6 leading-snug">Mot de passe oublié ?</DialogTitle>
            <DialogDescription className="leading-relaxed">
              Recevez un lien par e-mail et choisissez vous-même votre nouveau mot de passe.
            </DialogDescription>
          </DialogHeader>
          {recoverySent ? (
            <div className="space-y-4">
              <div role="status" className="flex gap-3 rounded-lg bg-success/10 p-4 text-sm leading-relaxed">
                <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
                <p>Si cette adresse correspond à un compte, le lien vient d’être envoyé. Regardez aussi vos courriers indésirables.</p>
              </div>
              <Button type="button" className="h-11 w-full" onClick={() => setForgotOpen(false)}>Fermer</Button>
              <button type="button" className="block w-full text-center text-sm font-medium text-primary hover:underline" onClick={() => setRecoverySent(false)}>
                Renvoyer le lien
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); void sendRecoveryEmail(); }} className="space-y-4">
              <Field label="Adresse e-mail de votre compte" type="email" value={forgotEmail} onChange={setForgotEmail} autoComplete="email" required />
              <Button type="submit" className="h-11 w-full" disabled={recoverySending}>
                <Mail className="mr-2 h-4 w-4 shrink-0" />
                {recoverySending ? "Envoi du lien…" : "Recevoir le lien"}
              </Button>
              <ol className="space-y-2 text-sm text-muted-foreground">
                {["Ouvrez l’e-mail reçu.", "Choisissez votre nouveau mot de passe.", "Connectez-vous : il est actif tout de suite."].map((step, n) => (
                  <li key={step} className="flex items-center gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{n + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
            </form>
          )}
        </DialogContent>
      </Dialog>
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
