import { useEffect, useState } from "react";
import { Monitor, Smartphone, Tablet, MonitorSmartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type DisplayMode = "auto" | "desktop" | "tablet" | "mobile";
const KEY = "chirpedia-display-mode";
const VIEWPORT: Record<DisplayMode, string> = {
  auto: "width=device-width, initial-scale=1",
  desktop: "width=1280",
  tablet: "width=820",
  mobile: "width=390",
};
const OPTIONS = [
  { value: "auto", label: "Automatique", icon: MonitorSmartphone },
  { value: "desktop", label: "Ordinateur", icon: Monitor },
  { value: "tablet", label: "Tablette", icon: Tablet },
  { value: "mobile", label: "Smartphone", icon: Smartphone },
] as const;

function apply(mode: DisplayMode) {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta) { meta = document.createElement("meta"); meta.name = "viewport"; document.head.appendChild(meta); }
  meta.content = VIEWPORT[mode];
  document.documentElement.dataset.display = mode;
}

export function DisplayModeToggle() {
  const [mode, setMode] = useState<DisplayMode>("auto");
  useEffect(() => {
    const saved = (localStorage.getItem(KEY) as DisplayMode | null) ?? "auto";
    setMode(saved); apply(saved);
  }, []);
  const change = (v: string) => {
    const m = v as DisplayMode;
    setMode(m); localStorage.setItem(KEY, m); apply(m);
  };
  const Current = OPTIONS.find((o) => o.value === mode)?.icon ?? MonitorSmartphone;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Mode d'affichage" title="Mode d'affichage">
          <Current className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Mode d'affichage</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={mode} onValueChange={change}>
          {OPTIONS.map((o) => (
            <DropdownMenuRadioItem key={o.value} value={o.value}>
              <o.icon className="mr-2 h-4 w-4" />{o.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
