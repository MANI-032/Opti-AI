/**
 * Programmatic pseudoisochromatic (Ishihara-style) dot-plate generator & scorer.
 * Produces 6 deterministic mathematical plates (zero copyrighted artwork) with
 * controlled luminance jitter so brightness cues cannot bypass color testing.
 * Zero DOM or React dependencies.
 */

export type ColorPlateKind = "control" | "red-green" | "blue-yellow";

export interface PlateDefinition {
  id: number;
  kind: ColorPlateKind;
  correctAnswer: string;
  choices: readonly [string, string, string, string];
  fgPalette: readonly string[];
  bgPalette: readonly string[];
  seed: number;
}

export interface PlateDot {
  cx: number;
  cy: number;
  r: number;
  fill: string;
  isForeground: boolean;
}

export interface ColorVisionResult {
  score: number;
  totalPlates: number;
  controlPassed: boolean;
  redGreenCorrect: number;
  redGreenTotal: number;
  blueYellowCorrect: number;
  blueYellowTotal: number;
  category:
    | "Normal Color Vision"
    | "Possible Red-Green Deficiency"
    | "Possible Blue-Yellow Deficiency"
    | "Mixed Color Deficiency Flag";
  summary: string;
  completedAt: string;
}

export const COLOR_VISION_PLATES: readonly PlateDefinition[] = [
  {
    id: 1,
    kind: "control",
    correctAnswer: "12",
    choices: ["12", "74", "45", "Nothing"],
    // High-contrast orange vs teal-blue control plate (visible to everyone)
    fgPalette: ["#F97316", "#EA580C", "#FB923C", "#F59E0B"],
    bgPalette: ["#38BDF8", "#0EA5E9", "#2DD4BF", "#60A5FA"],
    seed: 101,
  },
  {
    id: 2,
    kind: "red-green",
    correctAnswer: "8",
    choices: ["8", "3", "6", "Nothing"],
    fgPalette: ["#DC6B4A", "#C95B48", "#E07A5F", "#B85C43"],
    bgPalette: ["#6B8E55", "#7B9A58", "#5E8250", "#86A061"],
    seed: 202,
  },
  {
    id: 3,
    kind: "red-green",
    correctAnswer: "5",
    choices: ["5", "2", "8", "Nothing"],
    fgPalette: ["#C76D52", "#D47C5E", "#BA5E4A", "#DE8260"],
    bgPalette: ["#6A8F6B", "#799B69", "#5C805E", "#83A372"],
    seed: 303,
  },
  {
    id: 4,
    kind: "red-green",
    correctAnswer: "6",
    choices: ["6", "9", "5", "Nothing"],
    fgPalette: ["#649956", "#73A55E", "#5A8D4E", "#81AE6A"],
    bgPalette: ["#C87756", "#B9694B", "#D18460", "#C17150"],
    seed: 404,
  },
  {
    id: 5,
    kind: "blue-yellow",
    correctAnswer: "7",
    choices: ["7", "1", "2", "Nothing"],
    fgPalette: ["#5B7ED6", "#6D8CE0", "#4E72CC", "#7B97E4"],
    bgPalette: ["#B3A65E", "#C1B36B", "#A39854", "#CBC076"],
    seed: 505,
  },
  {
    id: 6,
    kind: "blue-yellow",
    correctAnswer: "2",
    choices: ["2", "3", "7", "Nothing"],
    fgPalette: ["#B5A84E", "#C4B75A", "#A89B45", "#CCC068"],
    bgPalette: ["#6E7FBF", "#5E72B5", "#7D8DC7", "#5668AC"],
    seed: 606,
  },
] as const;

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 7-segment style clean digit bitmap strokes mapped inside [-0.62, 0.62] normalized space. */
const DIGIT_SEGMENTS: Record<
  string,
  ReadonlyArray<[number, number, number, number]>
> = {
  "12": [
    [-0.42, -0.35, -0.25, -0.5],
    [-0.25, -0.5, -0.25, 0.5],
    [0.05, -0.5, 0.45, -0.5],
    [0.45, -0.5, 0.45, 0.0],
    [0.45, 0.0, 0.05, 0.0],
    [0.05, 0.0, 0.05, 0.5],
    [0.05, 0.5, 0.45, 0.5],
  ],
  "8": [
    [-0.28, -0.5, 0.28, -0.5],
    [-0.28, 0.0, 0.28, 0.0],
    [-0.28, 0.5, 0.28, 0.5],
    [-0.28, -0.5, -0.28, 0.5],
    [0.28, -0.5, 0.28, 0.5],
  ],
  "5": [
    [-0.28, -0.5, 0.28, -0.5],
    [-0.28, -0.5, -0.28, 0.0],
    [-0.28, 0.0, 0.28, 0.0],
    [0.28, 0.0, 0.28, 0.5],
    [-0.28, 0.5, 0.28, 0.5],
  ],
  "6": [
    [-0.28, -0.5, 0.28, -0.5],
    [-0.28, -0.5, -0.28, 0.5],
    [-0.28, 0.0, 0.28, 0.0],
    [0.28, 0.0, 0.28, 0.5],
    [-0.28, 0.5, 0.28, 0.5],
  ],
  "7": [
    [-0.32, -0.5, 0.32, -0.5],
    [0.32, -0.5, -0.1, 0.5],
  ],
  "2": [
    [-0.28, -0.5, 0.28, -0.5],
    [0.28, -0.5, 0.28, 0.0],
    [-0.28, 0.0, 0.28, 0.0],
    [-0.28, 0.0, -0.28, 0.5],
    [-0.28, 0.5, 0.28, 0.5],
  ],
};

function pointToSegDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / lenSq));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function isPointInDigit(nx: number, ny: number, answer: string): boolean {
  const segs = DIGIT_SEGMENTS[answer];
  if (!segs) return false;
  for (const [x1, y1, x2, y2] of segs) {
    if (pointToSegDist(nx, ny, x1, y1, x2, y2) <= 0.13) {
      return true;
    }
  }
  return false;
}

function applyLuminanceJitter(hex: string, factor: number): string {
  const clean = hex.replace("#", "");
  const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

/**
 * Generates deterministic non-overlapping packed pseudoisochromatic dots inside
 * a circle of radius 100 centered at (100, 100).
 */
export function generatePlateDots(plate: PlateDefinition): PlateDot[] {
  const rng = createRng(plate.seed);
  const dots: PlateDot[] = [];
  const plateRadius = 96;
  const maxAttempts = 2600;

  for (let i = 0; i < maxAttempts && dots.length < 420; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = Math.sqrt(rng()) * (plateRadius - 4);
    const cx = 100 + Math.cos(angle) * dist;
    const cy = 100 + Math.sin(angle) * dist;
    const r = 2.6 + rng() * 3.8;

    if (dist + r > plateRadius) continue;

    let overlaps = false;
    for (let j = 0; j < dots.length; j++) {
      const other = dots[j];
      if (!other) continue;
      if (Math.hypot(cx - other.cx, cy - other.cy) < r + other.r + 0.9) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    const nx = (cx - 100) / 86;
    const ny = (cy - 100) / 86;
    const isFg = isPointInDigit(nx, ny, plate.correctAnswer);
    const palette = isFg ? plate.fgPalette : plate.bgPalette;
    const baseHex = palette[Math.floor(rng() * palette.length)] ?? palette[0] ?? "#888888";
    // Controlled ±14% luminance jitter prevents brightness cheating
    const lumFactor = 0.86 + rng() * 0.28;

    dots.push({
      cx: Math.round(cx * 10) / 10,
      cy: Math.round(cy * 10) / 10,
      r: Math.round(r * 10) / 10,
      fill: applyLuminanceJitter(baseHex, lumFactor),
      isForeground: isFg,
    });
  }

  return dots;
}

export function scoreColorVisionResponses(
  answers: ReadonlyArray<{ plateId: number; selected: string }>
): ColorVisionResult {
  const answerMap = new Map(answers.map((a) => [a.plateId, a.selected]));
  let score = 0;
  let controlPassed = false;
  let redGreenCorrect = 0;
  let redGreenTotal = 0;
  let blueYellowCorrect = 0;
  let blueYellowTotal = 0;

  for (const plate of COLOR_VISION_PLATES) {
    const ok = answerMap.get(plate.id) === plate.correctAnswer;
    if (ok) score++;
    if (plate.kind === "control") controlPassed = ok;
    if (plate.kind === "red-green") {
      redGreenTotal++;
      if (ok) redGreenCorrect++;
    }
    if (plate.kind === "blue-yellow") {
      blueYellowTotal++;
      if (ok) blueYellowCorrect++;
    }
  }

  const rgFlag = redGreenCorrect <= 1;
  const byFlag = blueYellowCorrect === 0;

  let category: ColorVisionResult["category"] = "Normal Color Vision";
  let summary =
    "All screened color channels (Red–Green & Blue–Yellow) looked normal.";

  if (rgFlag && byFlag) {
    category = "Mixed Color Deficiency Flag";
    summary =
      "Difficulty on both Red–Green and Blue–Yellow plates — recommend a full clinical Ishihara / anomaloscope test.";
  } else if (rgFlag) {
    category = "Possible Red-Green Deficiency";
    summary =
      "Missed multiple Red–Green (Protan/Deutan) plates — consider an in-person color vision exam.";
  } else if (byFlag) {
    category = "Possible Blue-Yellow Deficiency";
    summary =
      "Missed Blue–Yellow (Tritan) plates — recommend a clinical check with an optometrist.";
  }

  return {
    score,
    totalPlates: COLOR_VISION_PLATES.length,
    controlPassed,
    redGreenCorrect,
    redGreenTotal,
    blueYellowCorrect,
    blueYellowTotal,
    category,
    summary,
    completedAt: new Date().toISOString(),
  };
}
