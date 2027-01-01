"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  Shield,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  eraseAllLocalVaultData,
  exportLocalVaultJson,
  restoreLocalVaultJson,
} from "@/lib/storage/dataVault";

interface DataVaultModalProps {
  onClose: () => void;
  onDataChanged?: () => void;
}

export function DataVaultModal({ onClose, onDataChanged }: DataVaultModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [confirmErase, setConfirmErase] = useState(false);

  const handleExport = () => {
    const json = exportLocalVaultJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `optiai-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus({ kind: "ok", text: "Encrypted-free local JSON backup exported cleanly." });
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = restoreLocalVaultJson(text);
    if (res.ok) {
      setStatus({
        kind: "ok",
        text: `Restored ${res.restoredKeys} data keys cleanly. Refresh or continue using OptiAI.`,
      });
      onDataChanged?.();
    } else {
      setStatus({ kind: "err", text: res.error ?? "Backup import failed." });
    }
    e.target.value = "";
  };

  const handleErase = () => {
    eraseAllLocalVaultData();
    setConfirmErase(false);
    setStatus({ kind: "ok", text: "All local OptiAI data erased from this device." });
    onDataChanged?.();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Privacy and Data Control Vault"
      className="astra-shell fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Shield className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Data &amp; Privacy Vault
              </h2>
              <p className="text-[11px] text-slate-500">
                DPDP / GDPR-ready control over your on-device data
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy vault"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 py-2.5 text-xs font-semibold text-white hover:bg-teal-800"
          >
            <Download className="h-4 w-4" />
            Export Full Backup (.json)
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
          >
            <Upload className="h-4 w-4" />
            Import / Restore Backup (.json)
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImport(e)}
            className="hidden"
          />

          {!confirmErase ? (
            <button
              type="button"
              onClick={() => setConfirmErase(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
            >
              <Trash2 className="h-4 w-4" />
              Erase All Local Data
            </button>
          ) : (
            <div className="space-y-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-950">
              <p className="font-semibold">
                Permanently erase all local screenings, family profiles, clinic queue,
                and Vision Gym streaks?
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleErase}
                  className="flex-1 rounded-lg bg-rose-600 py-1.5 font-semibold text-white hover:bg-rose-700"
                >
                  Confirm Erase
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmErase(false)}
                  className="flex-1 rounded-lg border border-rose-200 bg-white py-1.5 font-medium text-rose-800"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {status && (
          <div
            className={`mt-4 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
              status.kind === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{status.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}
