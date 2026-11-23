import { SearchableSelect } from "@/components/SearchableSelect";
import { SmartSearch } from "@/components/SmartSearch";
import { searchAndScore } from "@/lib/smart-search";
import { ListPagination } from "@/components/ListPagination";
import { useListPagination } from "@/hooks/use-list-pagination";
import { fetchAllRows } from "@/lib/fetch-all-rows";
import { toast } from "sonner";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ConsignesDialog, CONSIGNE_TYPES, PRIORITES } from "@/components/ConsignesDialog";
import { ClipboardList, Loader2, Search, AlertTriangle, CheckCircle2, Clock } from "lucide-react";

export const Route = createFileRoute("/_authenticated/consignes/")({
  head: () => ({
    meta: [
      { title: "Consignes patients — CHIRPEDIA" },
      { name: "description", content: "Suivi des consignes de soins par patient et par statut." },
      { property: "og:title", content: "Consignes patients — CHIRPEDIA" },
      { property: "og:description", content: "Suivi des consignes de soins par patient et par statut." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ConsignesPage,
});

type PatientStatut = "consultation" | "hospitalisation" | "exeat";

type Row = {
  id: string;
  patient_id: string;
  hospitalisation_id: string | null;
  service: string | null;
  lit: string | null;
  type: string;
  priorite: string;
  contenu: string;
  echeance: string | null;
  statut: string;
  done_at: string | null;
  done_nom: string | null;
  auteur_nom: string | null;
  created_at: string;
  patients: { id: string; prenom: string; nom: string; numero_dossier: string } | null;
  hospitalisations: {
    id: string;
    hospitalization_status: string | null;
    date_sortie: string | null;
    discharge_date: string | null;
    lit: string | null;
    service: string | null;
  } | null;
};

type Group = {
  patientId: string;
  label: string;
  numero: string;
  statut: PatientStatut;
  hospitalisationId: string | null;
  service: string | null;
  lit: string | null;
  items: Row[];
  aFaire: number;
  enRetard: number;
  faites: number;
  derniere: string;
};

const typeLabel = (v: string) => CONSIGNE_TYPES.find((t) => t.value === v)?.label ?? v;
const prioriteOf = (v: string) => PRIORITES.find((p) => p.value === v) ?? PRIORITES[0];

const STATUT_PATIENT: Record<PatientStatut, { label: string; cls: string }> = {
  consultation: { label: "Consultation", cls: "bg-primary/10 text-primary border-primary/30" },
  hospitalisation: { label: "Hospitalisation", cls: "bg-info/10 text-info border-info/30" },
  exeat: { label: "Exéat", cls: "bg-muted text-muted-foreground border-border" },
};

function consigneStatut(c: Row, now: number): "faite" | "retard" | "a_faire" {
  if (c.statut === "faite") return "faite";
  if (c.echeance && new Date(c.echeance).getTime() < now) return "retard";
  return "a_faire";
}

const CONSIGNE_CLS = {
  faite: "bg-success/15 text-success",
  retard: "bg-destructive/15 text-destructive animate-pulse",
  a_faire: "bg-warning/20 text-warning",
} as const;

const CONSIGNE_LABEL = { faite: "Effectué", retard: "En retard", a_faire: "À faire" } as const;

function fmt(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function ConsignesPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [statutPatient, setStatutPatient] = useState<PatientStatut | "tous">("tous");
  const [statutConsigne, setStatutConsigne] = useState<"tous" | "a_faire" | "retard" | "faite">("tous");
  const [typeFilter, setTypeFilter] = useState("tous");
  const [selected, setSelected] = useState<Group | null>(null);

  const load = async () => {
    setLoading(true);
    const { data, error } = await fetchAllRows((from, to) => supabase
      .from("patient_consignes")
      .select(
        "id,patient_id,hospitalisation_id,service,lit,type,priorite,contenu,echeance,statut,done_at,done_nom,auteur_nom,created_at,patients(id,prenom,nom,numero_dossier),hospitalisations(id,hospitalization_status,date_sortie,discharge_date,lit,service)",
      )
      .is("deleted_at", null)
      .order("created_at", { ascending: false }).order("id").range(from, to));
    if (error) { toast.error("Impossible de charger toutes les consignes"); setLoading(false); return; }
    setRows((data ?? []) as unknown as Row[]);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const now = Date.now();

  const groups = useMemo(() => {
    const map = new Map<string, Group>();
    rows.forEach((c) => {
      const p = c.patients;
      if (!p) return;
      const h = c.hospitalisations;
      let st: PatientStatut = "consultation";
      if (h) st = h.hospitalization_status === "cloturee" || h.date_sortie || h.discharge_date ? "exeat" : "hospitalisation";
      const g = map.get(c.patient_id);
      if (!g) {
        map.set(c.patient_id, {
          patientId: c.patient_id,
          label: `${p.prenom} ${p.nom}`,
          numero: p.numero_dossier,
          statut: st,
          hospitalisationId: c.hospitalisation_id,
          service: c.service ?? h?.service ?? null,
          lit: c.lit ?? h?.lit ?? null,
          items: [c],
          aFaire: 0,
          enRetard: 0,
          faites: 0,
          derniere: c.created_at,
        });
      } else {
        g.items.push(c);
        // Le statut le plus récent (hospitalisation en cours) prime sur exéat/consultation.
        if (st === "hospitalisation") {
          g.statut = "hospitalisation";
          g.hospitalisationId = c.hospitalisation_id;
        }
        if (c.created_at > g.derniere) g.derniere = c.created_at;
      }
    });
    map.forEach((g) => {
      g.items.forEach((c) => {
        const s = consigneStatut(c, now);
        if (s === "faite") g.faites += 1;
        else if (s === "retard") g.enRetard += 1;
        else g.aFaire += 1;
      });
    });
    return [...map.values()].sort((a, b) => (a.derniere < b.derniere ? 1 : -1));
  }, [rows, now]);

  const filtered = useMemo(() => {
    return groups.filter((g) => {
      if (statutPatient !== "tous" && g.statut !== statutPatient) return false;
      if (statutConsigne !== "tous" && !g.items.some((c) => consigneStatut(c, now) === statutConsigne)) return false;
      if (typeFilter !== "tous" && !g.items.some((c) => c.type === typeFilter)) return false;
      if (!q.trim()) return true;
      const hay = [
        g.label,
        g.numero,
        g.service ?? "",
        g.lit ?? "",
        STATUT_PATIENT[g.statut].label,
        ...g.items.map((c) => `${c.contenu} ${typeLabel(c.type)} ${prioriteOf(c.priorite).label} ${c.auteur_nom ?? ""} ${c.done_nom ?? ""}`),
      ]
        .join(" ")
        .toLowerCase();
      return searchAndScore([hay], q, [{ get: (value) => value }]).length > 0;
    });
  }, [groups, q, statutPatient, statutConsigne, typeFilter, now]);
  const pagination = useListPagination(filtered, JSON.stringify([q, statutPatient, statutConsigne, typeFilter]));

  const totals = useMemo(() => {
    let aFaire = 0, enRetard = 0, faites = 0;
    filtered.forEach((g) => {
      aFaire += g.aFaire;
      enRetard += g.enRetard;
      faites += g.faites;
    });
    return { patients: filtered.length, aFaire, enRetard, faites };
  }, [filtered]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="inline-flex items-center gap-2 text-2xl font-bold tracking-tight">
          <ClipboardList className="h-6 w-6 text-primary" />
          Consignes patients
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Toutes les consignes de soins, par patient et par statut. Cliquez sur un patient pour ouvrir ses consignes.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <Pastille label="Patients" value={totals.patients} cls="bg-card" icon={<ClipboardList className="h-4 w-4 text-primary" />} />
        <Pastille label="À faire" value={totals.aFaire} cls="bg-warning/10" icon={<Clock className="h-4 w-4 text-warning" />} />
        <Pastille label="En retard" value={totals.enRetard} cls="bg-destructive/10" icon={<AlertTriangle className="h-4 w-4 text-destructive" />} />
        <Pastille label="Effectuées" value={totals.faites} cls="bg-success/10" icon={<CheckCircle2 className="h-4 w-4 text-success" />} />
      </div>

      <div className="space-y-3 rounded-xl border bg-card p-4 shadow-sm">
        <SmartSearch value={q} onSubmit={setQ} placeholder="Rechercher : nom, numéro de dossier, service, lit, contenu de la consigne, auteur…" resultsCount={q.trim() ? filtered.length : undefined} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Select label="Statut du patient" value={statutPatient} onChange={(v) => setStatutPatient(v as PatientStatut | "tous")}
            options={[["tous", "Tous"], ["consultation", "Consultation"], ["hospitalisation", "Hospitalisation"], ["exeat", "Exéat"]]} />
          <Select label="Statut de la consigne" value={statutConsigne} onChange={(v) => setStatutConsigne(v as typeof statutConsigne)}
            options={[["tous", "Tous"], ["a_faire", "À faire"], ["retard", "En retard"], ["faite", "Effectué"]]} />
          <Select label="Type de consigne" value={typeFilter} onChange={setTypeFilter}
            options={[["tous", "Tous"], ...CONSIGNE_TYPES.map((t) => [t.value, t.label] as [string, string])]} />
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Chargement…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed p-12 text-center">
          <ClipboardList className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Aucune consigne ne correspond à cette recherche.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {pagination.rows.map((g) => (
            <li key={g.patientId}>
              <button
                onClick={() => setSelected(g)}
                className="flex w-full flex-wrap items-center gap-3 rounded-xl border bg-card p-4 text-left shadow-sm transition hover:border-primary/40 hover:bg-accent"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-semibold">{g.label}</span>
                    <span className="text-xs text-muted-foreground">{g.numero}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUT_PATIENT[g.statut].cls}`}>
                      {STATUT_PATIENT[g.statut].label}
                    </span>
                    {g.lit && <span className="text-[11px] text-muted-foreground">Lit {g.lit}</span>}
                    {g.service && <span className="text-[11px] text-muted-foreground">· {g.service}</span>}
                  </div>
                  <p className="mt-1 truncate text-xs text-muted-foreground">
                    Dernière consigne : {g.items[0]?.contenu} — {fmt(g.derniere)}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {g.enRetard > 0 && <Badge cls={CONSIGNE_CLS.retard}>{g.enRetard} en retard</Badge>}
                  {g.aFaire > 0 && <Badge cls={CONSIGNE_CLS.a_faire}>{g.aFaire} à faire</Badge>}
                  {g.faites > 0 && <Badge cls={CONSIGNE_CLS.faite}>{g.faites} effectuées</Badge>}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!loading && <ListPagination {...pagination} />}

      {selected && (
        <ConsignesDialog
          patientId={selected.patientId}
          hospitalisationId={selected.hospitalisationId}
          patientLabel={`${selected.label} · ${selected.numero}`}
          bedLabel={selected.lit}
          service={selected.service}
          locked={selected.statut === "exeat"}
          lockedReason="Patient sorti — consignes clôturées"
          onClose={() => setSelected(null)}
          onChanged={() => void load()}
        />
      )}
    </div>
  );
}

function Badge({ cls, children }: { cls: string; children: React.ReactNode }) {
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${cls}`}>{children}</span>;
}

function Pastille({ label, value, cls, icon }: { label: string; value: number; cls: string; icon: React.ReactNode }) {
  return (
    <div className={`rounded-xl border p-4 shadow-sm ${cls}`}>
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        {icon}
        {label}
      </div>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      <SearchableSelect value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-lg border bg-background px-3 py-2 text-sm">
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </SearchableSelect>
    </label>
  );
}
