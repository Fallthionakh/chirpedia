import { useRouter, useNavigate } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

type Props = {
  /** Route to navigate to when there is no previous history (direct URL access). */
  fallback: string;
  /** Visual style: icon-only square (default) or pill with label. */
  variant?: "icon" | "pill";
  label?: string;
  className?: string;
};

/**
 * Bouton « Retour » : revient à la page précédente du navigateur,
 * sinon retombe sur la route `fallback` si l'utilisateur a ouvert l'URL directement.
 */
export function BackButton({ fallback, variant = "icon", label = "Retour", className }: Props) {
  const router = useRouter();
  const navigate = useNavigate();

  const onClick = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.history.back();
    } else {
      navigate({ to: fallback });
    }
  };

  if (variant === "pill") {
    return (
      <button
        type="button"
        onClick={onClick}
        className={className ?? "mt-1 inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-xs hover:bg-accent"}
      >
        <ArrowLeft className="h-3.5 w-3.5" /> {label}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={className ?? "inline-flex h-9 w-9 items-center justify-center rounded-md border bg-card hover:bg-accent"}
    >
      <ArrowLeft className="h-4 w-4" />
    </button>
  );
}
