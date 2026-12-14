import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, Eye, FileText, Inbox, MessagesSquare, Paperclip, PenSquare, Reply, Send, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { NouveauMessageDialog } from "@/components/echanges/NouveauMessageDialog";
import { PiecesJointesInput } from "@/components/echanges/PiecesJointesInput";
import { construireFils, destinatairesReponse, nomContact, tailleLisible, type Contact, type EchangeMessage, type EchangePieceJointe, type Fil } from "@/lib/echanges";
import { chargerAnnuaire, chargerBoite, envoyerMessage, marquerLus, ouvrirPieceJointe, retirerMessage } from "@/lib/echanges-api";
import { normalizeText } from "@/lib/smart-search";

export const Route = createFileRoute("/_authenticated/echanges")({
  head: () => ({ meta: [{ title: "Échanges — CHIRPEDIA" }, { name: "description", content: "Messages internes et documents partagés entre utilisateurs." }, { property: "og:title", content: "Échanges — CHIRPEDIA" }, { property: "og:description", content: "Messages internes et documents partagés entre utilisateurs." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: EchangesPage,
});

type Boite = "recus" | "envoyes";
const fmt = (iso: string) => new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });

function EchangesPage() {
  const { user } = useAuth();
  const moi = user?.id;
  const qc = useQueryClient();
  const [boite, setBoite] = useState<Boite>("recus");
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [nouveau, setNouveau] = useState(false);
  const [recherche, setRecherche] = useState("");

  const annuaire = useQuery({ queryKey: ["echanges-annuaire"], queryFn: chargerAnnuaire, enabled: !!moi, staleTime: 5 * 60_000 });
  const data = useQuery({ queryKey: ["echanges-boite", moi], queryFn: chargerBoite, enabled: !!moi, refetchInterval: 30_000 });
  const contacts = useMemo(() => annuaire.data ?? [], [annuaire.data]);
  const parId = useMemo(() => new Map(contacts.map((c) => [c.id, c])), [contacts]);

  const fils = useMemo(() => moi && data.data ? construireFils(data.data.messages, data.data.destinataires, data.data.piecesJointes, moi) : [], [data.data, moi]);
  const liste = useMemo(() => {
    const q = normalizeText(recherche);
    return fils.filter((f) => (boite === "recus" ? f.recu : f.envoye))
      .filter((f) => !q || f.messages.some((m) => normalizeText(`${m.sujet ?? ""} ${m.corps} ${nomContact(parId.get(m.auteur_id))}`).includes(q)));
  }, [fils, boite, recherche, parId]);
  const nonLusRecus = fils.filter((f) => f.recu).reduce((n, f) => n + f.nonLus, 0);
  const filOuvert = fils.find((f) => f.rootId === ouvert) ?? null;

  const rafraichir = () => {
    void qc.invalidateQueries({ queryKey: ["echanges-boite"] });
    void qc.invalidateQueries({ queryKey: ["echanges-non-lus"] });
  };

  // Ouvrir un fil le marque comme lu
  useEffect(() => {
    if (!moi || !filOuvert || filOuvert.nonLus === 0) return;
    marquerLus(moi, filOuvert.messages.map((m) => m.id)).then(rafraichir).catch((e: Error) => toast.error(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filOuvert?.rootId, filOuvert?.nonLus, moi]);

  if (!moi) return null;

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto flex items-center gap-2">
          <MessagesSquare className="h-6 w-6 text-primary" />
          <h1 className="text-xl font-semibold uppercase sm:text-2xl">Échanges</h1>
        </div>
        <Button onClick={() => setNouveau(true)} disabled={annuaire.isPending}><PenSquare className="h-4 w-4" />Nouveau message</Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <section className={`rounded-xl border bg-card ${filOuvert ? "hidden lg:block" : ""}`} aria-label="Liste des échanges">
          <div className="flex gap-1 border-b p-2">
            {(["recus", "envoyes"] as const).map((b) => (
              <Button key={b} size="sm" variant={boite === b ? "secondary" : "ghost"} className="flex-1" onClick={() => setBoite(b)}>
                {b === "recus" ? <Inbox className="h-4 w-4" /> : <Send className="h-4 w-4" />}
                {b === "recus" ? "Reçus" : "Envoyés"}
                {b === "recus" && nonLusRecus > 0 && <Badge className="ml-1 h-5 min-w-5 px-1.5">{nonLusRecus}</Badge>}
              </Button>
            ))}
          </div>
          <div className="border-b p-2"><Input placeholder="Rechercher…" value={recherche} onChange={(e) => setRecherche(e.target.value)} /></div>
          <div className="max-h-[calc(100dvh-16rem)] overflow-y-auto">
            {data.isPending ? <p className="p-4 text-sm text-muted-foreground">Chargement…</p>
              : data.isError ? <p className="p-4 text-sm text-destructive">Impossible de charger les échanges.</p>
              : liste.length === 0 ? <p className="p-4 text-sm text-muted-foreground">{boite === "recus" ? "Aucun message reçu." : "Aucun message envoyé."}</p>
              : liste.map((f) => <LigneFil key={f.rootId} fil={f} actif={f.rootId === ouvert} moi={moi} parId={parId} onClick={() => setOuvert(f.rootId)} />)}
          </div>
        </section>

        <section className={`min-w-0 rounded-xl border bg-card ${filOuvert ? "" : "hidden lg:block"}`} aria-label="Discussion">
          {filOuvert ? (
            <FilDiscussion fil={filOuvert} moi={moi} parId={parId} piecesJointes={data.data?.piecesJointes ?? []}
              destinataires={data.data?.destinataires ?? []} onBack={() => setOuvert(null)} onChange={rafraichir}
              onRetire={(rootRetire) => { if (rootRetire) setOuvert(null); rafraichir(); }} />
          ) : (
            <div className="grid min-h-64 place-items-center p-8 text-center text-sm text-muted-foreground">
              <div><MessagesSquare className="mx-auto mb-2 h-8 w-8 opacity-40" />Sélectionnez un échange ou écrivez un nouveau message.</div>
            </div>
          )}
        </section>
      </div>

      <NouveauMessageDialog open={nouveau} onOpenChange={setNouveau} contacts={contacts} moi={moi}
        onSent={(id) => { setBoite("envoyes"); setOuvert(id); rafraichir(); }} />
    </div>
  );
}

function LigneFil({ fil, actif, moi, parId, onClick }: { fil: Fil; actif: boolean; moi: string; parId: Map<string, Contact>; onClick: () => void }) {
  const dernier = fil.messages[fil.messages.length - 1];
  const auteur = fil.root.auteur_id === moi ? "Moi" : nomContact(parId.get(fil.root.auteur_id));
  return (
    <button type="button" onClick={onClick}
      className={`block w-full border-b border-l-4 px-3 py-2.5 text-left transition-colors last:border-b-0 hover:bg-accent/50 ${fil.root.auteur_id === moi ? "border-l-success" : "border-l-info"} ${actif ? "bg-accent" : ""}`}>
      <div className="flex items-center gap-2">
        <span className={`min-w-0 flex-1 truncate text-sm ${fil.nonLus ? "font-bold" : "font-medium"} ${fil.root.auteur_id === moi ? "text-success" : "text-info"}`}>{auteur}</span>
        <span className="shrink-0 text-[11px] text-muted-foreground">{fmt(fil.derniereActivite)}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <span className={`min-w-0 flex-1 truncate text-sm ${fil.nonLus ? "font-semibold" : ""}`}>{fil.root.sujet || "(Sans objet)"}</span>
        {fil.nbPiecesJointes > 0 && <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
        {fil.messages.length > 1 && <span className="shrink-0 text-[11px] text-muted-foreground">{fil.messages.length}</span>}
        {fil.nonLus > 0 && <Badge className="h-5 min-w-5 shrink-0 px-1.5">{fil.nonLus}</Badge>}
      </div>
      <p className="truncate text-xs text-muted-foreground">{dernier.corps || "Pièce jointe"}</p>
    </button>
  );
}

function FilDiscussion({ fil, moi, parId, piecesJointes, destinataires, onBack, onChange, onRetire }: {
  fil: Fil; moi: string; parId: Map<string, Contact>; piecesJointes: EchangePieceJointe[];
  destinataires: { message_id: string; user_id: string; lu_at: string | null }[];
  onBack: () => void; onChange: () => void; onRetire: (rootRetire: boolean) => void;
}) {
  const [reponse, setReponse] = useState<{ a: EchangeMessage; tous: boolean } | null>(null);
  const [corps, setCorps] = useState("");
  const [fichiers, setFichiers] = useState<File[]>([]);
  const [envoi, setEnvoi] = useState<string | null>(null);
  useEffect(() => { setReponse(null); setCorps(""); setFichiers([]); }, [fil.rootId]);

  const pjDe = (id: string) => piecesJointes.filter((p) => p.message_id === id);
  const destDe = (id: string) => destinataires.filter((d) => d.message_id === id);
  const nom = (id: string) => (id === moi ? "Moi" : nomContact(parId.get(id)));
  const autres = fil.participants.filter((p) => p !== moi).length;
  const cibles = reponse ? destinatairesReponse(fil, reponse.a.auteur_id, moi, reponse.tous) : [];

  const ouvrir = (pj: EchangePieceJointe, dl: boolean) => ouvrirPieceJointe(pj, dl).catch((e: Error) => toast.error(e.message));
  const retirer = async (m: EchangeMessage) => {
    const estRacine = m.id === fil.rootId;
    if (!window.confirm(estRacine ? "Retirer ce message ? Il disparaîtra pour tous ses destinataires, avec toutes les réponses." : "Retirer cette réponse pour tous ses destinataires ?")) return;
    try {
      await retirerMessage(m.id, pjDe(m.id).map((p) => p.storage_path));
      toast.success("Message retiré");
      onRetire(estRacine);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Retrait impossible"); }
  };
  const repondre = async () => {
    if (!reponse) return;
    setEnvoi("Envoi…");
    try {
      await envoyerMessage({ auteurId: moi, destinataires: cibles, sujet: null, corps, fichiers, parentId: fil.rootId, onProgress: setEnvoi });
      toast.success("Réponse envoyée");
      setReponse(null); setCorps(""); setFichiers([]);
      onChange();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Envoi impossible"); }
    finally { setEnvoi(null); }
  };

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-2 border-b p-3">
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={onBack} aria-label="Retour à la liste"><ArrowLeft className="h-4 w-4" /></Button>
        <h2 className="min-w-0 flex-1 truncate font-semibold">{fil.root.sujet || "(Sans objet)"}</h2>
        <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground"><Users className="h-3.5 w-3.5" />{fil.participants.length}</span>
      </div>

      <ol className="max-h-[calc(100dvh-22rem)] space-y-3 overflow-y-auto p-3">
        {fil.messages.map((m) => {
          const dests = destDe(m.id);
          const lus = dests.filter((d) => d.lu_at).length;
          const pjs = pjDe(m.id);
          const envoye = m.auteur_id === moi;
          // Reçus à gauche (bleu, police sans empattement) ; envoyés à droite (vert, police à empattement).
          return (
            <li key={m.id} className={`flex ${envoye ? "justify-end" : "justify-start"}`}>
            <div className={`w-full max-w-[85%] rounded-2xl border p-3 shadow-xs ${envoye
              ? "rounded-tr-sm border-success/30 border-r-4 border-r-success bg-success/10 font-serif"
              : "rounded-tl-sm border-info/30 border-l-4 border-l-info bg-info/10 font-sans"}`}>
              <div className={`flex flex-wrap items-baseline gap-x-2 text-sm ${envoye ? "flex-row-reverse" : ""}`}>
                <span className={`font-semibold ${envoye ? "text-success" : "text-info"}`}>{envoye ? "Moi" : nom(m.auteur_id)}</span>
                <span className="text-xs text-muted-foreground">{fmt(m.created_at)}</span>
                <span className={`text-xs text-muted-foreground ${envoye ? "mr-auto" : "ml-auto"}`} title={dests.map((d) => nom(d.user_id)).join(", ")}>
                  À : {dests.length <= 3 ? dests.map((d) => nom(d.user_id)).join(", ") : `${dests.length} destinataires`}
                  {envoye && dests.length > 0 && ` · lu par ${lus}/${dests.length}`}
                </span>
              </div>
              {m.corps && <p className={`mt-2 whitespace-pre-wrap break-words leading-relaxed ${envoye ? "text-right text-[0.95rem]" : "text-sm"}`}>{m.corps}</p>}
              {pjs.length > 0 && (
                <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {pjs.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 rounded-md border bg-card px-2.5 py-1.5 text-sm">
                      <FileText className="h-4 w-4 shrink-0 text-primary" />
                      <span className="min-w-0 flex-1 truncate" title={p.nom}>{p.nom}</span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{tailleLisible(p.taille)}</span>
                      <Button size="icon" variant="ghost" className="h-7 w-7" title="Visionner" aria-label={`Visionner ${p.nom}`} onClick={() => void ouvrir(p, false)}><Eye className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" title="Télécharger" aria-label={`Télécharger ${p.nom}`} onClick={() => void ouvrir(p, true)}><Download className="h-4 w-4" /></Button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-2 flex flex-wrap gap-1">
                {m.auteur_id !== moi && <Button size="sm" variant="ghost" onClick={() => setReponse({ a: m, tous: false })}><Reply className="h-4 w-4" />Répondre</Button>}
                {(autres > 1 || (m.auteur_id === moi && autres === 1)) && <Button size="sm" variant="ghost" onClick={() => setReponse({ a: m, tous: true })}><Users className="h-4 w-4" />{autres > 1 ? "Répondre à tous" : "Répondre"}</Button>}
                {m.auteur_id === moi && <Button size="sm" variant="ghost" className="ml-auto text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => void retirer(m)}><Trash2 className="h-4 w-4" />Retirer</Button>}
              </div>
            </div>
            </li>
          );
        })}
      </ol>

      {reponse && (
        <div className="space-y-2 border-t p-3">
          <p className="text-sm text-muted-foreground">
            Réponse à : <span className="font-medium text-foreground">{cibles.length <= 3 ? cibles.map(nom).join(", ") : `${cibles.length} destinataires`}</span>
          </p>
          <Textarea autoFocus rows={4} maxLength={20000} placeholder="Votre réponse…" value={corps} onChange={(e) => setCorps(e.target.value)} />
          <PiecesJointesInput fichiers={fichiers} onChange={setFichiers} disabled={!!envoi} />
          <div className="flex items-center justify-end gap-2">
            {envoi && <span className="mr-auto text-sm text-muted-foreground">{envoi}</span>}
            <Button variant="ghost" disabled={!!envoi} onClick={() => setReponse(null)}>Annuler</Button>
            <Button disabled={!!envoi || cibles.length === 0 || (!corps.trim() && !fichiers.length)} onClick={() => void repondre()}><Send className="h-4 w-4" />Envoyer</Button>
          </div>
        </div>
      )}
    </div>
  );
}
