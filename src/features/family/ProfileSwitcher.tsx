"use client";

import { useState } from "react";
import { Plus, Trash2, Users, X } from "lucide-react";
import type { AgeBracket } from "@/lib/clinical/diopterEstimator";
import { useLanguage } from "@/lib/i18n/LanguageProvider";
import {
  DEFAULT_SELF_PROFILE,
  createFamilyProfile,
  type FamilyProfile,
  type FamilyRelation,
} from "./familyStore";

interface ProfileSwitcherProps {
  profiles: FamilyProfile[];
  activeProfileId: string;
  onSelect: (id: string) => void;
  onAdd: (profile: FamilyProfile) => void;
  onDelete: (id: string) => void;
  compact?: boolean;
}

const RELATIONS: Array<{ id: FamilyRelation; label: string; labelTe: string }> = [
  { id: "mom", label: "Mom", labelTe: "అమ్మ" },
  { id: "dad", label: "Dad", labelTe: "నాన్న" },
  { id: "spouse", label: "Spouse", labelTe: "జీవిత భాగస్వామి" },
  { id: "sibling", label: "Sibling", labelTe: "సోదరుడు/సోదరి" },
  { id: "child", label: "Child", labelTe: "పిల్లలు" },
  { id: "other", label: "Other", labelTe: "ఇతరులు" },
];

export function ProfileSwitcher({
  profiles,
  activeProfileId,
  onSelect,
  onAdd,
  onDelete,
  compact = false,
}: ProfileSwitcherProps) {
  const { lang } = useLanguage();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [relation, setRelation] = useState<FamilyRelation>("mom");
  const [ageBracket, setAgeBracket] = useState<AgeBracket>("40-plus");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const next = createFamilyProfile({ name, relation, ageBracket });
    onAdd(next);
    setName("");
    setAdding(false);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
          <Users className="h-3.5 w-3.5 text-teal-700" />
          {lang === "te" ? "కుటుంబ సభ్యులు:" : "Family Profile:"}
        </span>

        {profiles.map((p) => {
          const active = p.id === activeProfileId;
          const isSelf = p.id === DEFAULT_SELF_PROFILE.id;
          return (
            <div key={p.id} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => onSelect(p.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? "border-teal-600 bg-teal-700 text-white shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50/50"
                }`}
              >
                <span>{p.name === "Self" && lang === "te" ? "నేను" : p.name}</span>
                {!compact && !isSelf && (
                  <span
                    className={`text-[10px] font-normal ${
                      active ? "text-teal-100" : "text-slate-400"
                    }`}
                  >
                    ({p.relation})
                  </span>
                )}
              </button>
              {!isSelf && active && (
                <button
                  type="button"
                  onClick={() => onDelete(p.id)}
                  aria-label={`Remove ${p.name}`}
                  className="ml-1 rounded-full p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-teal-400 hover:text-teal-800"
        >
          {adding ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
          {lang === "te" ? "జోడించు" : "Add"}
        </button>
      </div>

      {adding && (
        <form
          onSubmit={handleSubmit}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
        >
          <input
            type="text"
            required
            maxLength={28}
            placeholder={lang === "te" ? "పేరు (ఉదా. అమ్మ)" : "Name (e.g. Mom)"}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-40 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
          />
          <select
            value={relation}
            onChange={(e) => setRelation(e.target.value as FamilyRelation)}
            aria-label="Family relation"
            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
          >
            {RELATIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {lang === "te" ? r.labelTe : r.label}
              </option>
            ))}
          </select>
          <select
            value={ageBracket}
            onChange={(e) => setAgeBracket(e.target.value as AgeBracket)}
            aria-label="Age bracket"
            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
          >
            <option value="under-40">{lang === "te" ? "40 లోపు" : "Under 40"}</option>
            <option value="40-plus">40+</option>
          </select>
          <button
            type="submit"
            className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
          >
            {lang === "te" ? "సేవ్ చేయి" : "Save"}
          </button>
        </form>
      )}
    </div>
  );
}
