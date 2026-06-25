import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Users, Stethoscope, BedDouble, Scissors, ListTree, LogOut, Menu, X, FileBarChart2, ClipboardList, ShieldCheck, CalendarClock, History, HeartPulse } from "lucide-react";
import { useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useRoles } from "@/hooks/use-auth";
import { ROLE_LABELS, type AppRole, type Permission } from "@/lib/permissions";

type NavItem = { to: string; label: string; icon: typeof Users; perm: Permission };
const navItems: NavItem[] = [
  { to: "/dashboard", label: "Tableau de bord", icon: LayoutDashboard, perm: "dashboard.view" },
  { to: "/patients", label: "Patients", icon: Users, perm: "patients.read" },
  { to: "/consultations", label: "Consultations", icon: Stethoscope, perm: "consultations.read" },
  { to: "/hospitalisations", label: "Hospitalisations", icon: BedDouble, perm: "hospitalisations.read" },
  { to: "/lits", label: "Lits", icon: BedDouble, perm: "lits.read" },
  { to: "/programme-operatoire", label: "Programme opératoire", icon: CalendarClock, perm: "programme.read" },
  { to: "/interventions", label: "Interventions", icon: Scissors, perm: "interventions.read" },
  { to: "/vpa", label: "VPA (Visite pré-anesthésique)", icon: HeartPulse, perm: "vpa.read" },

  { to: "/pathologies", label: "Pathologies", icon: ListTree, perm: "pathologies.read" },
  { to: "/rapports/consultations", label: "Rapport consultations", icon: ClipboardList, perm: "rapports.view" },
  { to: "/rapports/hospitalisations", label: "Rapport hospitalisations", icon: FileBarChart2, perm: "rapports.view" },
  { to: "/admin/utilisateurs", label: "Utilisateurs", icon: ShieldCheck, perm: "admin.users" },
  { to: "/admin/audit", label: "Journal d'audit", icon: History, perm: "audit.view" },
];

export function AppLayout({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { roles, can } = useRoles(user?.id);
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };

  const visible = navItems.filter((i) => can(i.perm));
  const roleLabel = roles.length
    ? roles.map((r) => ROLE_LABELS[r as AppRole] ?? r).join(", ")
    : "—";

  return (
    <div className="flex min-h-screen bg-background">
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 transform border-r bg-sidebar text-sidebar-foreground transition-transform lg:static lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex h-16 items-center justify-between border-b border-sidebar-border px-5">
          <Link to="/dashboard" className="flex items-center gap-2" onClick={() => setOpen(false)}>
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold leading-tight">CHIRPED</div>
              <div className="text-[10px] text-muted-foreground">Chirurgie Pédiatrique</div>
            </div>
          </Link>
          <button className="lg:hidden" onClick={() => setOpen(false)} aria-label="Fermer le menu"><X className="h-5 w-5" /></button>
        </div>
        <nav className="flex flex-col gap-1 p-3">
          {visible.map((item) => {
            const active = pathname === item.to || pathname.startsWith(item.to + "/");
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition ${active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60"}`}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="absolute inset-x-0 bottom-0 border-t border-sidebar-border p-3">
          <div className="px-2 pb-2">
            <div className="truncate text-sm font-medium">{user?.email}</div>
            <div className="text-xs text-muted-foreground" title={roleLabel}>{roleLabel}</div>
          </div>
          <button onClick={handleSignOut} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent">
            <LogOut className="h-4 w-4" /> Déconnexion
          </button>
        </div>
      </aside>

      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="flex min-h-screen flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-card/80 px-5 backdrop-blur lg:px-8">
          <button className="lg:hidden" onClick={() => setOpen(true)} aria-label="Ouvrir le menu"><Menu className="h-5 w-5" /></button>
          <div className="text-sm text-muted-foreground">Service de Chirurgie Pédiatrique</div>
        </header>
        <main className="flex-1 px-5 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
