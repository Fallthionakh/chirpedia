import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import type { CellPatient } from "@/components/PatientsCellDialog";

export type Pastille = {
  label: string;
  valeur: number;
  /** Pourcentage affiché sous la valeur (0-100). */
  pct?: number;
  hint?: string;
  icon?: LucideIcon;
  /** 1 à 5 : thème de couleur (chart-1 … chart-5) */
  tone?: 1 | 2 | 3 | 4 | 5;
  patients?: CellPatient[];
};

const TONES: Record<number, { ring: string; bg: string; text: string; bar: string }> = {
  1: { ring: "ring-chart-1/40", bg: "bg-chart-1/10", text: "text-chart-1", bar: "bg-chart-1" },
  2: { ring: "ring-chart-2/40", bg: "bg-chart-2/10", text: "text-chart-2", bar: "bg-chart-2" },
  3: { ring: "ring-chart-3/40", bg: "bg-chart-3/10", text: "text-chart-3", bar: "bg-chart-3" },
  4: { ring: "ring-chart-4/40", bg: "bg-chart-4/10", text: "text-chart-4", bar: "bg-chart-4" },
  5: { ring: "ring-chart-5/40", bg: "bg-chart-5/10", text: "text-chart-5", bar: "bg-chart-5" },
};

export function RapportPastilles({
  items,
  loading,
  onSelect,
  className,
}: {
  items: Pastille[];
  loading?: boolean;
  onSelect?: (p: Pastille) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5",
        loading && "animate-pulse opacity-70",
        className,
      )}
    >
      {items.map((p, i) => {
        const theme = TONES[p.tone ?? ((i % 5) + 1)];
        const Icon = p.icon;
        const clickable = !!onSelect && !!p.patients?.length;
        return (
          <button
            key={p.label}
            type="button"
            disabled={!clickable}
            onClick={() => clickable && onSelect?.(p)}
            className={cn(
              "group relative overflow-hidden rounded-xl border bg-card px-4 py-3 text-left shadow-soft ring-1 transition-all",
              theme.ring,
              clickable ? "hover:-translate-y-0.5 hover:shadow-elevated" : "cursor-default",
            )}
          >
            <div className={cn("absolute left-0 top-0 h-full w-1", theme.bar)} />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-muted-foreground">{p.label}</p>
                <p className={cn("mt-0.5 text-2xl font-semibold tabular-nums tracking-tight", theme.text)}>
                  {p.valeur}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {p.hint ?? (p.pct !== undefined ? `${p.pct.toFixed(1)} %` : "\u00A0")}
                </p>
              </div>
              {Icon && (
                <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", theme.bg, theme.text)}>
                  <Icon className="h-4 w-4" strokeWidth={2.5} />
                </span>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
