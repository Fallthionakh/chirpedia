import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const ADMIN_EMAIL = "wommatsn@gmail.com";
const RATE_LIMIT_MINUTES = 3;

const schema = z.object({ email: z.string().email().max(254) });

export const Route = createFileRoute("/api/public/password-reset-request")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Réponse volontairement identique dans tous les cas (pas de fuite d'information).
        const ok = () => Response.json({ ok: true });

        let parsed: { email: string };
        try {
          parsed = schema.parse(await request.json());
        } catch {
          return ok();
        }
        const email = parsed.email.trim().toLowerCase();

        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

          // Anti-abus : une demande par adresse toutes les N minutes.
          const since = new Date(Date.now() - RATE_LIMIT_MINUTES * 60_000).toISOString();
          const { data: recent } = await supabaseAdmin
            .from("audit_log")
            .select("id")
            .eq("action", "password_reset_request")
            .eq("table_name", "auth")
            .gte("created_at", since)
            .contains("details", { email })
            .limit(1);
          if (recent && recent.length > 0) return ok();

          const origin = new URL(request.url).origin;
          const { data: link, error } = await supabaseAdmin.auth.admin.generateLink({
            type: "recovery",
            email,
            options: { redirectTo: `${origin}/reset-password` },
          });

          if (error || !link?.properties?.action_link) {
            // Compte inexistant ou erreur : on journalise sans révéler l'information.
            await supabaseAdmin.from("audit_log").insert({
              action: "password_reset_request",
              table_name: "auth",
              details: { email, sent: false, reason: error?.message ?? "unknown_account" },
            });
            return ok();
          }

          await supabaseAdmin.from("password_reset_requests").insert({
            email,
            user_id: link.user?.id ?? null,
          });

          const { sendAdminResetEmail } = await import("@/lib/email/admin-reset.server");
          const sent = await sendAdminResetEmail({
            adminEmail: ADMIN_EMAIL,
            accountEmail: email,
            resetLink: link.properties.action_link,
            requestedAt: new Date().toISOString(),
            origin,
          });

          await supabaseAdmin.from("audit_log").insert({
            action: "password_reset_request",
            table_name: "auth",
            details: { email, sent, admin: ADMIN_EMAIL },
          });
        } catch (e) {
          console.error("[password-reset-request]", e);
        }

        return ok();
      },
    },
  },
});
