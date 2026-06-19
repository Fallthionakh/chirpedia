import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/confidentialite")({
  head: () => ({
    meta: [
      { title: "Confidentialité & sécurité — CHIRPED" },
      {
        name: "description",
        content:
          "Informations sur la sécurité, la confidentialité et le traitement des données dans l'application CHIRPED.",
      },
      { property: "og:title", content: "Confidentialité & sécurité — CHIRPED" },
      {
        property: "og:description",
        content:
          "Comment CHIRPED protège les données patients : accès restreint, journalisation, hébergement et responsabilités partagées.",
      },
    ],
  }),
  component: TrustPage,
});

function TrustPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-6 py-12">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Confidentialité & sécurité</h1>
        <p className="text-sm text-muted-foreground">
          Cette page est maintenue par l'équipe CHIRPED pour répondre aux questions courantes sur
          la sécurité et la confidentialité de l'application. Elle décrit les contrôles
          actuellement activés et ne constitue ni une certification ni une vérification
          indépendante.
        </p>
      </header>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Accès & authentification</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Authentification par email et mot de passe ; aucune inscription publique.</li>
          <li>Création de comptes effectuée uniquement par un administrateur.</li>
          <li>
            Contrôle d'accès basé sur les rôles (chirurgien, anesthésiste, infirmier,
            secrétaire, radiologie, archiviste, administrateur).
          </li>
          <li>
            Protection contre les mots de passe compromis activée (vérification HaveIBeenPwned).
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Protection des données</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>
            Les données patients sont stockées dans la base et protégées par des règles d'accès
            (RLS) appliquées côté serveur.
          </li>
          <li>
            Les fichiers d'examens sont stockés dans un espace privé et servis via des URLs
            signées à durée limitée.
          </li>
          <li>
            Les actions sensibles sont enregistrées dans un journal d'audit consultable par les
            administrateurs.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Hébergement</h2>
        <p className="text-sm text-muted-foreground">
          L'application est hébergée sur l'infrastructure Lovable Cloud. La séparation des
          responsabilités s'applique : la plateforme assure la disponibilité et l'isolation
          technique, l'équipe CHIRPED définit les rôles, les accès et les pratiques
          opérationnelles.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Conservation & suppression</h2>
        <p className="text-sm text-muted-foreground">
          Les dossiers patients sont conservés conformément aux obligations légales applicables.
          La suppression d'un dossier est réservée aux administrateurs et soumise à confirmation.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Contact</h2>
        <p className="text-sm text-muted-foreground">
          Pour toute question relative à la confidentialité ou à la sécurité, contactez
          l'administrateur de votre établissement.
        </p>
      </section>

      <div className="pt-4 text-sm">
        <Link to="/" className="text-primary underline">Retour à l'accueil</Link>
      </div>
    </div>
  );
}
