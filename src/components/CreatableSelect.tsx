import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Plus, Search } from "lucide-react";
import { findSimilar } from "@/lib/similarity";
import { exactSelectOption, suggestSelectOptions, type SelectOption } from "@/lib/select-options";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type CreatableOption = SelectOption;
type Props = {
  label?: string; value: string; onChange: (value: string) => void;
  options: CreatableOption[]; empty?: string; placeholder?: string;
  onCreate?: (libelle: string) => Promise<string | null>; disabled?: boolean;
  className?: string; id?: string; ariaLabel?: string; ariaLabelledBy?: string;
  required?: boolean; allowEmpty?: boolean;
};

export function CreatableSelect({ label, value, onChange, options, empty = "—", placeholder = "Rechercher…", onCreate, disabled, className, id, ariaLabel, ariaLabelledBy, required, allowEmpty = true }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [createdOptions, setCreatedOptions] = useState<CreatableOption[]>([]);
  const [active, setActive] = useState(-1);
  const [confirm, setConfirm] = useState<CreatableOption | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [inheritedLabel, setInheritedLabel] = useState("");
  useEffect(() => {
    const parent = rootRef.current?.closest("label");
    if (!parent) return;
    const clone = parent.cloneNode(true) as HTMLElement;
    clone.querySelectorAll("button, input, select, textarea").forEach(node => node.remove());
    setInheritedLabel(clone.textContent?.trim() ?? "");
  }, []);
  const generatedId = useId();
  const triggerId = id ?? `${generatedId}-trigger`;
  const listId = `${generatedId}-options`;
  const allOptions = useMemo(() => [...options, ...createdOptions.filter(o => !options.some(p => p.id === o.id))], [options, createdOptions]);
  const selected = allOptions.find(o => o.id === value);
  const filtered = useMemo(() => suggestSelectOptions(allOptions, query), [allOptions, query]);
  const exact = exactSelectOption(allOptions, query);
  const choose = (id: string) => { onChange(id); setOpen(false); setQuery(""); setConfirm(null); };
  const create = async (force = false) => {
    const libelle = query.trim();
    if (!libelle || !onCreate || creating || disabled) return;
    if (exact) { choose(exact.id); return; }
    if (!force) {
      const similar = findSimilar(allOptions.filter(o => !o.disabled), o => o.libelle, libelle);
      if (similar) { setConfirm(similar.item); return; }
    }
    setCreating(true); setError("");
    try {
      const id = await onCreate(libelle);
      if (id) { setCreatedOptions(previous => [...previous.filter(o => o.id !== id), { id, libelle }]); choose(id); }
      else setError("L’ajout n’a pas été enregistré. Réessayez ou choisissez un élément existant.");
    } catch { setError("Impossible d’ajouter ce choix. Vérifiez votre accès et réessayez."); }
    finally { setCreating(false); }
  };

  return <div ref={rootRef} className="min-w-0">
    {label && <label htmlFor={triggerId} className="mb-1.5 block text-sm font-medium">{label}</label>}
    <Popover open={open && !disabled} onOpenChange={next => { if (creating) return; setOpen(next); setQuery(""); setActive(-1); setConfirm(null); setError(""); }}>
      <PopoverTrigger asChild>
        <Button id={triggerId} type="button" variant="outline" role="combobox" aria-expanded={open && !disabled} aria-controls={listId} aria-haspopup="listbox" aria-required={required} aria-label={ariaLabel ?? label ?? (inheritedLabel || undefined)} aria-labelledby={ariaLabelledBy} disabled={disabled}
          className={cn("h-auto min-h-9 w-full min-w-0 justify-between gap-2 whitespace-normal bg-background px-3 py-2 text-left text-sm font-normal", className)}>
          <span className={cn("min-w-0 break-words", !selected && !value && "text-muted-foreground")}>{selected?.libelle ?? (value || empty)}</span><ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-56 max-w-[calc(100vw-1rem)] p-0" onOpenAutoFocus={e => { e.preventDefault(); inputRef.current?.focus(); }}>
        <div className="relative border-b">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <input ref={inputRef} value={query} role="combobox" aria-label={`Rechercher ${label ?? ariaLabel ?? (inheritedLabel || "un choix")}`} aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined} disabled={creating}
            onChange={e => { setQuery(e.target.value); setActive(-1); setConfirm(null); setError(""); }} placeholder={placeholder} className="h-10 w-full rounded-t-md bg-background pl-9 pr-3 text-sm outline-none"
            onKeyDown={e => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault(); const direction = e.key === "ArrowDown" ? 1 : -1;
                let next = active;
                for (let i = 0; i < filtered.length; i++) { next = (next + direction + filtered.length) % filtered.length; if (!filtered[next]?.disabled) break; }
                setActive(next); document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" });
              }
              if (e.key === "Enter") { e.preventDefault(); const option = filtered[active] ?? exact; if (option && !option.disabled) choose(option.id); else if (onCreate && query.trim()) void create(); }
              if (e.key === "Escape") { e.preventDefault(); setOpen(false); }
            }} />
        </div>
        <div id={listId} role="listbox" className="max-h-56 overflow-y-auto p-1">
          {allowEmpty && <Button type="button" variant="ghost" role="option" aria-selected={!value} disabled={creating} onClick={() => choose("")} className="h-auto min-h-9 w-full justify-start whitespace-normal rounded-sm font-normal text-muted-foreground">{empty}</Button>}
          {filtered.map((o, index) => <Button id={`${listId}-${index}`} key={o.id} type="button" variant="ghost" role="option" aria-selected={o.id === value} disabled={o.disabled || creating} onClick={() => choose(o.id)}
            className={cn("h-auto min-h-9 w-full justify-between whitespace-normal rounded-sm text-left font-normal", (index === active || o.id === value) && "bg-accent")}><span className="break-words">{o.libelle}</span>{o.id === value && <Check className="shrink-0 text-primary" />}</Button>)}
          {!filtered.length && <p className="px-3 py-2 text-sm text-muted-foreground">{onCreate && query.trim() ? "Pas encore dans la liste : cliquez sur « Ajouter » ci-dessous." : "Aucun choix correspondant."}</p>}
        </div>
        {onCreate && query.trim() && !exact && <div className="border-t bg-secondary/30 p-2">
          {confirm ? <div className="space-y-2 text-sm"><p>Un choix proche existe : <b>{confirm.libelle}</b>.</p><div className="flex flex-wrap gap-2"><Button type="button" size="sm" disabled={creating} onClick={() => choose(confirm.id)}>Utiliser l’existant</Button><Button type="button" size="sm" variant="outline" disabled={creating} onClick={() => void create(true)}>Ajouter quand même</Button></div></div>
            : <Button type="button" variant="ghost" disabled={creating} onClick={() => void create()} className="h-auto min-h-9 w-full justify-start whitespace-normal text-left">{creating ? <Loader2 className="animate-spin" /> : <Plus />}Ajouter « {query.trim()} »</Button>}
        </div>}
        {error && <p role="alert" className="px-3 py-2 text-sm text-destructive">{error}</p>}
      </PopoverContent>
    </Popover>
  </div>;
}