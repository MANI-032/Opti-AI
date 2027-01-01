import { describe, expect, it } from "vitest";
import { buildSampleStudentCamp, computeCohortAnalytics } from "./campaignAnalytics";
import { buildCampaignPdfDocument } from "./generateCampaignPdf";

describe("Executive Vision Camp Summary A4 PDF Generator", () => {
  it("generates a valid %PDF- executive summary document", () => {
    const sample = buildSampleStudentCamp("camp-test");
    const stats = computeCohortAnalytics(sample);
    const doc = buildCampaignPdfDocument(
      {
        id: "camp-test",
        name: "Hyderabad High School Camp",
        organization: "Model High School",
        createdAt: "2027-01-01T00:00:00.000Z",
      },
      stats
    );

    const out = doc.output();
    expect(out.startsWith("%PDF-")).toBe(true);
    expect(out.length).toBeGreaterThan(1500);
  });
});
