import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { completePasswordResetRequests } from "../src/lib/password-reset-completion.server";

describe("password reset request completion", () => {
  it("closes only older pending requests for the account and clears the proposal", async () => {
    const query = { update: vi.fn(), eq: vi.fn(), lte: vi.fn().mockResolvedValue({ error: null }) };
    query.update.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    const from = vi.fn().mockReturnValue(query);
    await completePasswordResetRequests({ from } as unknown as SupabaseClient, "agent", "manager", "2026-11-28T22:39:00Z");
    expect(from).toHaveBeenCalledWith("password_reset_requests");
    expect(query.update).toHaveBeenCalledWith(expect.objectContaining({ status: "traitee", resolved_by: "manager", proposed_secret: null }));
    expect(query.eq.mock.calls).toEqual([["user_id", "agent"], ["status", "en_attente"]]);
    expect(query.lte).toHaveBeenCalledWith("created_at", "2026-11-28T22:39:00Z");
  });
  it("reports a failed completion rather than silently hiding the pending alert", async () => {
    const query = { update: vi.fn(), eq: vi.fn(), lte: vi.fn().mockResolvedValue({ error: { message: "denied" } }) };
    query.update.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    await expect(completePasswordResetRequests({ from: () => query } as unknown as SupabaseClient, "agent", "manager", "2026-11-28T22:39:00Z")).rejects.toThrow("clôture des alertes a échoué");
  });
});