/**
 * Envoi de la demande de réinitialisation à l'administrateur.
 * Utilise l'infrastructure e-mail Lovable (route interne d'envoi).
 * Retourne false si l'envoi n'est pas encore disponible (domaine en cours de vérification).
 */
export async function sendAdminResetEmail(params: {
  adminEmail: string;
  accountEmail: string;
  resetLink: string;
  requestedAt: string;
  origin: string;
}): Promise<boolean> {
  const { adminEmail, accountEmail, resetLink, requestedAt, origin } = params;
  const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!serviceKey) return false;

  try {
    const res = await fetch(`${origin}/lovable/email/transactional/send`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({
        templateName: "password-reset-request",
        recipientEmail: adminEmail,
        idempotencyKey: `pwd-reset-${accountEmail}-${requestedAt.slice(0, 16)}`,
        templateData: {
          accountEmail,
          resetLink,
          requestedAt,
          appUrl: origin,
        },
      }),
    });
    if (!res.ok) {
      console.error(`[admin-reset-email] ${res.status}: ${await res.text()}`);
      return false;
    }
    return true;
  } catch (e) {
    console.error("[admin-reset-email]", e);
    return false;
  }
}
