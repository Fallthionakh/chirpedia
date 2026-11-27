import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ChevronDown, ArrowUpRight, BookOpenCheck, Star, LayoutDashboard, Stethoscope, Scissors, ListTree, FileBarChart2, Archive, ShieldCheck,
  Users, Camera, FolderOpen, ClipboardList, FlaskConical, Pill, BedDouble, Eye, Syringe, HeartPulse, CalendarClock, FileDown, Pencil,
  Activity, BarChart3, Search, History, Trash2, Hourglass, UserRound, CalendarDays, FileUp, KeyRound, Mail, SlidersHorizontal, type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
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

const GROUP_TONES: Record<HelpGroup, string> = {
  Pilotage: "bg-nav-pilotage/10 text-nav-pilotage", Soins: "bg-nav-soins/10 text-nav-soins",
  Bloc: "bg-nav-bloc/10 text-nav-bloc", "Référentiels": "bg-nav-referentiels/10 text-nav-referentiels",
  Rapports: "bg-nav-rapports/10 text-nav-rapports", Archives: "bg-nav-archives/10 text-nav-archives",
  Administration: "bg-nav-administration/10 text-nav-administration",
};

const ESSENTIELS = "Les essentiels";

function GuideCard({ guide, open, onToggle }: { guide: HelpGuide; open: boolean; onToggle: () => void }) {
  const Icon = GUIDE_ICONS[guide.id] ?? GROUP_ICONS[guide.group];
  return (
    <article className={`min-w-0 self-start overflow-hidden rounded-lg border bg-card transition-shadow motion-reduce:transition-none ${open ? "shadow-soft border-primary/30 md:col-span-2" : "hover:shadow-soft"}`}>
      <Button variant="ghost" onClick={onToggle} aria-expanded={open} aria-controls={`guide-${guide.id}`}
        className="h-auto min-h-28 w-full items-start justify-start gap-3 whitespace-normal rounded-none p-4 text-left sm:p-5">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${GROUP_TONES[guide.group]}`}><Icon className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1 space-y-1.5">
          <span className="block text-sm font-semibold leading-snug">{guide.title}</span>
          <span className="block text-xs font-normal leading-relaxed text-muted-foreground">{guide.intro}</span>
          <span className="block pt-1 text-xs font-normal text-muted-foreground">{guide.steps.length} étapes</span>
        </span>
        <ChevronDown className={`mt-1 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
      </Button>
      {open && (
        <div id={`guide-${guide.id}`} className="border-t px-4 py-5 sm:px-6">
          <ol className="space-y-5">
            {guide.steps.map((step, i) => (
              <li key={i} className="flex gap-3 text-sm leading-relaxed sm:gap-4">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-primary/20 bg-primary/10 text-xs font-semibold text-primary">{i + 1}</span>
                <span className="min-w-0 pt-0.5 text-pretty">{step}</span>
              </li>
            ))}
          </ol>
          <div className="mt-6 border-t pt-4">
            <Button asChild variant="secondary" className="h-auto min-h-10 max-w-full whitespace-normal text-left">
              <Link to={guide.path}>Ouvrir « {guide.title} » <ArrowUpRight className="shrink-0" /></Link>
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}

type GuideSection = { title: string; items: HelpGuide[] };

function SectionIcon({ title }: { title: string }) {
  const Icon = title === ESSENTIELS ? Star : GROUP_ICONS[title as HelpGroup] ?? BookOpenCheck;
  return <Icon className={`h-4 w-4 shrink-0 ${title === ESSENTIELS ? "text-primary" : "text-muted-foreground"}`} />;
}

export function AideContent({ embedded = false }: { embedded?: boolean }) {
  const [q, setQ] = useState("");
  const [openPath, setOpenPath] = useState<string | null>(null);
  const top = useMemo(() => HELP_TOP10.map(id => HELP_GUIDES.find(g => g.id === id)).filter((g): g is HelpGuide => Boolean(g)), []);
  const searching = q.trim().length > 0;
  const sections = useMemo<GuideSection[]>(() => searching
    ? [{ title: "Résultats de recherche", items: HELP_GUIDES.filter(g => matchesQuery([g.title, g.intro, g.steps.join(" ")], q)) }]
    : [{ title: ESSENTIELS, items: top }, ...HELP_GROUPS.map(gr => ({ title: gr, items: HELP_GUIDES.filter(g => g.group === gr) }))],
    [searching, q, top]);

  return (
    <section aria-label="Guide utilisateur" className={embedded ? "space-y-7 border-t pt-8" : "mx-auto max-w-6xl space-y-7"}>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3 sm:gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><BookOpenCheck className="h-6 w-6" /></span>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold uppercase leading-tight sm:text-2xl">Guide utilisateur</h1>
            <p className="mt-2 text-sm text-muted-foreground">Votre quotidien dans CHIRPEDIA, étape par étape.</p>
          </div>
        </div>
        <span className="self-center text-xs text-muted-foreground">{HELP_GUIDES.length} guides · {HELP_GROUPS.length} rubriques</span>
      </header>
      <SmartSearch value={q} onSubmit={setQ} placeholder="Rechercher : ordonnance, garde, mot de passe…"
        resultsCount={searching ? sections[0]?.items.length : undefined} includeArchives={false}
        className="h-12 w-full rounded-lg border bg-card pl-10 pr-10 text-sm shadow-soft outline-none focus:border-primary focus:ring-2 focus:ring-ring/20" />
      <div className="min-w-0 space-y-8">
        {sections.map(s => (
          <section key={s.title} aria-label={s.title} className="space-y-4">
            <div className="flex items-center justify-between gap-3 border-b pb-3">
              <h2 className="flex min-w-0 items-center gap-2 text-base font-semibold"><SectionIcon title={s.title} /><span className="truncate">{s.title}</span></h2>
              <span className="shrink-0 text-xs text-muted-foreground">{s.items.length} guide{s.items.length > 1 ? "s" : ""}</span>
            </div>
            {s.items.length === 0 ? (
              <div className="py-12 text-center">
                <Search className="mx-auto mb-3 h-7 w-7 text-muted-foreground" />
                <p className="font-medium">Aucun guide trouvé</p>
                <p className="mt-2 text-sm text-muted-foreground">Essayez « prescription », « rendez-vous » ou « garde ».</p>
                <Button variant="link" onClick={() => setQ("")} className="mt-3">Effacer la recherche</Button>
              </div>
            ) : <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {s.items.map(g => <GuideCard key={g.id} guide={g} open={openPath === g.id} onToggle={() => setOpenPath(openPath === g.id ? null : g.id)} />)}
            </div>}
          </section>
        ))}
      </div>
    </section>
  );
}
