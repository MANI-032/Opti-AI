import { describe, expect, it } from "vitest";
import { buildBackupBundle, validateBackupBundle } from "./dataVault";

describe("DPDP / GDPR Local Privacy Data Vault", () => {
  it("builds and validates an OptiAI JSON backup bundle stripping unknown keys", () => {
    const bundle = buildBackupBundle({
      optiai_history_v1: "[]",
      optiai_lang: "hi",
      evil_injected_key: "should-not-pass",
    });

    expect(bundle.app).toBe("OptiAI");
    expect(bundle.entries.optiai_lang).toBe("hi");
    expect(bundle.entries.evil_injected_key).toBeUndefined();

    const validated = validateBackupBundle({
      ...bundle,
      entries: {
        ...bundle.entries,
        extra_unknown_key: "ignore-me",
      },
    });
    expect(validated).not.toBeNull();
    expect(validated?.entries.extra_unknown_key).toBeUndefined();
    expect(validated?.entries.optiai_history_v1).toBe("[]");
  });

  it("rejects non-OptiAI, wrong-version, or non-string backup payloads", () => {
    expect(validateBackupBundle(null)).toBeNull();
    expect(validateBackupBundle({ app: "Other", schemaVersion: 1, exportedAt: "x", entries: {} })).toBeNull();
    expect(validateBackupBundle({ app: "OptiAI", schemaVersion: 99, exportedAt: "x", entries: {} })).toBeNull();
    expect(
      validateBackupBundle({
        app: "OptiAI",
        schemaVersion: 1,
        exportedAt: "2027-01-01",
        entries: { optiai_lang: 12345 },
      })
    ).toBeNull();
  });
});
