import { useEffect, useRef, useState } from "react";
import { FileText, Mic, Music, Paperclip, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export type Piece = { id: string; type: "audio" | "document"; fichier: File; url: string; duree?: number };

const BUCKET = "whatsapp-pieces";
const TAILLE_MAX = 25 * 1024 * 1024;

function taille(n: number) {
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} Ko` : `${(n / 1024 / 1024).toFixed(1)} Mo`;
}

function codeCourt() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const octets = crypto.getRandomValues(new Uint8Array(10));
  return [...octets].map((b) => alphabet[b % alphabet.length]).join("");
}

/**
 * Envoie les pièces jointes dans l'espace privé « whatsapp-pieces » et renvoie le texte à ajouter au message :
 * un lien court par fichier (https://…/f/<code>, valable 30 jours) vers une page qui lit l'audio ou montre le document.
 * WhatsApp ne permet pas de joindre un fichier par lien wa.me.
 */
export async function televerserPieces(pieces: Piece[]): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("Session expirée : reconnectez-vous");
  const origine = /workers\.dev$|localhost/.test(window.location.hostname) ? window.location.origin : "https://chirped.wommatsn.workers.dev";
  const lignes: string[] = [];
  for (const p of pieces) {
    const ext = (p.fichier.name.split(".").pop() || (p.type === "audio" ? "webm" : "bin")).toLowerCase().replace(/[^a-z0-9]/g, "");
    const chemin = `${u.user.id}/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(chemin, p.fichier, { contentType: p.fichier.type || undefined, upsert: false });
    if (error) throw new Error(`Envoi de « ${p.fichier.name} » impossible : ${error.message}`);
    const code = codeCourt();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: e2 } = await (supabase.from("whatsapp_liens" as never) as any).insert({ code, chemin, nom: p.fichier.name, type: p.type, mime: p.fichier.type || null, taille: p.fichier.size, duree: p.duree ? Math.round(p.duree) : null, cree_par: u.user.id });
    if (e2) throw new Error("Création du lien impossible");
    const lien = `${origine}/f/${code}`;
    lignes.push(p.type === "audio" ? `▶ Message vocal${p.duree ? ` (${Math.floor(p.duree / 60)}:${String(Math.round(p.duree % 60)).padStart(2, "0")})` : ""} :\n${lien}` : `Document « ${p.fichier.name} » :\n${lien}`);
  }
  return lignes.join("\n\n");
}

function choisirTypeAudio() {
  // MP4 d'abord : lisible aussi sur iPhone
  const types = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
  return types.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) ?? "";
}

export function PiecesJointes({ pieces, onChange }: { pieces: Piece[]; onChange: (p: Piece[]) => void }) {
  const [enregistre, setEnregistre] = useState(false);
  const [secondes, setSecondes] = useState(0);
  const recRef = useRef<MediaRecorder | null>(null);
  const morceaux = useRef<Blob[]>([]);
  const minuterie = useRef<number | null>(null);
  const debut = useRef(0);
  const audioInput = useRef<HTMLInputElement>(null);
  const docInput = useRef<HTMLInputElement>(null);
  const piecesRef = useRef(pieces);
  piecesRef.current = pieces;

  useEffect(() => () => {
    recRef.current?.stream.getTracks().forEach((t) => t.stop());
    if (minuterie.current) window.clearInterval(minuterie.current);
  }, []);

  const ajouter = (fichier: File, type: Piece["type"], dureeConnue?: number) => {
    if (fichier.size > TAILLE_MAX) return toast.error(`« ${fichier.name} » dépasse 25 Mo`);
    const piece: Piece = { id: crypto.randomUUID(), type, fichier, url: URL.createObjectURL(fichier), duree: dureeConnue };
    onChange([...piecesRef.current, piece]);
    if (type === "audio" && !dureeConnue) {
      // Durée d'un fichier audio choisi : lue dans ses métadonnées
      const a = new Audio();
      a.preload = "metadata";
      a.onloadedmetadata = () => {
        if (Number.isFinite(a.duration) && a.duration > 0) onChange(piecesRef.current.map((x) => x.id === piece.id ? { ...x, duree: a.duration } : x));
      };
      a.src = piece.url;
    }
  };
  const retirer = (id: string) => {
    const p = pieces.find((x) => x.id === id);
    if (p) URL.revokeObjectURL(p.url);
    onChange(pieces.filter((x) => x.id !== id));
  };

  const demarrer = async () => {
    try {
      const flux = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = choisirTypeAudio();
      const rec = new MediaRecorder(flux, mime ? { mimeType: mime } : undefined);
      morceaux.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) morceaux.current.push(e.data); };
      rec.onstop = () => {
        flux.getTracks().forEach((t) => t.stop());
        const type = rec.mimeType || "audio/webm";
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        const blob = new Blob(morceaux.current, { type });
        const nom = `message-vocal-${new Date().toLocaleTimeString("fr-FR").replace(/:/g, "h").slice(0, 5)}.${ext}`;
        if (blob.size) ajouter(new File([blob], nom, { type: type.split(";")[0] }), "audio", Math.max(1, (Date.now() - debut.current) / 1000));
      };
      rec.start();
      debut.current = Date.now();
      recRef.current = rec;
      setSecondes(0); setEnregistre(true);
      minuterie.current = window.setInterval(() => setSecondes((s) => s + 1), 1000);
    } catch {
      toast.error("Micro inaccessible : autorisez le micro dans le navigateur, ou choisissez un fichier audio.");
    }
  };
  const arreter = () => {
    recRef.current?.stop();
    recRef.current = null;
    setEnregistre(false);
    if (minuterie.current) { window.clearInterval(minuterie.current); minuterie.current = null; }
  };

  const btn = "inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium hover:bg-accent disabled:opacity-50";
  return (
    <div className="space-y-2 rounded-md border border-dashed p-3">
      <span className="block text-xs font-medium">Pièces jointes (facultatif) : audio, document</span>
      <div className="flex flex-wrap gap-2">
        {enregistre ? (
          <button type="button" onClick={arreter} className="inline-flex items-center gap-1.5 rounded-md bg-destructive px-3 py-2 text-xs font-medium text-destructive-foreground">
            <Square className="h-3.5 w-3.5" />Arrêter ({Math.floor(secondes / 60)}:{String(secondes % 60).padStart(2, "0")})
            <span className="ml-1 h-2 w-2 animate-pulse rounded-full bg-white" />
          </button>
        ) : (
          <button type="button" onClick={demarrer} className={btn}><Mic className="h-3.5 w-3.5 text-[#1f8f4e]" />Enregistrer un audio</button>
        )}
        <button type="button" onClick={() => audioInput.current?.click()} disabled={enregistre} className={btn}><Music className="h-3.5 w-3.5" />Fichier audio</button>
        <button type="button" onClick={() => docInput.current?.click()} disabled={enregistre} className={btn}><Paperclip className="h-3.5 w-3.5" />Ajouter un document</button>
        <input ref={audioInput} type="file" accept="audio/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) ajouter(f, "audio"); e.target.value = ""; }} />
        <input ref={docInput} type="file" multiple accept="application/pdf,image/*,.doc,.docx,.xls,.xlsx,.txt" hidden onChange={(e) => { [...(e.target.files ?? [])].forEach((f) => ajouter(f, "document")); e.target.value = ""; }} />
      </div>
      {pieces.length > 0 && (
        <ul className="space-y-1.5">
          {pieces.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-md bg-secondary/50 px-2 py-1.5 text-xs">
              {p.type === "audio" ? <Mic className="h-3.5 w-3.5 shrink-0 text-[#1f8f4e]" /> : <FileText className="h-3.5 w-3.5 shrink-0" />}
              <span className="min-w-0 flex-1 truncate">{p.fichier.name} · {taille(p.fichier.size)}</span>
              {p.type === "audio" && <audio src={p.url} controls className="h-8 max-w-[220px]" />}
              <button type="button" onClick={() => retirer(p.id)} aria-label={`Retirer ${p.fichier.name}`} className="rounded p-1 text-destructive hover:bg-destructive/10"><Trash2 className="h-3.5 w-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[11px] leading-snug text-muted-foreground">
        Un lien court (valable 30 jours) est ajouté au message pour chaque fichier : la famille l'ouvre pour écouter l'audio ou voir le document. Sur téléphone, le bouton « Partager les fichiers » permet aussi de les envoyer directement dans WhatsApp.
      </p>
    </div>
  );
}
