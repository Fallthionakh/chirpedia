import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard, Users, Stethoscope, BedDouble, Scissors, ListTree, FlaskConical, LogOut,
  Menu, X, FileBarChart2, ClipboardList, ShieldCheck, CalendarClock, History,
  HeartPulse, ChevronRight, ChevronLeft, ChevronDown, Trash2, Eye, Archive, BarChart3,
  Activity, BookOpenCheck, BriefcaseMedical, Settings2, CalendarDays,
  UserCog, MessagesSquare,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { useSessionHeartbeat } from "@/hooks/use-session-heartbeat";
import { ROLE_LABELS, type AppRole, type Permission } from "@/lib/permissions";
import { ThemeToggle } from "@/components/ThemeToggle";
import { DisplayModeToggle } from "@/components/DisplayModeToggle";
import { useRhAccess } from "@/hooks/use-rh-access";
import { useEchangesNonLus } from "@/hooks/use-echanges-non-lus";
import { useTraitementsEnRetard } from "@/hooks/use-traitements-en-retard";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type NavItem = { to: string; label: string; icon: typeof Users; perm: Permission; group?: string; tab?: string };
const groupOrder = ["Pilotage", "Soins", "Bloc", "Référentiels", "Rapports", "Archives", "Administration"] as const;
type GroupName = (typeof groupOrder)[number];
const groupStyles: Record<GroupName, { icon: typeof Users; color: string; soft: string; border: string }> = {
  Pilotage: { icon: BarChart3, color: "text-nav-pilotage", soft: "bg-nav-pilotage/10", border: "before:bg-nav-pilotage" },
  Soins: { icon: Activity, color: "text-nav-soins", soft: "bg-nav-soins/10", border: "before:bg-nav-soins" },
  Bloc: { icon: Scissors, color: "text-nav-bloc", soft: "bg-nav-bloc/10", border: "before:bg-nav-bloc" },
  Référentiels: { icon: BookOpenCheck, color: "text-nav-referentiels", soft: "bg-nav-referentiels/10", border: "before:bg-nav-referentiels" },
  Rapports: { icon: FileBarChart2, color: "text-nav-rapports", soft: "bg-nav-rapports/10", border: "before:bg-nav-rapports" },
  Archives: { icon: Archive, color: "text-nav-archives", soft: "bg-nav-archives/10", border: "before:bg-nav-archives" },
  Administration: { icon: Settings2, color: "text-nav-administration", soft: "bg-nav-administration/10", border: "before:bg-nav-administration" },
};
// « Échanges » est ouvert à tous les comptes connectés et affiché tout en haut du menu (hors rubriques).
const ECHANGES_ITEM: NavItem = { to: "/echanges", label: "Échanges", icon: MessagesSquare, perm: "dashboard.view" };
const navItems: NavItem[] = [
  ECHANGES_ITEM,
  { to: "/dashboard", label: "Tableau de bord", icon: LayoutDashboard, perm: "dashboard.view", group: "Pilotage" },
  { to: "/agenda", label: "Agenda", icon: CalendarDays, perm: "dashboard.view", group: "Pilotage" },
  { to: "/recherche", label: "Recherche et statistiques", icon: BarChart3, perm: "recherche.view", group: "Pilotage" },
  { to: "/rh", label: "Pilotage RH", icon: UserCog, perm: "rh.manage", group: "Pilotage" },
  { to: "/aide", label: "Guide utilisateur", icon: BookOpenCheck, perm: "dashboard.view", group: "Pilotage" },
  { to: "/patients", label: "Patients", icon: Users, perm: "patients.read", group: "Soins" },
  { to: "/consultations", label: "Consultations", icon: Stethoscope, perm: "consultations.read", group: "Soins" },
  { to: "/hospitalisations", label: "Hospitalisations", icon: BedDouble, perm: "hospitalisations.read", group: "Soins" },
  { to: "/observations", label: "Mises en observation", icon: Eye, perm: "hospitalisations.read", group: "Soins" },
  { to: "/lits", label: "Lits", icon: BedDouble, perm: "lits.read", group: "Soins" },
  { to: "/consignes", label: "Consignes", icon: ClipboardList, perm: "surveillance.read", group: "Soins" },
  { to: "/interventions", label: "Interventions réalisées", icon: Scissors, perm: "interventions.read", group: "Soins", tab: "realisees" },
  { to: "/programme-operatoire", label: "Programme opératoire", icon: CalendarClock, perm: "programme.read", group: "Bloc" },
  { to: "/interventions", label: "Interventions", icon: Scissors, perm: "interventions.read", group: "Bloc" },
  { to: "/vpa", label: "Visite pré-anesthésique", icon: HeartPulse, perm: "vpa.read", group: "Bloc" },
  { to: "/pathologies", label: "Pathologies", icon: ListTree, perm: "pathologies.read", group: "Référentiels" },
  { to: "/referentiel-cro", label: "Référentiel CRO", icon: BookOpenCheck, perm: "operative_reports.write", group: "Référentiels" },
  { to: "/referentiel-biologique", label: "Référentiel biologique", icon: FlaskConical, perm: "biologie.manage", group: "Référentiels" },
  { to: "/rapports/consultations", label: "Rapport consultations", icon: ClipboardList, perm: "rapports.view", group: "Rapports" },
  { to: "/rapports/hospitalisations", label: "Rapport hospitalisations", icon: FileBarChart2, perm: "rapports.view", group: "Rapports" },
  { to: "/rapports/observations", label: "Rapport mises en observation", icon: FileBarChart2, perm: "rapports.view", group: "Rapports" },
  { to: "/rapports/interventions", label: "Rapport interventions", icon: Scissors, perm: "rapports.view", group: "Rapports" },
  { to: "/archives", label: "Registre des archives", icon: Archive, perm: "archives.read", group: "Archives" },
  { to: "/archives/rapport", label: "Rapport archives", icon: FileBarChart2, perm: "archives.read", group: "Archives" },
  { to: "/admin/utilisateurs", label: "Utilisateurs", icon: ShieldCheck, perm: "admin.users", group: "Administration" },
  { to: "/admin/postes", label: "Postes et rôles", icon: ShieldCheck, perm: "admin.users", group: "Administration" },
  { to: "/admin/modeles-permissions", label: "Modèles de permissions", icon: ShieldCheck, perm: "admin.users", group: "Administration" },
  { to: "/admin/audit", label: "Journal d'audit", icon: History, perm: "audit.view", group: "Administration" },
  { to: "/suppressions", label: "Corbeille", icon: Trash2, perm: "audit.view", group: "Administration" },
];

function buildCrumbs(pathname: string): { label: string; to?: string }[] {
  const segments = pathname.split("/").filter(Boolean);
  if (!segments.length) return [{ label: "Accueil" }];
  const pathMatch = (i: (typeof navItems)[number]) => pathname === i.to || pathname.startsWith(i.to + "/");
  const match = navItems.find((i) => pathMatch(i) && !i.tab) ?? navItems.find(pathMatch);
  const crumbs: { label: string; to?: string }[] = [{ label: "CHIRPEDIA", to: "/dashboard" }];
  if (match) {
    crumbs.push({ label: match.label, to: match.to });
    if (pathname !== match.to) {
      const rest = pathname.slice(match.to.length).split("/").filter(Boolean);
      rest.forEach((s) => crumbs.push({ label: decodeURIComponent(s).replace(/-/g, " ") }));
    }
  } else {
    segments.forEach((s) => crumbs.push({ label: decodeURIComponent(s).replace(/-/g, " ") }));
  }
  return crumbs;
}

export function AppLayout({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { roles, can } = useRoles(user?.id);
  // Pastille « traitements non faits en retard » pour le personnel soignant
  const soignant = roles.some((r) => ["administrateur", "infirmier", "chirurgien", "medecin_anesthesiste"].includes(r));
  const { count: enRetard } = useTraitementsEnRetard(soignant);
  const { canRead: canReadRh } = useRhAccess();
  const nonLus = useEchangesNonLus(user?.id);
  const { endSession } = useSessionHeartbeat(user?.id);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("chirpedia-sidebar") === "collapsed";
  });
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(groupOrder.map((group) => [group, false])),
  );
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    window.localStorage.setItem("chirpedia-sidebar", collapsed ? "collapsed" : "expanded");
  }, [collapsed]);

  useEffect(() => {
    const saved = window.localStorage.getItem("chirpedia-sidebar-groups-v2");
    if (!saved) return;
    try {
      const parsed: unknown = JSON.parse(saved);
      if (parsed && typeof parsed === "object") {
        setOpenGroups((current) => ({ ...current, ...(parsed as Record<string, boolean>) }));
      }
    } catch { /* conserver les rubriques ouvertes par défaut */ }
  }, []);

  useEffect(() => {
    window.localStorage.setItem("chirpedia-sidebar-groups-v2", JSON.stringify(openGroups));
  }, [openGroups]);

  useEffect(() => { setMobileOpen(false); }, [pathname]);

  const performSignOut = async () => {
    setSigningOut(true);
    try {
      await endSession();
      await queryClient.cancelQueries();
      queryClient.clear();
      const { error } = await supabase.auth.signOut();
      if (error && !/session/i.test(error.message)) throw error;
      try {
        if (typeof window !== "undefined") {
          Object.keys(window.localStorage)
            .filter((k) => k.startsWith("sb-") && k.endsWith("-auth-token"))
            .forEach((k) => window.localStorage.removeItem(k));
        }
      } catch { /* ignore */ }
      toast.success("Vous êtes déconnecté");
      setSignOutOpen(false);
      navigate({ to: "/auth", replace: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erreur lors de la déconnexion";
      toast.error(message);
    } finally {
      setSigningOut(false);
    }
  };

  const visible = navItems.filter((i) => i.to === "/echanges" ? !!user : i.to === "/rh" ? canReadRh : can(i.perm));
  const homeTo = visible.find((i) => i.to !== "/echanges")?.to ?? "/dashboard";
  // Profils sans tableau de bord (ex. SSI) : rediriger vers leur première page autorisée
  useEffect(() => {
    if (!roles.length) return;
    if (can("dashboard.view")) return;
    const allowed = visible.some((i) => pathname === i.to || pathname.startsWith(i.to + "/"));
    if (!allowed && homeTo !== pathname) navigate({ to: homeTo, replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, roles.join(",")]);
  const grouped = visible.reduce<Record<string, NavItem[]>>((acc, item) => {
    const g = item.group ?? "Autres";
    (acc[g] ||= []).push(item);
    return acc;
  }, {});
  const currentTab = (useRouterState({ select: (s) => s.location.search }) as { tab?: string } | undefined)?.tab;
  const isActive = (item: NavItem) => {
    const pathMatch = pathname === item.to || pathname.startsWith(item.to + "/");
    if (!pathMatch) return false;
    if (item.tab) return currentTab === item.tab;
    return !visible.some((o) => o.to === item.to && o.tab && currentTab === o.tab);
  };
  const activeGroup = visible.find((item) => isActive(item))?.group;
  useEffect(() => {
    if (!activeGroup) return;
    setOpenGroups((current) => current[activeGroup] ? current : { ...current, [activeGroup]: true });
  }, [activeGroup]);
  const roleLabel = roles.length
    ? roles.map((r) => ROLE_LABELS[r as AppRole] ?? r).join(", ")
    : "—";
  const crumbs = buildCrumbs(pathname);
  const initials = (user?.email ?? "?").slice(0, 2).toUpperCase();

  const sidebarWidth = collapsed ? "w-[76px]" : "w-[min(18rem,85vw)]";

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      <aside
        className={`fixed inset-y-0 left-0 z-40 ${sidebarWidth} transform border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-all duration-300 ease-out lg:static lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-4">
          <Link to="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-brand text-primary-foreground shadow-glow">
              <Stethoscope className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0 animate-fade-in">
                <div className="font-display text-base font-bold leading-tight tracking-tight">CHIRPEDIA</div>
                <div className="truncate text-[10px] uppercase tracking-wider text-muted-foreground">Chirurgie pédiatrique</div>
              </div>
            )}
          </Link>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Fermer le menu">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <nav className="flex max-h-[calc(100dvh-4rem)] flex-col gap-2 overflow-y-auto px-2.5 py-3" aria-label="Navigation principale">
          <TooltipProvider delayDuration={150}>
            {(() => {
              const active = isActive(ECHANGES_ITEM);
              const badge = nonLus > 0 ? (nonLus > 99 ? "99+" : String(nonLus)) : null;
              if (collapsed) {
                return (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Link to="/echanges" aria-label={`Échanges${badge ? ` (${badge} non lus)` : ""}`}
                        className={`relative mx-auto grid h-11 w-11 place-items-center rounded-lg text-primary transition-colors ${active ? "bg-primary/10" : "hover:bg-sidebar-accent"}`}>
                        <MessagesSquare className="h-5 w-5" />
                        {badge && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-destructive px-1 text-center text-[10px] font-bold leading-5 text-destructive-foreground">{badge}</span>}
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent side="right">Échanges</TooltipContent>
                  </Tooltip>
                );
              }
              return (
                <Link to="/echanges"
                  className={`flex h-11 items-center gap-2 rounded-lg border px-3 text-sm transition-colors ${active ? "border-primary/40 bg-primary/10 font-bold text-primary" : "border-sidebar-border/70 bg-sidebar/70 hover:bg-sidebar-accent"}`}>
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-primary/10 text-primary"><MessagesSquare className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1 truncate text-xs font-bold uppercase">Échanges</span>
                  {badge && <span className="min-w-5 rounded-full bg-destructive px-1.5 py-0.5 text-center text-[10px] font-bold text-destructive-foreground" aria-label={`${badge} messages non lus`}>{badge}</span>}
                </Link>
              );
            })()}
            {groupOrder.filter((group) => grouped[group]?.length).map((group) => {
              const items = grouped[group] ?? [];
              const style = groupStyles[group];
              const GroupIcon = style.icon;
              if (collapsed) {
                return (
                  <div key={group} className="flex flex-col gap-1 border-b border-sidebar-border/70 pb-2 last:border-0">
                    {items.map((item) => {
                      const active = isActive(item);
                      return (
                        <Tooltip key={item.to}>
                          <TooltipTrigger asChild>
                            <Link
                              to={item.to}
                              search={item.tab ? ({ tab: item.tab } as never) : undefined}
                              aria-label={item.label}
                              className={`relative mx-auto grid h-11 w-11 place-items-center rounded-lg transition-colors before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full ${active ? `${style.soft} ${style.color} ${style.border}` : `${style.color} hover:bg-sidebar-accent`}`}
                            >
                              <item.icon className="h-5 w-5" />
                            </Link>
                          </TooltipTrigger>
                          <TooltipContent side="right">{item.label}</TooltipContent>
                        </Tooltip>
                      );
                    })}
                  </div>
                );
              }
              return (
                <Collapsible
                  key={group}
                  open={openGroups[group]}
                  onOpenChange={(open) => setOpenGroups((current) => ({ ...current, [group]: open }))}
                  className="overflow-hidden rounded-lg border border-sidebar-border/70 bg-sidebar/70"
                >
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" className="group/header h-11 w-full justify-start rounded-lg px-3 hover:bg-sidebar-accent/70">
                      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-md ${style.soft} ${style.color}`}>
                        <GroupIcon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-left text-xs font-bold uppercase text-sidebar-foreground">{group}</span>
                      <span className="min-w-5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">{items.length}</span>
                      <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform duration-200 ${openGroups[group] ? "rotate-180" : ""}`} />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="border-t border-sidebar-border/60 px-1.5 py-1.5 data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
                    <div className="flex flex-col gap-1">
                      {items.map((item) => {
                        const active = isActive(item);
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            search={item.tab ? ({ tab: item.tab } as never) : undefined}
                            className={`relative grid min-h-10 grid-cols-[2rem_minmax(0,1fr)] items-center gap-2 rounded-md px-2.5 py-2 text-sm transition-colors before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full ${active ? `${style.soft} ${style.color} ${style.border} font-bold` : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"}`}
                          >
                            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-md ${active ? style.soft : "bg-muted/65"} ${style.color}`}>
                              <item.icon className="h-4 w-4" />
                            </span>
                            <span className="min-w-0 leading-snug">{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              );
            })}
          </TooltipProvider>
        </nav>

      </aside>


      {mobileOpen && (
        <div className="fixed inset-0 z-30 bg-foreground/40 backdrop-blur-sm lg:hidden animate-fade-in" onClick={() => setMobileOpen(false)} />
      )}

      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-card/80 px-2 backdrop-blur-xl sm:px-4 lg:px-8">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Ouvrir le menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="hidden text-muted-foreground lg:inline-flex"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Déployer la barre latérale" : "Réduire la barre latérale"}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </Button>

          <nav aria-label="Fil d'Ariane" className="hidden min-w-0 flex-1 items-center gap-1.5 text-sm md:flex">
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1.5 truncate">
                {i > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />}
                {c.to && i < crumbs.length - 1 ? (
                  <Link to={c.to} className="truncate text-muted-foreground transition-colors hover:text-foreground">
                    {c.label}
                  </Link>
                ) : (
                  <span className={`truncate capitalize ${i === crumbs.length - 1 ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{c.label}</span>
                )}
              </span>
            ))}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            {soignant && (
              <Link
                to="/suivi-traitements"
                className={`relative inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${enRetard ? "bg-destructive/10 text-destructive hover:bg-destructive/15" : "text-muted-foreground hover:bg-accent"}`}
                aria-label={enRetard ? `${enRetard} traitement${enRetard > 1 ? "s" : ""} non fait${enRetard > 1 ? "s" : ""} en retard` : "Suivi des traitements : rien en retard"}
                title={enRetard ? `${enRetard} traitement(s) non fait(s) en retard` : "Suivi des traitements"}
              >
                <BellRing className="h-5 w-5" />
                {enRetard > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-bold leading-none text-destructive-foreground ring-2 ring-card">
                    {enRetard > 99 ? "99+" : enRetard}
                  </span>
                )}
              </Link>
            )}
            <DisplayModeToggle />
            <ThemeToggle />
            <div className="flex items-center gap-2.5 rounded-xl bg-accent/40 px-2 py-1.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-brand text-[11px] font-bold text-primary-foreground shadow-soft">
                {initials}
              </div>
              <div className="hidden min-w-0 sm:block">
                <div className="truncate text-xs font-semibold leading-tight">{user?.email}</div>
                <div className="truncate text-[10px] text-muted-foreground" title={roleLabel}>{roleLabel}</div>
              </div>
              <button
                onClick={() => setSignOutOpen(true)}
                aria-label="Déconnexion"
                title="Déconnexion"
                className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>


        <main className="min-w-0 flex-1 px-3 py-4 sm:px-4 sm:py-6 lg:px-8 lg:py-8">
          <div key={pathname} className="animate-fade-in">{children}</div>
        </main>
      </div>

      <AlertDialog open={signOutOpen} onOpenChange={(o) => !signingOut && setSignOutOpen(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer la déconnexion</AlertDialogTitle>
            <AlertDialogDescription>
              Vous êtes sur le point de vous déconnecter{user?.email ? ` (${user.email})` : ""}. Vous devrez saisir à nouveau vos identifiants pour vous reconnecter.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={signingOut}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={signingOut}
              onClick={(e) => { e.preventDefault(); void performSignOut(); }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {signingOut ? "Déconnexion…" : "Se déconnecter"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
