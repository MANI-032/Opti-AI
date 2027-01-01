import { describe, expect, it } from "vitest";
import type { StoredSession } from "@/features/report/types";
import {
  DEFAULT_SELF_PROFILE,
  createFamilyProfile,
  filterSessionsByProfile,
} from "./familyStore";

function makeMinimalSession(id: string, profileLabel?: string): StoredSession {
  return {
    id,
    profileLabel,
  } as unknown as StoredSession;
}

describe("Family Profile Store & History Filtering", () => {
  it("creates sanitized family profiles and filters sessions accurately", () => {
    const mom = createFamilyProfile({
      name: "  Mom  ",
      relation: "mom",
      ageBracket: "40-plus",
    });
    expect(mom.name).toBe("Mom");
    expect(mom.relation).toBe("mom");
    expect(mom.ageBracket).toBe("40-plus");

    const sessions = [
      makeMinimalSession("s1"), // legacy unassigned -> Self
      makeMinimalSession("s2", "Self"),
      makeMinimalSession("s3", "Mom"),
      makeMinimalSession("s4", "Dad"),
    ];

    expect(filterSessionsByProfile(sessions, DEFAULT_SELF_PROFILE).map((s) => s.id)).toEqual([
      "s1",
      "s2",
    ]);
    expect(filterSessionsByProfile(sessions, mom).map((s) => s.id)).toEqual(["s3"]);
  });
});
