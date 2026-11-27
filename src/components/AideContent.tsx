import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ChevronDown, Lightbulb, Star, HelpCircle, LayoutDashboard, Stethoscope, Scissors, ListTree, FileBarChart2, Archive, ShieldCheck,
  Users, Camera, FolderOpen, ClipboardList, FlaskConical, Pill, BedDouble, Eye, Syringe, HeartPulse, CalendarClock, FileDown, Pencil,
  Activity, BarChart3, Search, History, Trash2, Hourglass, UserRound, CalendarDays, FileUp, KeyRound, Mail, SlidersHorizontal, type LucideIcon,
} from "lucide-react";
import { SmartSearch, matchesQuery } from "@/components/SmartSearch";
import { HELP_GUIDES, HELP_GROUPS, HELP_TOP10, type HelpGroup, type HelpGuide } from "@/lib/help-guides";

const GROUP_ICONS: Record<HelpGroup, LucideIcon> = {
  Pilotage: LayoutDashboard, Soins: Stethoscope, Bloc: Scissors, "Référentiels": ListTree,
  Rapports: FileBarChart2, Archives: Archive, Administration: ShieldCheck,
};
const GUIDE_ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard, agenda: CalendarClock, recherche: BarChart3, "recherche-listes": Search, patients: Users, "scan-dossier": Camera,
  "dossier-patient": FolderOpen, consultations: Stethoscope, "attente-resultats": Hourglass, prescrire: Pill,
  hospitalisations: BedDouble, traitements: Syringe, observations: Eye, lits: BedDouble, consignes: ClipboardList,
  "interventions-soins": Scissors, programme: CalendarClock, "nouvelle-intervention": Scissors, "telecharger-cro": FileDown,
  "modifier-cro": Pencil, "surveillance-anesth": Activity, vpa: HeartPulse, "vpa-biologie": FlaskConical,
  pathologies: ListTree, "referentiel-bio": FlaskConical, archives: Archive, utilisateurs: ShieldCheck, audit: History, corbeille: Trash2,
  "pilotage-rh": Users, "fiche-rh": UserRound, "calendrier-garde": CalendarDays, "versions-garde": History,
  "referentiel-cro": ClipboardList, "importer-modele-cro": FileUp, "postes-roles": ShieldCheck,
  "modeles-permissions": SlidersHorizontal, "recuperer-mot-de-passe": Mail, "demande-mot-de-passe": KeyRound,
};

function GuideCard({ guide, open, onToggle }: { guide: HelpGuide; open: boolean; onToggle: () => void }) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-soft">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/40"
        aria-expanded={open}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          {(() => { const I = GUIDE_ICONS[guide.id] ?? GROUP_ICONS[guide.group] ?? Lightbulb; return <I className="h-4 w-4" />; })()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold uppercase tracking-wide">{guide.title}</span>
          <span className="block truncate text-xs text-muted-foreground">{guide.intro}</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="border-t px-4 py-3">
          <ol className="space-y-2">
            {guide.steps.map((s, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>
                <span className="pt-0.5">{s}</span>
              </li>
            ))}
          </ol>
          <Link to={guide.path} className="mt-3 inline-block text-xs font-medium text-primary hover:underline">
            Ouvrir « {guide.title} » →
          </Link>
        </div>
      )}
    </div>
  );
}

export function AideContent({ embedded = false }: { embedded?: boolean }) {
  const [q, setQ] = useState("");
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [group, setGroup] = useState<HelpGroup | null>(null);

  const top = useMemo(
    () => HELP_TOP10.map((p) => HELP_GUIDES.find((g) => g.id === p)).filter((g): g is HelpGuide => !!g),
    [],
  );
  const results = useMemo(
    () => (q ? HELP_GUIDES.filter((g) => matchesQuery([g.title, g.intro, g.steps.join(" ")], q)) : []),
    [q],
  );
  const searching = q.trim().length > 0;

  return (
    <div className={embedded ? "space-y-6" : "mx-auto max-w-3xl space-y-6"}>
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold uppercase tracking-tight"><HelpCircle className="h-6 w-6 text-primary" />Aide</h1>
        <p className="text-sm text-muted-foreground">
          Posez votre question ou recherchez une fonctionnalité : la réponse s'affiche avec les étapes à suivre.
        </p>
      </div>

      <SmartSearch
        value={q}
        onSubmit={setQ}
        placeholder="Ex. : comment programmer une intervention ? ordonnance de sortie…"
        resultsCount={searching ? results.length : undefined}
        autoFocus={!embedded}
      />

      <div className="flex flex-wrap gap-2">
        {HELP_GROUPS.map((gr) => {
          const n = HELP_GUIDES.filter((g) => g.group === gr).length;
          const active = group === gr;
          return (
            <button key={gr} type="button" onClick={() => { setGroup(active ? null : gr); setQ(""); setOpenPath(null); }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition-colors ${active ? "border-primary bg-primary text-primary-foreground" : "bg-primary/10 text-primary hover:bg-primary/20"}`}>
              {(() => { const I = GROUP_ICONS[gr]; return <I className="h-4 w-4" />; })()}<span className="uppercase tracking-wide">{gr}</span><span className={`rounded-full px-1.5 text-xs ${active ? "bg-primary-foreground/20" : "bg-card"}`}>{n}</span>
            </button>
          );
        })}
      </div>

      {searching ? (
        <div className="space-y-3">
          {results.length === 0 && (
            <p className="rounded-xl border bg-card px-4 py-6 text-center text-sm text-muted-foreground">
              Aucune réponse trouvée. Essayez d'autres mots (ex. « rendez-vous », « prescription », « lit »).
            </p>
          )}
          {results.map((g) => (
            <GuideCard key={g.id} guide={g} open={openPath === g.id} onToggle={() => setOpenPath(openPath === g.id ? null : g.id)} />
          ))}
        </div>
      ) : group ? (
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{(() => { const I = GROUP_ICONS[group]; return <I className="h-4 w-4 text-primary" />; })()}Rubrique {group}</h2>
          {HELP_GUIDES.filter((g) => g.group === group).map((g) => (
            <GuideCard key={g.id} guide={g} open={openPath === g.id} onToggle={() => setOpenPath(openPath === g.id ? null : g.id)} />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            <Star className="h-4 w-4 text-primary" /> Les 10 fonctionnalités les plus utilisées
          </h2>
          {top.map((g) => (
            <GuideCard key={g.id} guide={g} open={openPath === g.id} onToggle={() => setOpenPath(openPath === g.id ? null : g.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
