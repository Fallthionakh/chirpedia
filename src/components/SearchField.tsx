import { useEffect, useState, type KeyboardEvent } from "react";
import { Search, X } from "lucide-react";

// Champ de recherche à validation explicite : la valeur remontée via
// `onSubmit` n'est mise à jour qu'à l'Entrée, au blur, au clic sur la loupe
// ou lors de l'effacement. La saisie clavier reste locale — aucune requête
// ne se déclenche caractère par caractère.
export function SearchField({
  value,
  onSubmit,
  placeholder,
  className = "w-full rounded-md border bg-card py-2.5 pl-9 pr-9 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring",
  containerClassName = "relative",
  autoFocus,
}: {
  value: string;
  onSubmit: (v: string) => void;
  placeholder?: string;
  className?: string;
  containerClassName?: string;
  autoFocus?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);

  const submit = () => {
    const v = draft.trim();
    if (v !== value) onSubmit(v);
  };
  const clear = () => {
    setDraft("");
    if (value !== "") onSubmit("");
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { e.preventDefault(); submit(); }
    else if (e.key === "Escape") { e.preventDefault(); clear(); }
  };

  return (
    <div className={containerClassName}>
      <button
        type="button"
        onClick={submit}
        aria-label="Lancer la recherche"
        className="absolute left-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
      >
        <Search className="h-4 w-4" />
      </button>
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={submit}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className={className}
      />
      {draft && (
        <button
          type="button"
          onClick={clear}
          aria-label="Effacer la recherche"
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
