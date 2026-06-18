import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Stethoscope, Eye, EyeOff, LogIn, UserPlus } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Connexion — CHIRPED" }] }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled && data.session) navigate({ to: "/dashboard", replace: true });
    });
    return () => { cancelled = true; };
  }, [navigate]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "signup" && password !== confirmPassword) {
      toast.error("Les mots de passe ne correspondent pas");
      return;
    }
    setLoading(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { prenom, nom },
          },
        });
        if (error) throw error;
        toast.success("Compte créé. Connectez-vous après confirmation si elle est demandée.");
        setMode("login");
        setPassword("");
        setConfirmPassword("");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("Connexion réussie");
        navigate({ to: "/dashboard", replace: true });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Une erreur est survenue";
      toast.error(message);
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
          <div className="mb-5 grid grid-cols-2 gap-2 rounded-md bg-muted p-1">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition ${mode === "login" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              <LogIn className="h-4 w-4" /> Connexion
            </button>
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition ${mode === "signup" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              <UserPlus className="h-4 w-4" /> Créer un compte
            </button>
          </div>
          <h1 className="text-xl font-semibold">{mode === "login" ? "Connexion" : "Créer un compte"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "login" ? "Accédez à votre espace soignant." : "Créez un accès pour utiliser l'espace soignant."}
          </p>
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            {mode === "signup" && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Prénom" value={prenom} onChange={setPrenom} required />
                <Field label="Nom" value={nom} onChange={setNom} required />
              </div>
            )}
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
            {mode === "signup" && <Field label="Confirmer le mot de passe" type="password" value={confirmPassword} onChange={setConfirmPassword} required minLength={6} />}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
            >
              {loading ? "Chargement…" : mode === "login" ? "Se connecter" : "Créer le compte"}
            </button>
          </form>
          <button type="button" onClick={() => setMode(mode === "login" ? "signup" : "login")} className="mt-5 w-full text-center text-xs text-muted-foreground hover:text-foreground">
            {mode === "login" ? "Besoin d'un compte ? Créer un compte" : "Déjà un compte ? Se connecter"}
          </button>
        </div>
      </div>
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
