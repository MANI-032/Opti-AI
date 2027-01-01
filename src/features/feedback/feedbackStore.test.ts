import { describe, expect, it, vi } from "vitest";
import {
  MAX_FEEDBACK_MESSAGE_LEN,
  submitUserFeedback,
  validateFeedbackInput,
} from "./feedbackStore";

vi.mock("@/lib/supabase/client", () => ({
  getSupabaseBrowserClient: () => null,
}));

describe("feedbackStore", () => {
  it("validates 1-5 star ratings and trims messages cleanly", () => {
    expect(validateFeedbackInput({ rating: 0 }).valid).toBe(false);
    expect(validateFeedbackInput({ rating: 6 }).valid).toBe(false);
    expect(validateFeedbackInput({ rating: Number.NaN }).valid).toBe(false);

    const ok = validateFeedbackInput({
      rating: 4.6,
      category: "voice",
      message: "  Voice mode worked super well!  ",
      route: "/remote",
      lang: "te",
    });
    expect(ok.valid).toBe(true);
    expect(ok.rating).toBe(5);
    expect(ok.category).toBe("voice");
    expect(ok.message).toBe("Voice mode worked super well!");
    expect(ok.lang).toBe("te");
  });

  it("rejects messages longer than 1000 characters", () => {
    const tooLong = "x".repeat(MAX_FEEDBACK_MESSAGE_LEN + 1);
    const res = validateFeedbackInput({ rating: 5, message: tooLong });
    expect(res.valid).toBe(false);
    expect(res.error).toContain("1000");
  });

  it("falls back gracefully to local storage when Supabase is unconfigured", async () => {
    const res = await submitUserFeedback({
      rating: 5,
      category: "accuracy",
      message: "Very crisp!",
      route: "/report",
      lang: "hi",
    });
    expect(res.ok).toBe(true);
    expect(res.storage).toBe("local");
    expect(res.entry?.rating).toBe(5);
    expect(res.entry?.syncedToCloud).toBe(false);
  });
});
