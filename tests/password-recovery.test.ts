import { describe, expect, it } from "vitest";
import { isPasswordRecoveryHash } from "../src/lib/password-recovery";

describe("password recovery authorization", () => {
  it("accepts a recovery callback", () => {
    expect(isPasswordRecoveryHash("#type=recovery&access_token=test")).toBe(true);
  });
  it("does not treat an ordinary sign-in as recovery", () => {
    expect(isPasswordRecoveryHash("#type=signup&access_token=test")).toBe(false);
    expect(isPasswordRecoveryHash("")).toBe(false);
  });
  it("rejects expired recovery callbacks", () => {
    expect(isPasswordRecoveryHash("#type=recovery&error_code=otp_expired")).toBe(false);
  });
});