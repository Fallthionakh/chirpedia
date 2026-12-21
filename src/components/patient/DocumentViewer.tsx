import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Download, ExternalLink, Maximize2, RotateCw, X, ZoomIn, ZoomOut, Loader2 } from "lucide-react";

export type ViewerDoc = {
  id: string;
  titre: string | null;
  type: string;
  storage_path: string;
  mime_type: string | null;
  taille: number | null;
  created_at: string;
};

const MIN = 0.1;
const MAX = 12;

function formatSize(n: number | null) {
  if (!n) return "";
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} Ko`;
  return `${(n / 1024 / 1024).toFixed(1)} Mo`;
}

/** Les photos d'iPhone (HEIC) ne s'affichent pas dans Chrome : on les convertit en JPEG dans le navigateur. */
export function isHeic(doc: ViewerDoc) {
  const m = (doc.mime_type ?? "").toLowerCase();
  return m === "image/heic" || m === "image/heif" || /\.(heic|heif)$/i.test(doc.storage_path);
}
export function isImageDoc(doc: ViewerDoc) {
  return (doc.mime_type ?? "").startsWith("image/") || isHeic(doc);
}

type Loaded = { url: string; kind: "image" | "pdf" | "video" | "audio" | "other"; revoke?: boolean };

async function loadDoc(doc: ViewerDoc, getUrl: (d: ViewerDoc) => Promise<string | null>): Promise<Loaded | null> {
  const url = await getUrl(doc);
  if (!url) return null;
  const mime = doc.mime_type ?? "";
  if (isHeic(doc)) {
    try {
      const blob = await (await fetch(url)).blob();
      const { default: heic2any } = await import("heic2any");
      const out = await heic2any({ blob, toType: "image/jpeg", quality: 0.9 });
      const jpg = Array.isArray(out) ? out[0] : out;
      return { url: URL.createObjectURL(jpg), kind: "image", revoke: true };
    } catch {
      return { url, kind: "image" }; // Safari sait afficher le HEIC directement
    }
  }
  if (mime.startsWith("image/")) return { url, kind: "image" };
  if (mime === "application/pdf") return { url, kind: "pdf" };
  if (mime.startsWith("video/")) return { url, kind: "video" };
  if (mime.startsWith("audio/")) return { url, kind: "audio" };
  return { url, kind: "other" };
}

export default function DocumentViewer({
  docs, startIndex, getUrl, onDownload, onClose,
}: {
  docs: ViewerDoc[];
  startIndex: number;
  getUrl: (d: ViewerDoc) => Promise<string | null>;
  onDownload: (d: ViewerDoc) => void;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(startIndex);
  const doc = docs[index];
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  // Vue : échelle, déplacement (px, depuis le centre), rotation (degrés)
  const [scale, setScale] = useState(1);
  const [fit, setFit] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);
  const [rot, setRot] = useState(0);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number; scale: number } | null>(null);
  const view = useRef({ scale: 1, tx: 0, ty: 0 });
  view.current = { scale, tx, ty };

  // Chargement du document courant
  useEffect(() => {
    let alive = true;
    let current: Loaded | null = null;
    setLoading(true); setFailed(false); setLoaded(null); setNatural(null); setRot(0); setTx(0); setTy(0);
    loadDoc(doc, getUrl).then((l) => {
      if (!alive) { if (l?.revoke) URL.revokeObjectURL(l.url); return; }
      current = l;
      if (!l) setFailed(true);
      setLoaded(l);
      setLoading(l?.kind === "image");
    });
    return () => { alive = false; if (current?.revoke) URL.revokeObjectURL(current.url); };
  }, [doc, getUrl]);

  // Taille « ajustée à l'écran » : l'image occupe tout l'espace disponible, même si elle est petite
  const computeFit = useCallback((n = natural, r = rot) => {
    const el = stageRef.current;
    if (!el || !n) return 1;
    const turned = r % 180 !== 0;
    const w = turned ? n.h : n.w;
    const h = turned ? n.w : n.h;
    const pad = window.innerWidth < 640 ? 16 : 48;
    return Math.min((el.clientWidth - pad) / w, (el.clientHeight - pad) / h, 4);
  }, [natural, rot]);

  const resetView = useCallback((n = natural, r = rot) => {
    const f = computeFit(n, r);
    setFit(f); setScale(f); setTx(0); setTy(0);
  }, [computeFit, natural, rot]);

  useEffect(() => {
    const onResize = () => resetView();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [resetView]);

  /** Zoom autour d'un point (coordonnées écran) : ce point reste sous le doigt / la souris. */
  const zoomAt = useCallback((next: number, cx?: number, cy?: number) => {
    const el = stageRef.current;
    const { scale: s, tx: x, ty: y } = view.current;
    const ns = Math.min(MAX, Math.max(MIN, next));
    if (!el) { setScale(ns); return; }
    const r = el.getBoundingClientRect();
    const px = (cx ?? r.left + r.width / 2) - (r.left + r.width / 2);
    const py = (cy ?? r.top + r.height / 2) - (r.top + r.height / 2);
    const k = ns / s;
    setTx(px - (px - x) * k);
    setTy(py - (py - y) * k);
    setScale(ns);
  }, []);

  const go = useCallback((d: number) => {
    if (docs.length < 2) return;
    setIndex((i) => (i + d + docs.length) % docs.length);
  }, [docs.length]);

  const rotate = () => {
    const r = (rot + 90) % 360;
    setRot(r);
    resetView(natural, r);
  };

  // Clavier : Échap, flèches, + / - / 0, R
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "+" || e.key === "=") zoomAt(view.current.scale * 1.25);
      else if (e.key === "-") zoomAt(view.current.scale / 1.25);
      else if (e.key === "0") resetView();
      else if (e.key.toLowerCase() === "r") rotate();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  });

  // Molette : zoom (non passif pour bloquer le défilement de la page)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (loaded?.kind !== "image") return;
      e.preventDefault();
      zoomAt(view.current.scale * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [loaded, zoomAt]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (loaded?.kind !== "image") return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale: view.current.scale };
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, cur);
    if (pointers.current.size === 2 && gesture.current) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt(gesture.current.scale * (d / gesture.current.dist), (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (pointers.current.size === 1) {
      setTx((x) => x + cur.x - prev.x);
      setTy((y) => y + cur.y - prev.y);
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) gesture.current = null;
  };
  const onDoubleClick = (e: React.MouseEvent) => {
    if (loaded?.kind !== "image") return;
    if (view.current.scale > fit * 1.05) resetView();
    else zoomAt(Math.max(fit * 2.5, 1), e.clientX, e.clientY);
  };

  const pct = Math.round(scale * 100);
  const isImg = loaded?.kind === "image";
  const btn = "inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm text-white/90 hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-40";

  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col bg-neutral-950/95 text-white" role="dialog" aria-modal="true" aria-label={doc.titre ?? "Document"}>
      <header className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-black/50 px-3 py-2 sm:px-4">
        <div className="min-w-0 flex-1">
          <div className="truncate text-base font-semibold">{doc.titre || doc.storage_path.split("/").pop()}</div>
          <div className="truncate text-xs text-white/70">
            {doc.type}{doc.taille ? ` · ${formatSize(doc.taille)}` : ""} · {new Date(doc.created_at).toLocaleDateString("fr-FR")}
            {docs.length > 1 && <> · <b className="text-white">{index + 1} / {docs.length}</b></>}
          </div>
        </div>
        {isImg && (
          <div className="flex items-center rounded-xl bg-white/10 p-0.5">
            <button className={btn} onClick={() => zoomAt(scale / 1.25)} aria-label="Dézoomer" title="Dézoomer (−)"><ZoomOut className="h-5 w-5" /></button>
            <button className={`${btn} w-16 tabular-nums`} onClick={() => resetView()} title="Ajuster à l'écran (0)">{pct}%</button>
            <button className={btn} onClick={() => zoomAt(scale * 1.25)} aria-label="Zoomer" title="Zoomer (+)"><ZoomIn className="h-5 w-5" /></button>
            <button className={btn} onClick={() => resetView()} aria-label="Ajuster à l'écran" title="Ajuster à l'écran (0)"><Maximize2 className="h-5 w-5" /></button>
            <button className={btn} onClick={rotate} aria-label="Pivoter" title="Pivoter de 90° (R)"><RotateCw className="h-5 w-5" /></button>
          </div>
        )}
        <button className={btn} onClick={() => onDownload(doc)} title="Télécharger"><Download className="h-5 w-5" /><span className="hidden md:inline">Télécharger</span></button>
        {loaded && <a className={btn} href={loaded.url} target="_blank" rel="noreferrer" title="Ouvrir dans un nouvel onglet"><ExternalLink className="h-5 w-5" /><span className="hidden md:inline">Ouvrir</span></a>}
        <button className={btn} onClick={onClose} aria-label="Fermer" title="Fermer (Échap)"><X className="h-6 w-6" /></button>
      </header>

      <div
        ref={stageRef}
        className={`relative flex-1 overflow-hidden select-none ${isImg ? "cursor-grab active:cursor-grabbing touch-none" : ""}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
      >
        {loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white/80">
            <Loader2 className="h-8 w-8 animate-spin" />
            <span className="text-sm">{isHeic(doc) ? "Conversion de la photo iPhone…" : "Chargement…"}</span>
          </div>
        )}
        {failed && <div className="absolute inset-0 flex items-center justify-center text-white/80">Impossible d'ouvrir ce document.</div>}

        {isImg && loaded && (
          <img
            src={loaded.url}
            alt={doc.titre ?? ""}
            draggable={false}
            onLoad={(e) => {
              const n = { w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight };
              setNatural(n); resetView(n, rot); setLoading(false);
            }}
            onError={() => { setLoading(false); setFailed(true); }}
            className="absolute left-1/2 top-1/2 max-w-none rounded-sm shadow-2xl"
            style={{
              width: natural?.w, height: natural?.h,
              transform: `translate(-50%, -50%) translate(${tx}px, ${ty}px) scale(${scale}) rotate(${rot}deg)`,
              transition: pointers.current.size ? "none" : "transform 120ms ease-out",
              visibility: natural ? "visible" : "hidden",
              imageRendering: scale > 2 ? "auto" : undefined,
            }}
          />
        )}
        {loaded?.kind === "pdf" && <iframe src={loaded.url} className="absolute inset-2 h-[calc(100%-1rem)] w-[calc(100%-1rem)] rounded-md bg-white sm:inset-4 sm:h-[calc(100%-2rem)] sm:w-[calc(100%-2rem)]" title={doc.titre ?? "PDF"} />}
        {loaded?.kind === "video" && <div className="absolute inset-0 flex items-center justify-center p-4"><video src={loaded.url} controls className="max-h-full max-w-full" /></div>}
        {loaded?.kind === "audio" && <div className="absolute inset-0 flex items-center justify-center"><audio src={loaded.url} controls /></div>}
        {loaded?.kind === "other" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center">
            <p>Aperçu non disponible pour ce type de fichier.</p>
            <a href={loaded.url} target="_blank" rel="noreferrer" className="rounded-md bg-white/20 px-4 py-2 text-sm hover:bg-white/30">Ouvrir dans un nouvel onglet</a>
          </div>
        )}

        {docs.length > 1 && (
          <>
            <button onClick={() => go(-1)} onPointerDown={(e) => e.stopPropagation()} aria-label="Document précédent" className="absolute left-2 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 hover:bg-black/80 sm:left-4"><ChevronLeft className="h-7 w-7" /></button>
            <button onClick={() => go(1)} onPointerDown={(e) => e.stopPropagation()} aria-label="Document suivant" className="absolute right-2 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 hover:bg-black/80 sm:right-4"><ChevronRight className="h-7 w-7" /></button>
          </>
        )}

        {isImg && !loading && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-4 py-1.5 text-center text-xs text-white/80">
            <span className="hidden sm:inline">Molette pour zoomer · glisser pour déplacer · double-clic pour agrandir</span>
            <span className="sm:hidden">Pincez pour zoomer · glissez pour déplacer</span>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
