import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { SoftDeleteProvider } from "@/components/DeleteReasonDialog";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    // Use getSession (local storage) instead of getUser (network) to avoid
    // redirect loops when the network is flaky. The bearer token is still
    // validated server-side on every protected request.
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/auth" });
    return { user: data.session.user };
  },
  component: () => (
    <SoftDeleteProvider>
      <AppLayout>
        <Outlet />
      </AppLayout>
    </SoftDeleteProvider>
  ),
});

