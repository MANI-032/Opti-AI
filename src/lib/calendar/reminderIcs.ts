/**
 * Pure RFC 5545 (.ics) generator and Google Calendar link builder for the
 * OptiAI 3-Month (90-day) Eyesight Follow-Up Check reminder.
 * Zero DOM or browser dependencies so date math & escaping are fully unit-tested.
 */

import type { StoredSession } from "@/features/report/types";
import { logMarToSnellen } from "@/lib/optics";

export const REMINDER_DAYS_AHEAD = 90;
const APP_URL = "https://opti-ai-vision.netlify.app";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatIcsLocalDateTime(date: Date): string {
  return (
    `${date.getFullYear()}` +
    `${pad2(date.getMonth() + 1)}` +
    `${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}${pad2(date.getMinutes())}00`
  );
}

function formatIcsUtcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}` +
    `${pad2(date.getUTCMonth() + 1)}` +
    `${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

export function getFollowUpWindow(
  baseIsoDate: string,
  daysAhead = REMINDER_DAYS_AHEAD
): { start: Date; end: Date } {
  const parsed = new Date(baseIsoDate);
  const base = Number.isNaN(parsed.getTime()) ? new Date() : parsed;

  const start = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + daysAhead,
    10,
    0,
    0,
    0
  );
  const end = new Date(
    start.getFullYear(),
    start.getMonth(),
    start.getDate(),
    10,
    15,
    0,
    0
  );
  return { start, end };
}

function buildDescription(session: StoredSession): string {
  const odSnellen = logMarToSnellen(session.rightEye.estimate.mean);
  const osSnellen = logMarToSnellen(session.leftEye.estimate.mean);
  const odSph = session.diopterRight?.formattedSph ?? "N/A";
  const osSph = session.diopterLeft?.formattedSph ?? "N/A";
  const dateLabel = new Date(session.createdAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return [
    "Time for your 3-month OptiAI eyesight follow-up screening to track any vision drift.",
    "",
    `Baseline Screening (${dateLabel}):`,
    `• Right Eye (OD): ${odSph} (${odSnellen.metric} · ${odSnellen.imperial})`,
    `• Left Eye (OS): ${osSph} (${osSnellen.metric} · ${osSnellen.imperial})`,
    `• Session Reliability: ${session.reliability.overallScore}%`,
    "",
    `Retake check: ${APP_URL}`,
    "Note: AI Vision Screening Estimate — not a medical prescription.",
  ].join("\n");
}

export function generateEyeCheckReminderIcs(
  session: StoredSession,
  daysAhead = REMINDER_DAYS_AHEAD
): string {
  const { start, end } = getFollowUpWindow(session.createdAt, daysAhead);
  const stamp = formatIcsUtcStamp(new Date());
  const uid = `${session.id}-followup-${daysAhead}d@optiai.app`;
  const summary = "OptiAI — 3-Month Eyesight Follow-Up Check";
  const description = escapeIcsText(buildDescription(session));

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//OptiAI//Vision Screening Reminder//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${formatIcsLocalDateTime(start)}`,
    `DTEND:${formatIcsLocalDateTime(end)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${description}`,
    `URL:${APP_URL}`,
    "BEGIN:VALARM",
    "TRIGGER:-P1D",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcsText("Tomorrow: OptiAI 3-Month Eyesight Follow-Up Check")}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

export function buildGoogleCalendarReminderUrl(
  session: StoredSession,
  daysAhead = REMINDER_DAYS_AHEAD
): string {
  const { start, end } = getFollowUpWindow(session.createdAt, daysAhead);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: "OptiAI — 3-Month Eyesight Follow-Up Check",
    dates: `${formatIcsLocalDateTime(start)}/${formatIcsLocalDateTime(end)}`,
    details: buildDescription(session),
    location: APP_URL,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function downloadEyeCheckReminderIcs(session: StoredSession): void {
  const ics = generateEyeCheckReminderIcs(session);
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "OptiAI-3Month-Eye-Check.ics";
  a.click();
  URL.revokeObjectURL(url);
}
