"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Building2,
  Download,
  FileText,
  Plus,
  Sparkles,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LanguageToggle } from "@/components/LanguageToggle";
import { SpatialBackdrop } from "@/components/spatial/SpatialBackdrop";
import { SpatialCard } from "@/components/spatial/SpatialCard";
import {
  buildSampleStudentCamp,
  computeCohortAnalytics,
  exportCohortCsv,
  loadCampaignRecords,
  loadCampaigns,
  saveCampaignRecords,
  saveCampaigns,
  type CampaignRecord,
  type VisionCampaign,
} from "@/features/campaigns/campaignAnalytics";
import { downloadCampaignPdf } from "@/features/campaigns/generateCampaignPdf";

const emptySubscribe = () => () => {};

const DEFAULT_CAMPAIGN: VisionCampaign = {
  id: "camp-demo-default",
  name: "Hyderabad High School Vision Camp — Jan 2027",
  organization: "OptiAI Institutional Partner",
  createdAt: "2027-01-01T00:00:00.000Z",
};

export default function CampaignsPage() {
  const isClient = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [campaignsOverride, setCampaignsOverride] = useState<VisionCampaign[] | null>(null);
  const [recordsOverride, setRecordsOverride] = useState<CampaignRecord[] | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");
  const [newName, setNewName] = useState("");
  const [newOrg, setNewOrg] = useState("");

  const campaigns = useMemo(
    () => campaignsOverride ?? (isClient ? loadCampaigns() : []),
    [campaignsOverride, isClient]
  );
  const records = useMemo(
    () => recordsOverride ?? (isClient ? loadCampaignRecords() : []),
    [recordsOverride, isClient]
  );

  const activeCampaign =
    campaigns.find((c) => c.id === selectedId) ?? campaigns[0] ?? DEFAULT_CAMPAIGN;
  const activeRecords = useMemo(
    () => records.filter((r) => r.campaignId === activeCampaign.id),
    [records, activeCampaign.id]
  );
  const stats = useMemo(() => computeCohortAnalytics(activeRecords), [activeRecords]);

  const triageChartData = [
    { name: "GREEN", count: stats.greenCount, color: "#10b981" },
    { name: "AMBER", count: stats.amberCount, color: "#e2c275" },
    { name: "RED", count: stats.redCount, color: "#f43f5e" },
  ];

  const handleCreateCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const created: VisionCampaign = {
      id: `camp-${Date.now().toString(36)}`,
      name: newName.trim(),
      organization: newOrg.trim() || "Partner Institution",
      createdAt: new Date().toISOString(),
    };
    const next = [created, ...campaigns];
    setCampaignsOverride(next);
    saveCampaigns(next);
    setSelectedId(created.id);
    setNewName("");
    setNewOrg("");
  };

  const handleLoadSample = () => {
    const exists = campaigns.some((c) => c.id === DEFAULT_CAMPAIGN.id);
    const nextCampaigns = exists ? campaigns : [DEFAULT_CAMPAIGN, ...campaigns];
    const filteredPrev = records.filter((r) => r.campaignId !== DEFAULT_CAMPAIGN.id);
    const sample = buildSampleStudentCamp(DEFAULT_CAMPAIGN.id);
    const nextRecords = [...sample, ...filteredPrev];

    setCampaignsOverride(nextCampaigns);
    saveCampaigns(nextCampaigns);
    setRecordsOverride(nextRecords);
    saveCampaignRecords(nextRecords);
    setSelectedId(DEFAULT_CAMPAIGN.id);
  };

  const handleExportCsv = () => {
    const csv = exportCohortCsv(activeCampaign, activeRecords);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `optiai-cohort-${activeCampaign.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <SpatialBackdrop variant="clinical" className="px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/"
              prefetch={false}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to OptiAI
            </Link>
            <div className="mt-2 flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-indigo-600 text-white shadow-sm">
                <Users className="h-5 w-5" />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  Vision Camp Campaigns
                </h1>
                <p className="text-xs text-slate-600">
                  School &amp; Corporate Cohort Screening Analytics · Executive PDF &amp; CSV
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/clinic"
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Building2 className="h-3.5 w-3.5 text-teal-700" />
              Clinic Kiosk
            </Link>
            <LanguageToggle variant="light" />
          </div>
        </div>

        {/* Campaign Controls */}
        <SpatialCard className="space-y-4 p-5" disableTilt>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-semibold text-slate-700">
                Active Campaign:
              </label>
              <select
                value={activeCampaign.id}
                onChange={(e) => setSelectedId(e.target.value)}
                aria-label="Select vision camp campaign"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900"
              >
                {campaigns.length === 0 ? (
                  <option value={DEFAULT_CAMPAIGN.id}>{DEFAULT_CAMPAIGN.name}</option>
                ) : (
                  campaigns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-900 hover:bg-indigo-100"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Load Sample 24-Student Camp
              </button>
              <button
                type="button"
                disabled={activeRecords.length === 0}
                onClick={() => downloadCampaignPdf(activeCampaign, stats)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-45"
              >
                <FileText className="h-3.5 w-3.5" />
                Executive Camp PDF
              </button>
              <button
                type="button"
                disabled={activeRecords.length === 0}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45"
              >
                <Download className="h-3.5 w-3.5" />
                Cohort CSV
              </button>
            </div>
          </div>

          <form
            onSubmit={handleCreateCampaign}
            className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3"
          >
            <input
              type="text"
              placeholder="New Campaign Name (e.g. Corporate Eye Wellness Drive)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="min-w-[240px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="School / Organization"
              value={newOrg}
              onChange={(e) => setNewOrg(e.target.value)}
              className="w-52 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-900 hover:bg-teal-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Create
            </button>
          </form>
        </SpatialCard>

        {/* Cohort KPIs */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <SpatialCard className="p-4" maxTiltDeg={4}>
            <div className="text-[11px] font-medium text-slate-500">Total Screened</div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900">{stats.total}</div>
          </SpatialCard>
          <SpatialCard className="border-emerald-200/90 bg-emerald-50/75 p-4" maxTiltDeg={4}>
            <div className="text-[11px] font-semibold text-emerald-800">GREEN (Normal)</div>
            <div className="mt-1 font-mono text-2xl font-bold text-emerald-900">
              {stats.greenPct}%
            </div>
            <div className="text-[11px] text-emerald-700">{stats.greenCount} screened</div>
          </SpatialCard>
          <SpatialCard className="border-amber-200/90 bg-amber-50/75 p-4" maxTiltDeg={4}>
            <div className="text-[11px] font-semibold text-amber-800">AMBER (Refractive)</div>
            <div className="mt-1 font-mono text-2xl font-bold text-amber-900">
              {stats.amberPct}%
            </div>
            <div className="text-[11px] text-amber-700">{stats.amberCount} screened</div>
          </SpatialCard>
          <SpatialCard className="border-rose-200/90 bg-rose-50/75 p-4" maxTiltDeg={4}>
            <div className="text-[11px] font-semibold text-rose-800">RED (Referral)</div>
            <div className="mt-1 font-mono text-2xl font-bold text-rose-900">
              {stats.redPct}%
            </div>
            <div className="text-[11px] text-rose-700">{stats.redCount} screened</div>
          </SpatialCard>
        </div>

        {/* Prevalence Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs">
            <div className="text-slate-500">Myopia (≤ −0.50 D)</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900">
              {stats.myopiaPct}% ({stats.myopiaCount})
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs">
            <div className="text-slate-500">Hyperopia (≥ +0.75 D)</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900">
              {stats.hyperopiaPct}% ({stats.hyperopiaCount})
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs">
            <div className="text-slate-500">Astigmatism</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900">
              {stats.astigmatismPct}% ({stats.astigmatismCount})
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs">
            <div className="text-slate-500">Color Deficiency</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-slate-900">
              {stats.colorFlagPct}% ({stats.colorFlagCount})
            </div>
          </div>
        </div>

        {/* Charts */}
        <div className="grid gap-5 lg:grid-cols-2">
          <SpatialCard className="p-5" disableTilt>
            <h2 className="text-sm font-semibold text-slate-900">Triage Distribution</h2>
            <div className="mt-3 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={triageChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                    {triageChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SpatialCard>

          <SpatialCard className="p-5" disableTilt>
            <h2 className="text-sm font-semibold text-slate-900">Age-Group Prevalence</h2>
            <div className="mt-3 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.ageBuckets}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="total" name="Total" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="flagged" name="Flagged" fill="#e2c275" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="myopiaCount" name="Myopia" fill="#818cf8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SpatialCard>
        </div>
      </div>
    </SpatialBackdrop>
  );
}
