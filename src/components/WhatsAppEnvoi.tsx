import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Check, CheckCircle2, ChevronLeft, Copy, ExternalLink, Loader2, Search, Send, Share2 } from "lucide-react";
import { PiecesJointes, televerserPieces, type Piece } from "@/components/WhatsAppPieces";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatDate } from "@/lib/medical";
import { MODELES_WHATSAPP, afficherNumero, lienWhatsApp, normaliserNumeroWhatsApp, remplirMessage } from "@/lib/whatsapp";

/**
 * Audio et documents joints : masqués en attendant l'API WhatsApp Business (décision du 25/12/2026).
 * Passer à true pour les réactiver ; le code, l'espace de stockage et les liens /f restent en place.
 */
const PIECES_JOINTES_ACTIVES = false;

/** Un patient proposé dans la liste, avec le contexte de la page (date de RDV, etc.). */
export type WhatsAppCandidat = {
  patientId: string;
  date?: string | null; // AAAA-MM-JJ
  heure?: string | null; // HH:MM[:SS]
  contexte?: string | null; // petite précision affichée sous le nom
};

type Destinataire = WhatsAppCandidat & {
  cle: string;
  prenom: string; nom: string; dossier: string | null;
  numero: string | null; source: "parent" | "urgence" | null;
  recherche: string; // texte de recherche préparé une seule fois
};

const normaliser = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function WhatsAppIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 18.15h-.01a8.23 8.23 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.25-8.23 2.2 0 4.27.86 5.83 2.42a8.18 8.18 0 0 1 2.41 5.83c0 4.54-3.7 8.22-8.24 8.22Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.43-.06-.13-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48a.92.92 0 0 0-.67.31c-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.24 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.1-.23-.16-.48-.29Z" />
    </svg>
  );
}

/** Bouton WhatsApp à placer au-dessus d'une liste : ouvre le choix des patients puis l'envoi. */
export function WhatsAppBouton({ candidats, modele = "libre", titre = "Contacter par WhatsApp", direct = false }: {
  candidats: WhatsAppCandidat[];
  modele?: string;
  titre?: string;
  /** Fiche d'un seul patient : on passe directement au message. */
  direct?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={candidats.length === 0}
        title={titre}
        aria-label={titre}
        className="inline-flex h-9 items-center gap-2 rounded-md bg-[#1f8f4e] px-3 text-sm font-medium text-white shadow-sm hover:bg-[#187540] disabled:opacity-50"
      >
        <WhatsAppIcon className="h-5 w-5" />
        <span className="hidden sm:inline">WhatsApp</span>
      </button>
      {open && <WhatsAppDialog candidats={candidats} modeleInitial={modele} direct={direct} onClose={() => setOpen(false)} />}
    </>
  );
}

function WhatsAppDialog({ candidats, modeleInitial, direct, onClose }: { candidats: WhatsAppCandidat[]; modeleInitial: string; direct: boolean; onClose: () => void }) {
  const [etape, setEtape] = useState<"choix" | "message" | "envoi">("choix");
  const [liste, setListe] = useState<Destinataire[] | null>(null);
  const [q, setQ] = useState("");
  const [choisis, setChoisis] = useState<Set<string>>(new Set());
  const [modeleId, setModeleId] = useState(modeleInitial);
  const [texte, setTexte] = useState(() => (MODELES_WHATSAPP.find((m) => m.id === modeleInitial) ?? MODELES_WHATSAPP[0]).texte);
  const [envoyes, setEnvoyes] = useState<Set<string>>(new Set());
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [liens, setLiens] = useState<string>(""); // texte ajouté au message : liens des pièces jointes
  const [televersement, setTeleversement] = useState(false);

  // Chargement des noms et numéros (téléphone du parent, sinon numéro d'urgence)
  useEffect(() => {
    let alive = true;
    (async () => {
      const ids = [...new Set(candidats.map((c) => c.patientId))];
      const infos = new Map<string, { prenom: string; nom: string; numero_dossier: string | null; telephone_parent: string | null; telephone_urgence: string | null }>();
      // Lots de 150 identifiants chargés en parallèle (rapide même pour toute la liste des patients)
      const lots: string[][] = [];
      for (let i = 0; i < ids.length; i += 150) lots.push(ids.slice(i, i + 150));
      const reponses = await Promise.all(lots.map((lot) => supabase.from("patients")
        .select("id,prenom,nom,numero_dossier,telephone_parent,telephone_urgence")
        .in("id", lot)));
      if (reponses.some((r) => r.error)) toast.error("Impossible de charger certains numéros");
      for (const r of reponses) for (const p of (r.data ?? []) as { id: string; prenom: string; nom: string; numero_dossier: string | null; telephone_parent: string | null; telephone_urgence: string | null }[]) infos.set(p.id, p);
      if (!alive) return;
      const vus = new Set<string>();
      const out: Destinataire[] = [];
      candidats.forEach((c, i) => {
        const p = infos.get(c.patientId);
        if (!p) return;
        const cle = `${c.patientId}|${c.date ?? ""}|${c.heure ?? ""}`;
        if (vus.has(cle)) return;
        vus.add(cle);
        const np = normaliserNumeroWhatsApp(p.telephone_parent);
        const nu = np ? null : normaliserNumeroWhatsApp(p.telephone_urgence);
        const numero = np ?? nu;
        const texteRecherche = normaliser(`${p.prenom} ${p.nom} ${p.numero_dossier ?? ""} ${c.contexte ?? ""}`);
        out.push({ ...c, cle: cle || String(i), prenom: p.prenom, nom: p.nom, dossier: p.numero_dossier, numero, source: np ? "parent" : nu ? "urgence" : null, recherche: `${texteRecherche} ${numero ?? ""} ${(numero ?? "").slice(3)}` });
      });
      setListe(out);
      if (direct) {
        const ok = out.filter((d) => d.numero);
        if (ok.length) { setChoisis(new Set(ok.map((d) => d.cle))); setEtape("message"); }
        else toast.error("Ce patient n'a pas de numéro WhatsApp valide (téléphone du parent ou d'urgence).");
      }
    })();
    return () => { alive = false; };
    // La liste est figée à l'ouverture de la fenêtre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const qDiffere = useDeferredValue(q); // la saisie reste fluide pendant le filtrage
  const filtres = useMemo(() => {
    if (!liste) return [];
    const mots = normaliser(qDiffere).split(/\s+/).map((m) => m.replace(/^\+/, "")).filter(Boolean);
    if (!mots.length) return liste;
    // Chaque mot doit être trouvé, dans n'importe quel ordre (« test clinique » trouve « CLINIQUE TEST »)
    return liste.filter((d) => mots.every((m) => d.recherche.includes(m)));
  }, [liste, qDiffere]);
  const joignables = filtres.filter((d) => d.numero);
  const selection = (liste ?? []).filter((d) => choisis.has(d.cle));
  const toutCoche = joignables.length > 0 && joignables.every((d) => choisis.has(d.cle));

  const basculer = (cle: string) => setChoisis((s) => { const n = new Set(s); if (n.has(cle)) n.delete(cle); else n.add(cle); return n; });
  const toutBasculer = () => setChoisis((s) => {
    const n = new Set(s);
    if (toutCoche) joignables.forEach((d) => n.delete(d.cle)); else joignables.forEach((d) => n.add(d.cle));
    return n;
  });

  const messagePour = (d: Destinataire, avecLiens = liens) => {
    const corps = remplirMessage(texte, {
      prenom: d.prenom, nom: d.nom, dossier: d.dossier,
      date: d.date ? formatDate(d.date) : "", heure: d.heure ? d.heure.slice(0, 5) : "",
    });
    return avecLiens ? `${corps}\n\n${avecLiens}` : corps;
  };

  const ouvrir = (d: Destinataire) => {
    if (!d.numero) return;
    window.open(lienWhatsApp(d.numero, messagePour(d)), "chirped-whatsapp");
    attendreRetour.current = true;
    setEnvoyes((s) => new Set(s).add(d.cle));
  };

  const commencerEnvoi = async () => {
    if (!texte.trim()) return toast.error("Écrivez le message");
    let ajout = liens;
    if (pieces.length && !liens) {
      setTeleversement(true);
      try { ajout = await televerserPieces(pieces); setLiens(ajout); }
      catch (e) { toast.error(e instanceof Error ? e.message : "Envoi des pièces jointes impossible"); return; }
      finally { setTeleversement(false); }
    }
    if (selection.length === 1) {
      const d = selection[0];
      if (d.numero) { window.open(lienWhatsApp(d.numero, messagePour(d, ajout)), "chirped-whatsapp"); attendreRetour.current = true; }
      setEnvoyes(new Set([d.cle]));
    }
    setEtape("envoi");
  };

  // Sur téléphone : partager directement les fichiers (audio, document) dans WhatsApp
  const peutPartagerFichiers = typeof navigator !== "undefined" && !!navigator.canShare && pieces.length > 0
    && navigator.canShare({ files: pieces.map((p) => p.fichier) });
  const partagerFichiers = async (d?: Destinataire) => {
    try {
      await navigator.share({ files: pieces.map((p) => p.fichier), text: d ? messagePour(d, "") : remplirMessage(texte, {}) });
    } catch { /* partage annulé */ }
  };

  const prochain = selection.find((d) => !envoyes.has(d.cle));

  // Retour depuis WhatsApp : quand l'utilisateur revient dans CHIRPED après le dernier envoi, on referme
  // la fenêtre et il retrouve la page d'origine (liste, fiche…). Pour un envoi groupé, il revient au suivant.
  const attendreRetour = useRef(false);
  const toutEnvoye = etape === "envoi" && selection.length > 0 && !prochain;
  useEffect(() => {
    if (!toutEnvoye) return;
    const retour = () => {
      if (document.visibilityState !== "visible" || !attendreRetour.current) return;
      attendreRetour.current = false;
      toast.success(selection.length > 1 ? `${selection.length} messages WhatsApp préparés` : "Message WhatsApp préparé");
      onClose();
    };
    window.addEventListener("focus", retour);
    document.addEventListener("visibilitychange", retour);
    return () => { window.removeEventListener("focus", retour); document.removeEventListener("visibilitychange", retour); };
  }, [toutEnvoye, selection.length, onClose]);
  const copier = async (t: string, quoi: string) => {
    try { await navigator.clipboard.writeText(t); toast.success(`${quoi} copié`); } catch { toast.error("Copie impossible"); }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[92vh] max-w-2xl flex-col gap-0 p-0">
        <DialogHeader className="border-b px-5 py-4">
          <DialogTitle className="flex items-center gap-2 text-[#1f8f4e]">
            <WhatsAppIcon className="h-6 w-6" />
            {etape === "choix" ? "1. Choisir le ou les patients" : etape === "message" ? "2. Écrire le message" : "3. Envoyer"}
          </DialogTitle>
        </DialogHeader>

        {etape === "choix" && (
          <>
            <div className="space-y-2 border-b px-5 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher : nom, n° de dossier, téléphone…" className="h-10 w-full rounded-md border bg-background pl-9 pr-3 text-sm" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <label className="inline-flex cursor-pointer items-center gap-2 font-medium">
                  <input type="checkbox" checked={toutCoche} onChange={toutBasculer} disabled={joignables.length === 0} className="h-4 w-4 accent-[#1f8f4e]" />
                  Tout sélectionner ({joignables.length}{q ? " affichés" : ""})
                </label>
                <span className="rounded-full bg-[#1f8f4e]/10 px-3 py-1 text-xs font-semibold text-[#1f8f4e]">{choisis.size} sélectionné{choisis.size > 1 ? "s" : ""}</span>
              </div>
            </div>
            <div className="min-h-[200px] flex-1 overflow-y-auto">
              {!liste && <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Chargement des numéros…</div>}
              {liste && filtres.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">Aucun patient.</p>}
              <ul className="divide-y">
                {filtres.slice(0, 150).map((d) => (
                  <li key={d.cle}>
                    <label className={`flex items-center gap-3 px-5 py-2.5 ${d.numero ? "cursor-pointer hover:bg-accent/40" : "opacity-60"}`}>
                      <input type="checkbox" disabled={!d.numero} checked={choisis.has(d.cle)} onChange={() => basculer(d.cle)} className="h-4 w-4 accent-[#1f8f4e]" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{d.prenom} {d.nom} <span className="font-mono text-xs text-muted-foreground">{d.dossier}</span></div>
                        <div className="truncate text-xs text-muted-foreground">
                          {d.numero ? <>{afficherNumero(d.numero)}{d.source === "urgence" ? " (n° d'urgence)" : ""}</> : <span className="text-destructive">Pas de numéro WhatsApp valide</span>}
                          {d.contexte ? ` · ${d.contexte}` : ""}
                        </div>
                      </div>
                    </label>
                  </li>
                ))}
              </ul>
              {filtres.length > 150 && <p className="px-5 py-3 text-center text-xs text-muted-foreground">150 premiers affichés sur {filtres.length} : tapez un nom ou un n° de dossier pour affiner (« Tout sélectionner » prend tous les patients trouvés).</p>}
            </div>
            <div className="flex justify-end gap-2 border-t px-5 py-3">
              <button onClick={onClose} className="rounded-md border px-4 py-2 text-sm">Annuler</button>
              <button disabled={choisis.size === 0} onClick={() => setEtape("message")} className="rounded-md bg-[#1f8f4e] px-4 py-2 text-sm font-medium text-white hover:bg-[#187540] disabled:opacity-50">Suivant : le message</button>
            </div>
          </>
        )}

        {etape === "message" && (
          <>
            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4 text-sm">
              <label className="block">
                <span className="mb-1 block text-xs font-medium">Modèle</span>
                <select value={modeleId} onChange={(e) => { setModeleId(e.target.value); setTexte((MODELES_WHATSAPP.find((m) => m.id === e.target.value) ?? MODELES_WHATSAPP[0]).texte); }} className="h-10 w-full rounded-md border bg-background px-3">
                  {MODELES_WHATSAPP.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium">Message (modifiable)</span>
                <textarea value={texte} onChange={(e) => setTexte(e.target.value)} rows={8} className="w-full rounded-md border bg-background px-3 py-2 leading-relaxed" />
              </label>
              <p className="text-xs text-muted-foreground">
                Remplis automatiquement pour chaque patient : <code>{"{prenom}"}</code> <code>{"{nom}"}</code> <code>{"{dossier}"}</code> <code>{"{date}"}</code> <code>{"{heure}"}</code>.
                Par confidentialité, n'écrivez pas de diagnostic dans un message WhatsApp.
              </p>
              {PIECES_JOINTES_ACTIVES && <PiecesJointes pieces={pieces} onChange={(p) => { setPieces(p); setLiens(""); }} />}
              {selection[0] && (
                <div>
                  <span className="mb-1 block text-xs font-medium">Aperçu pour {selection[0].prenom} {selection[0].nom}</span>
                  <div className="whitespace-pre-line rounded-lg rounded-tl-none bg-[#dcf8c6] px-3 py-2 text-[13px] leading-relaxed text-[#111b21] shadow-sm">{messagePour(selection[0], pieces.length ? pieces.map((p) => p.type === "audio" ? "▶ Message vocal :\nchirped.wommatsn.workers.dev/f/…" : `Document « ${p.fichier.name} » :\nchirped.wommatsn.workers.dev/f/…`).join("\n\n") : "")}</div>
                </div>
              )}
            </div>
            <div className="flex justify-between gap-2 border-t px-5 py-3">
              <button onClick={() => setEtape("choix")} className="inline-flex items-center gap-1 rounded-md border px-3 py-2 text-sm"><ChevronLeft className="h-4 w-4" />Retour</button>
              <button onClick={commencerEnvoi} disabled={televersement} className="inline-flex items-center gap-2 rounded-md bg-[#1f8f4e] px-4 py-2 text-sm font-medium text-white hover:bg-[#187540] disabled:opacity-60">
                {televersement ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {televersement ? "Préparation des pièces jointes…" : selection.length === 1 ? "Ouvrir WhatsApp" : `Envoyer à ${selection.length} patients`}
              </button>
            </div>
          </>
        )}

        {etape === "envoi" && (
          <>
            <div className="space-y-2 border-b px-5 py-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span><b>{envoyes.size}</b> / {selection.length} ouverts dans WhatsApp</span>
                <div className="h-2 w-40 overflow-hidden rounded-full bg-muted"><div className="h-full bg-[#1f8f4e] transition-all" style={{ width: `${(envoyes.size / selection.length) * 100}%` }} /></div>
              </div>
              <p className="text-xs text-muted-foreground">
                Cliquez sur « Envoyer au suivant » : WhatsApp s'ouvre avec le message déjà écrit, appuyez sur Envoyer dans WhatsApp, puis revenez ici pour le suivant.
              </p>
              {prochain ? (
                <button onClick={() => ouvrir(prochain)} className="flex w-full items-center justify-center gap-2 rounded-md bg-[#1f8f4e] px-4 py-3 font-medium text-white hover:bg-[#187540]">
                  <WhatsAppIcon className="h-5 w-5" />Envoyer au suivant : {prochain.prenom} {prochain.nom}
                </button>
              ) : (
                <div className="flex items-center justify-center gap-2 rounded-md bg-[#1f8f4e]/10 px-4 py-3 font-medium text-[#1f8f4e]"><CheckCircle2 className="h-5 w-5" />Tous les messages ont été ouverts</div>
              )}
            </div>
            <ul className="flex-1 divide-y overflow-y-auto">
              {selection.map((d) => (
                <li key={d.cle} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                  {envoyes.has(d.cle) ? <Check className="h-4 w-4 shrink-0 text-[#1f8f4e]" /> : <span className="h-4 w-4 shrink-0 rounded-full border" />}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{d.prenom} {d.nom}</div>
                    <div className="truncate text-xs text-muted-foreground">{d.numero && afficherNumero(d.numero)}{d.contexte ? ` · ${d.contexte}` : ""}</div>
                  </div>
                  <button onClick={() => ouvrir(d)} className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs hover:bg-accent"><ExternalLink className="h-3.5 w-3.5" />{envoyes.has(d.cle) ? "Rouvrir" : "Envoyer"}</button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap justify-between gap-2 border-t px-5 py-3">
              <div className="flex flex-wrap gap-2">
                {peutPartagerFichiers && <button onClick={() => partagerFichiers(selection.length === 1 ? selection[0] : undefined)} className="inline-flex items-center gap-1 rounded-md border border-[#1f8f4e] px-3 py-2 text-xs text-[#1f8f4e]"><Share2 className="h-3.5 w-3.5" />Partager les fichiers (téléphone)</button>}
                <button onClick={() => copier(selection.map((d) => d.numero && `+${d.numero}`).filter(Boolean).join("\n"), "Numéros")} className="inline-flex items-center gap-1 rounded-md border px-3 py-2 text-xs"><Copy className="h-3.5 w-3.5" />Copier les numéros</button>
                <button onClick={() => copier([remplirMessage(texte, {}), liens].filter(Boolean).join("\n\n"), "Message")} className="inline-flex items-center gap-1 rounded-md border px-3 py-2 text-xs"><Copy className="h-3.5 w-3.5" />Copier le message</button>
              </div>
              <button onClick={onClose} className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Terminer</button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
