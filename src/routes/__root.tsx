import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "sonner";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function isChunkLoadError(error: Error): boolean {
  const msg = String(error?.message ?? "");
  const name = String(error?.name ?? "");
  return (
    name === "ChunkLoadError" ||
    /Loading chunk [\d]+ failed/i.test(msg) ||
    /Loading CSS chunk/i.test(msg) ||
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg)
  );
}

/** Erreur de session (token expiré / rafraîchissement impossible) → renvoyer vers la connexion. */
function isAuthError(error: Error): boolean {
  const msg = String(error?.message ?? "");
  return (
    /\b401\b/.test(msg) ||
    /JWT|PGRST301|Unauthorized|invalid claim|session missing|refresh_token|AuthRetryableFetchError|AuthSessionMissingError/i.test(
      msg,
    )
  );
}

/** Erreur d'hydratation (HTML serveur ancien vs client neuf après déploiement). */
function isHydrationError(error: Error): boolean {
  return /hydrat/i.test(String(error?.message ?? ""));
}

function ErrorComponent({ error: rawError, reset }: { error: unknown; reset: () => void }) {
  const error = rawError as Error;
  console.error(error);
  const router = useRouter();

  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });

    if (typeof window === "undefined") return;

    // Session expirée : rediriger silencieusement vers la connexion en mémorisant la page demandée.
    // Garde-fou : uniquement si aucune session valide, et au plus une fois par 30 s.
    if (isAuthError(error)) {
      const AUTH_KEY = "__chirpedia_auth_redirect__";
      const last = Number(sessionStorage.getItem(AUTH_KEY) || 0);
      if (Date.now() - last < 30_000) return;
      import("@/integrations/supabase/client").then(({ supabase }) =>
        supabase.auth.getSession().then(({ data }) => {
          if (data.session) return; // session valide : erreur de droits, pas de redirection
          sessionStorage.setItem(AUTH_KEY, String(Date.now()));
          const next = encodeURIComponent(window.location.pathname + window.location.search);
          window.location.href = `/auth?next=${next}`;
        }),
      );
      return;
    }

    // Après un déploiement, l'affichage peut mixer un ancien HTML / JS avec du neuf
    // (chunks ou hydratation) : un rechargement unique suffit à tout resynchroniser.
    const RELOAD_KEY = "__chirpedia_chunk_reload__";
    const needsReload = isChunkLoadError(error) || isHydrationError(error);
    if (needsReload) {
      const already = sessionStorage.getItem(RELOAD_KEY);
      const now = Date.now();
      if (!already || now - Number(already) > 30_000) {
        sessionStorage.setItem(RELOAD_KEY, String(now));
        window.location.reload();
      }
    }
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Cette page n'a pas pu être chargée.
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Une erreur s'est produite de notre côté. Vous pouvez essayer d'actualiser la page ou retourner à l'accueil.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              if (typeof window !== "undefined") {
                window.location.reload();
              } else {
                router.invalidate();
                reset();
              }
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Essayer à nouveau
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Retour à l’accueil
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#0a4f8a" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "CHIRPED" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { title: "CHIRPEDIA" },
      { name: "description", content: "Gestion de la chirurgie pédiatrique permettant l’enregistrement des patients, le suivi clinique et opératoire, la gestion des rend" },
      { name: "author", content: "Lovable" },
      { property: "og:title", content: "CHIRPEDIA" },
      { property: "og:description", content: "Gestion de la chirurgie pédiatrique permettant l’enregistrement des patients, le suivi clinique et opératoire, la gestion des rend" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:site", content: "@Lovable" },
      { name: "twitter:title", content: "CHIRPEDIA" },
      { name: "twitter:description", content: "Gestion de la chirurgie pédiatrique permettant l’enregistrement des patients, le suivi clinique et opératoire, la gestion des rend" },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/8840af3b-cf4c-48fa-9fa5-d0100f7d8053" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/8840af3b-cf4c-48fa-9fa5-d0100f7d8053" },
    ],
    links: [
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "icon", type: "image/png", sizes: "192x192", href: "/icon-192.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Sora:wght@500;600;700;800&family=Manrope:wght@400;500;600;700&family=Urbanist:wght@500;600;700;800&family=Epilogue:wght@400;500;600;700&display=swap",
      },
      { rel: "stylesheet", href: appCss },
    ],
    scripts: [
      {
        // CHIRPED a déménagé sur Cloudflare : toute autre adresse publiée (Lovable ou domaine personnalisé) renvoie vers la nouvelle
        // (même chemin). L'aperçu de l'éditeur Lovable (id-preview--, preview--) reste accessible comme sauvegarde.
        children: `(function(){try{var h=location.hostname;var N='chirped.wommatsn.workers.dev';if(h!==N&&!/^(localhost|127\\.0\\.0\\.1)$/.test(h)&&!/^(id-)?preview--/.test(h)&&!/lovableproject\\.com$/.test(h)){location.replace('https://'+N+location.pathname+location.search+location.hash);}}catch(e){}})();`,
      },
      {
        // Aperçu de l'éditeur Lovable = sauvegarde en LECTURE SEULE : bandeau rouge et blocage de toute écriture
        // (ajout, modification, suppression, envoi de fichier) vers la base et le stockage.
        children: `(function(){try{var h=location.hostname;if(!(/^(id-)?preview--/.test(h)||/lovableproject\\.com$/.test(h)))return;document.documentElement.classList.add('chirp-lecture-seule');var st=document.createElement('style');st.textContent="html.chirp-lecture-seule body{padding-top:34px!important}html.chirp-lecture-seule body::before{content:'VERSION DE SAUVEGARDE \\\\2014  LECTURE SEULE \\\\2014  travaillez sur chirped.wommatsn.workers.dev';position:fixed;top:0;left:0;right:0;z-index:2147483647;height:34px;line-height:34px;text-align:center;background:#b91c1c;color:#fff;font:700 13px/34px system-ui,sans-serif;letter-spacing:.3px;pointer-events:none}";document.head.appendChild(st);var f=window.fetch.bind(window);window.fetch=function(input,init){try{var url=typeof input==='string'?input:(input&&input.url)||String(input);var m=((init&&init.method)||(input&&input.method)||'GET').toUpperCase();var w=m!=='GET'&&m!=='HEAD'&&m!=='OPTIONS';var data=/\\/rest\\/v1\\//.test(url)&&!/\\/rest\\/v1\\/rpc\\//.test(url);var stor=/\\/storage\\/v1\\/object\\//.test(url)&&!/\\/storage\\/v1\\/object\\/(sign|list)\\//.test(url);var fn=/\\/_serverFn\\//.test(url)&&/(create|update|delete|reset|set|save|import|upload)/i.test(url);if(w&&(data||stor||fn)){return Promise.resolve(new Response(JSON.stringify({message:'Version de sauvegarde en lecture seule. Utilisez https://chirped.wommatsn.workers.dev',code:'lecture_seule'}),{status:403,headers:{'Content-Type':'application/json'}}));}}catch(e){}return f(input,init);};}catch(e){}})();`,
      },
      {
        children: `(function(){try{var t=localStorage.getItem('chirpedia-theme');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;if(d)document.documentElement.classList.add('dark');}catch(e){}})();`,
      },
      {
        // Les traducteurs intégrés au navigateur modifient le texte de la page : React plante alors
        // (removeChild / insertBefore) et affiche « Cette page n'a pas pu être chargée ». On tolère ces nœuds déplacés.
        children: `(function(){if(typeof Node!=='function'||!Node.prototype||Node.prototype.__chirpGuard)return;Node.prototype.__chirpGuard=true;var rc=Node.prototype.removeChild;Node.prototype.removeChild=function(c){if(c&&c.parentNode!==this){if(c.parentNode)c.parentNode.removeChild(c);return c;}return rc.apply(this,arguments);};var ib=Node.prototype.insertBefore;Node.prototype.insertBefore=function(n,r){if(r&&r.parentNode!==this){return this.appendChild(n);}return ib.apply(this,arguments);};})();`,
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" translate="no" className="notranslate">
      <head>
        <meta name="google" content="notranslate" />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
      <Toaster position="top-right" richColors />
    </QueryClientProvider>
  );
}
