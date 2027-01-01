"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Download,
  Link2,
  Loader2,
  Share2,
  Sparkles,
  X,
} from "lucide-react";
import { playCertificateReveal } from "@/lib/audio/spatialAudio";
import { buildChallengeUrl } from "./challengeLink";
import {
  buildCertificateShareText,
  getCertificateFilename,
  type CertificateFormat,
} from "./cosmicTier";
import {
  exportCertificatePngBlob,
  type CertificateRenderData,
} from "./renderCertificateToPng";
import { HolographicCard3D } from "./HolographicCard3D";
import { SpaceVisionCard } from "./SpaceVisionCard";

interface VisionCertificateModalProps {
  createdAtIso: string;
  renderData: Omit<CertificateRenderData, "userName">;
  onClose: () => void;
}

export function VisionCertificateModal({
  createdAtIso,
  renderData,
  onClose,
}: VisionCertificateModalProps) {
  const [userName, setUserName] = useState("");
  const [format, setFormat] = useState<CertificateFormat>("square");
  const [exporting, setExporting] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [challengeCopied, setChallengeCopied] = useState(false);

  useEffect(() => {
    playCertificateReveal();
  }, []);

  const handleCopyChallenge = async () => {
    const origin =
      typeof window !== "undefined" && !window.location.hostname.includes("localhost")
        ? window.location.origin
        : "https://opti-ai-vision.netlify.app";
    const url = buildChallengeUrl({
      origin,
      rankBadgeText: renderData.tier.badgeText,
      by: userName,
      acuity: renderData.odAcuity,
    });
    try {
      await navigator.clipboard.writeText(url);
      setChallengeCopied(true);
      setShareNote("Challenge link copied! Send it to friends & family.");
      window.setTimeout(() => setChallengeCopied(false), 2400);
    } catch {
      setShareNote(url);
    }
  };

  const fullData: CertificateRenderData = {
    ...renderData,
    userName,
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownload = async () => {
    setExporting(true);
    setShareNote(null);
    try {
      const blob = await exportCertificatePngBlob(fullData, format);
      triggerDownload(blob, getCertificateFilename(createdAtIso));
      setShareNote(`Saved ${getCertificateFilename(createdAtIso)} (${format === "story" ? "1080×1920" : "1080×1080"})`);
    } finally {
      setExporting(false);
    }
  };

  const handleShare = async () => {
    setExporting(true);
    setShareNote(null);
    const shareText = buildCertificateShareText({
      userName,
      tier: renderData.tier,
      odSph: renderData.odSph,
      osSph: renderData.osSph,
      odAcuity: renderData.odAcuity,
      osAcuity: renderData.osAcuity,
    });

    try {
      const blob = await exportCertificatePngBlob(fullData, format);
      const filename = getCertificateFilename(createdAtIso);
      const file = new File([blob], filename, { type: "image/png" });

      if (
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: "My OptiAI Cosmic Vision Certificate",
          text: shareText,
        });
        setShareNote("Shared!");
        return;
      }

      // Clean desktop fallback: copy share caption + download PNG
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      }
      triggerDownload(blob, filename);
      setShareNote("Caption copied & PNG downloaded — ready to post!");
    } catch (err) {
      // User dismissed share sheet — ignore AbortError cleanly
      if (err instanceof DOMException && err.name === "AbortError") {
        setShareNote(null);
      } else {
        setShareNote("Download the PNG to share on your favorite app.");
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cosmic Vision Certificate"
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-md"
    >
      <div className="cosmic-modal-enter relative my-auto w-full max-w-4xl rounded-3xl border border-indigo-400/25 bg-[#060B1E] p-5 text-white shadow-2xl sm:p-7">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400/20 to-violet-500/25 text-cyan-300 ring-1 ring-cyan-400/35">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold tracking-tight text-white">
                Your Cosmic Vision Certificate
              </h2>
              <p className="text-xs text-slate-400">
                Download as a sharp PNG or share directly to Stories &amp; Status.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close certificate modal"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content Split: Preview Left, Controls Right */}
        <div className="mt-5 grid items-center gap-6 lg:grid-cols-12">
          <div className="flex justify-center lg:col-span-7">
            <HolographicCard3D>
              <SpaceVisionCard data={fullData} format={format} />
            </HolographicCard3D>
          </div>

          <div className="space-y-4 lg:col-span-5">
            {/* Inline Name / Handle */}
            <div>
              <label
                htmlFor="cosmic-card-name"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                Your Name / Handle (optional)
              </label>
              <input
                id="cosmic-card-name"
                type="text"
                maxLength={26}
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="e.g. Mani or @mani"
                className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:bg-white/10 focus:outline-none"
              />
            </div>

            {/* Format Toggle */}
            <div>
              <div className="mb-1.5 text-xs font-semibold text-slate-300">
                Card Format
              </div>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-white/5 p-1">
                <button
                  type="button"
                  onClick={() => setFormat("square")}
                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                    format === "square"
                      ? "bg-gradient-to-r from-cyan-500/30 to-indigo-500/30 text-white ring-1 ring-cyan-400/50"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  Square · 1080×1080
                </button>
                <button
                  type="button"
                  onClick={() => setFormat("story")}
                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                    format === "story"
                      ? "bg-gradient-to-r from-cyan-500/30 to-indigo-500/30 text-white ring-1 ring-cyan-400/50"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  Story · 1080×1920
                </button>
              </div>
            </div>

            {/* Rank highlight card */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 text-xs">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-cyan-300">
                Unlocked Rank
              </div>
              <div className="mt-1 font-bold text-white">
                {renderData.tier.title}
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                {renderData.tier.tagline}
              </p>
            </div>

            {/* Primary Actions */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleDownload()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-500 py-3 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 transition hover:brightness-110 disabled:opacity-60"
              >
                {exporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>Download PNG</span>
              </button>

              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleShare()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-60"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-emerald-300" />
                ) : (
                  <Share2 className="h-4 w-4" />
                )}
                <span>{copied ? "Copied Caption & Saved PNG" : "Share Card"}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyChallenge()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-500/10 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
              >
                {challengeCopied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                <span>
                  {challengeCopied ? "Challenge Link Copied!" : "Copy Challenge Link"}
                </span>
              </button>
            </div>

            {shareNote && (
              <p className="text-center text-[11px] font-medium text-cyan-300">
                {shareNote}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
