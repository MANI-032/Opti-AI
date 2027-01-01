import { describe, expect, it } from "vitest";
import {
  decodeSummaryPayload,
  encodeSummaryPayload,
  type ShareableSummaryPayload,
} from "./shareCodec";

describe("Optometrist Shareable Summary Codec", () => {
  const sample: ShareableSummaryPayload = {
    v: 1,
    d: "2027-01-01",
    mv: "v1.0-baseline",
    rel: 92,
    od: { sph: -1.25, lm: 0.42, ac: "6/15 (20/50)", add: null },
    os: { sph: -1.5, lm: 0.5, ac: "6/19 (20/63)", add: null },
    ast: { flag: true, axis: 90 },
    pd: 63.5,
    ams: "ok",
    col: "6/6",
    dist: 150,
    cn: "Sri Sai Opticals",
  };

  it("round-trips clinical non-PII payload cleanly", () => {
    const encoded = encodeSummaryPayload(sample);
    expect(encoded).toMatch(/^[A-Za-z0-9\-_]+$/);
    const decoded = decodeSummaryPayload(encoded);
    expect(decoded).toEqual(sample);
  });

  it("rejects malformed, oversized, tampered, or out-of-range payloads", () => {
    expect(decodeSummaryPayload(null)).toBeNull();
    expect(decodeSummaryPayload("short")).toBeNull();
    expect(decodeSummaryPayload("bad!chars$inside")).toBeNull();
    expect(decodeSummaryPayload("a".repeat(1300))).toBeNull();

    const tampered = encodeSummaryPayload({
      ...sample,
      od: { ...sample.od, sph: 99 }, // impossible diopter
    });
    expect(decodeSummaryPayload(tampered)).toBeNull();

    const wrongVersion = encodeSummaryPayload({
      ...sample,
      v: 2 as 1,
    });
    expect(decodeSummaryPayload(wrongVersion)).toBeNull();
  });
});
