import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Stethoscope, Eye, EyeOff } from "lucide-react";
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
  head: () => ({ meta: [{ title: "Connexion — CHIRPED" }] }),
  validateSearch: (s: Record<string, unknown>): { next?: string } => ({
    next: typeof s.next === "string" && s.next.startsWith("/") && !s.next.startsWith("//") ? s.next : undefined,
  }),
  component: AuthPage,
});

const CONFIRM_MESSAGE =
  "Votre demande de réinitialisation a été transmise à l'administrateur dans l'application. Pour toute information, veuillez vous rapprocher de Dr DANIEL. Merci";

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
  const [confirmOpen, setConfirmOpen] = useState(false);

  const submitForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotSending(true);
    try {
      await fetch("/api/public/password-reset-request", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
    } catch {
      /* message identique quoi qu'il arrive */
    } finally {
      setForgotSending(false);
      setForgotOpen(false);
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
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Mot de passe oublié</DialogTitle>
            <DialogDescription>
              Indiquez l'adresse e-mail de votre compte. Une demande de réinitialisation sera
              envoyée à l'administrateur.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitForgot} className="space-y-4">
            <Field label="Email du compte" type="email" value={forgotEmail} onChange={setForgotEmail} required />
            <button
              type="submit"
              disabled={forgotSending}
              className="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
            >
              {forgotSending ? "Envoi…" : "Envoyer la demande"}
            </button>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Demande envoyée</AlertDialogTitle>
            <AlertDialogDescription>{CONFIRM_MESSAGE}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setConfirmOpen(false)}>OK</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}


function Field({ label, value, onChange, type = "text", required, minLength }: { label: string; value: string; onChange: (v: string) => void; type?: string; required?: boolean; minLength?: number }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-foreground">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        minLength={minLength}
        className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none ring-ring focus:border-ring focus:ring-2"
      />
    </label>
  );
}
