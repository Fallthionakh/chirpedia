import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { recordPasswordChangeNotice } from "../src/lib/password-change-notices.server";

describe("password change notices", () => {
  it("records who changed their own password so managers are informed", async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    const from = vi.fn().mockReturnValue({ insert });
    const ok = await recordPasswordChangeNotice({ from } as unknown as SupabaseClient, "agent", "agent@example.com");
    expect(ok).toBe(true);
    expect(from).toHaveBeenCalledWith("password_change_notices");
    expect(insert).toHaveBeenCalledWith({ user_id: "agent", email: "agent@example.com" });
  });

  it("never blocks the password change when the notice cannot be saved", async () => {
    const failing = { from: () => ({ insert: vi.fn().mockResolvedValue({ error: { message: "x" } }) }) };
    await expect(recordPasswordChangeNotice(failing as unknown as SupabaseClient, "agent", null)).resolves.toBe(false);
    const throwing = { from: () => { throw new Error("down"); } };
    await expect(recordPasswordChangeNotice(throwing as unknown as SupabaseClient, "agent", null)).resolves.toBe(false);
  });
});
