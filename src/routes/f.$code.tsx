import { createFileRoute } from "@tanstack/react-router";
import { Download, FileText, Headphones, Stethoscope } from "lucide-react";
import { lireLienWhatsApp } from "@/lib/whatsapp-liens.functions";

// Page publique ouverte depuis un message WhatsApp : écoute d'un message vocal ou téléchargement d'un document.
export const Route = createFileRoute("/f/$code")({
  loader: ({ params }) => lireLienWhatsApp({ data: { code: params.code } }).catch(() => ({ ok: false as const, raison: "introuvable" as const })),
  head: ({ loaderData }) => {
    const d = loaderData;
    const site = "https://chirped.wommatsn.workers.dev";
    const titre = d?.ok
      ? d.type === "audio" ? `Message vocal${d.duree ? " · " + duree(d.duree) : ""}` : `${d.nom}${d.taille ? " · " + taille(d.taille) : ""}`
      : "Chirurgie pédiatrique — CHR de Thiès";
    const desc = d?.ok
      ? `Service de Chirurgie pédiatrique — CHR de Thiès. ${d.type === "audio" ? "Appuyez pour écouter." : "Appuyez pour ouvrir ou télécharger."}`
      : "Lien du service de Chirurgie pédiatrique du CHR de Thiès.";
    // Aperçu WhatsApp : la vraie photo pour une image, sinon une vignette « lecteur audio » ou « document »
    const image = d?.ok && (d.mime ?? "").startsWith("image/") ? d.url
      : `${site}/og/${d?.ok && d.type === "audio" ? "whatsapp-audio" : "whatsapp-document"}.png`;
    return {
      meta: [
        { title: titre },
        { name: "description", content: desc },
        { name: "robots", content: "noindex, nofollow" },
        { property: "og:site_name", content: "CHIRPED · CHR de Thiès" },
        { property: "og:title", content: titre },
        { property: "og:description", content: desc },
        { property: "og:type", content: "website" },
        { property: "og:image", content: image },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: PieceWhatsApp,
});

function duree(s: number) {
  return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
}

function taille(n: number | null) {
  if (!n) return "";
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} Ko` : `${(n / 1024 / 1024).toFixed(1)} Mo`;
}

function PieceWhatsApp() {
  const d = Route.useLoaderData();
  const estImage = d.ok && (d.mime ?? "").startsWith("image/");
  const estPdf = d.ok && d.mime === "application/pdf";
  return (
    <div className="min-h-screen bg-[#eef6f1] px-4 py-8 text-[#0b2540]">
      <div className="mx-auto w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-xl">
        <div className="flex items-center gap-3 bg-[#0a4f8a] px-5 py-4 text-white">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white"><Stethoscope className="h-6 w-6 text-[#0a4f8a]" /></div>
          <div>
            <div className="font-bold tracking-wide">CHIRPED</div>
            <div className="text-xs text-white/80">Chirurgie pédiatrique · CHR de Thiès</div>
          </div>
        </div>

        <div className="space-y-5 p-6">
          {!d.ok && (
            <div className="space-y-2 text-center">
              <p className="text-lg font-semibold">{d.raison === "expire" ? "Ce lien a expiré" : "Lien introuvable"}</p>
              <p className="text-sm text-slate-600">Merci de contacter le service de Chirurgie pédiatrique du CHR de Thiès.</p>
            </div>
          )}

          {d.ok && d.type === "audio" && (
            <>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#1f8f4e]/10"><Headphones className="h-6 w-6 text-[#1f8f4e]" /></div>
                <div>
                  <p className="text-lg font-semibold">Message vocal</p>
                  <p className="text-sm text-slate-600">Appuyez sur ▶ pour écouter{d.duree ? ` · ${duree(d.duree)}` : ""}</p>
                </div>
              </div>
              <audio src={d.url} controls preload="metadata" className="w-full" />
              <a href={d.url} download={d.nom} className="flex items-center justify-center gap-2 text-sm text-[#0a4f8a] underline">Le son ne marche pas ? Télécharger l'audio</a>
            </>
          )}

          {d.ok && d.type === "document" && (
            <>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#0a4f8a]/10"><FileText className="h-6 w-6 text-[#0a4f8a]" /></div>
                <div className="min-w-0">
                  <p className="truncate text-lg font-semibold">{d.nom}</p>
                  <p className="text-sm text-slate-600">Document envoyé par le service {taille(d.taille) && `· ${taille(d.taille)}`}</p>
                </div>
              </div>
              {estImage && <img src={d.url} alt={d.nom} className="w-full rounded-xl border" />}
              {estPdf && <iframe src={d.url} title={d.nom} className="h-[60vh] w-full rounded-xl border" />}
              <a href={d.url} download={d.nom} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1f8f4e] px-4 py-3 font-semibold text-white">
                <Download className="h-5 w-5" />Télécharger
              </a>
            </>
          )}
        </div>
        <p className="border-t px-6 py-3 text-center text-[11px] text-slate-500">
          Document confidentiel destiné à la famille du patient. Merci de ne pas le transférer.
        </p>
      </div>
    </div>
  );
}
