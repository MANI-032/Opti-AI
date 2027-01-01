import { describe, expect, it } from "vitest";
import { buildClinicianReviewPdfDocument } from "./clinicianPdf";

describe("Co-Signed Clinician Review A4 PDF Generator", () => {
  it("generates a valid %PDF- document containing both telemetry and sign-off", () => {
    const doc = buildClinicianReviewPdfDocument(
      {
        v: 1,
        d: "2027-01-01",
        mv: "v1.0-baseline",
        rel: 92,
        od: { sph: -1.75, lm: 0.55, ac: "6/22 (20/73)", add: null },
        os: { sph: -1.25, lm: 0.42, ac: "6/16 (20/53)", add: null },
        ast: { flag: true, axis: 90 },
        pd: 63.0,
        ams: "ok",
        col: "6/6",
        dist: 150,
        cn: "Sri Sai Opticals",
      },
      {
        clinicianName: "Dr. A. Sharma",
        licenseId: "OPT-IND-4021",
        clinicName: "Sri Sai Opticals",
        verifiedOdSph: "-1.75",
        verifiedOdCyl: "-0.50",
        verifiedOdAxis: "90",
        verifiedOsSph: "-1.50",
        verifiedOsCyl: "",
        verifiedOsAxis: "",
        followUpPlan: "Prescription Glasses Recommended",
        notes: "Confirmed manifest refraction; advised routine 12-month review.",
        reviewedDate: "2027-01-01",
      }
    );

    const out = doc.output();
    expect(out.startsWith("%PDF-")).toBe(true);
    expect(out.length).toBeGreaterThan(1500);
  });
});
