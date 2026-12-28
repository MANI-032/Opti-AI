# OptiAI — Precision Browser-Based AI Vision Screening

> **AI Vision Screening Estimate — Not a Medical Prescription.**  
> OptiAI uses calibrated physical optics, client-side computer vision, and Bayesian adaptive psychophysics for informational screening only. Always confirm final lens power with a licensed optometrist or ophthalmologist before purchasing glasses.

## Features

- **Calibrated 5×5 Optics (`src/lib/optics/`)**
  - Interactive ISO/IEC 7810 ID-1 card (`85.60 × 53.98 mm`) scale calibration preserving physical millimeter accuracy across `window.devicePixelRatio` and browser zoom changes.
  - Hard Nyquist pixel floor (`≥ 1.5` physical device px/stroke, `≥ 6 CSS px` total height) and HiDPI pixel-snapped `<canvas>` rendering at small sizes (`< 22 CSS px`) so Tumbling E bars never collapse into dots.
  - Live Screen Optical Sweet Spot distance recommendation.
- **Bayesian QUEST Adaptive Engine (`src/lib/psychophysics/quest.ts`)**
  - Zero-dependency 4-AFC discrete Bayesian estimator (`−0.30` to `+1.30` LogMAR, `0.02` step, Weibull `γ = 0.25`, `δ = 0.02`, `β = 3.5`), exact expected posterior Shannon entropy minimization, `SD ≤ 0.04` stopping rule (12–22 trials), and 95% credible intervals.
- **100% On-Device MediaPipe Telemetry (`src/features/calibration/`)**
  - Self-hosted MediaPipe `FaceLandmarker` model and WASM runtime under `public/mediapipe/` — zero video frames leave the browser.
  - Live face-positioning ring overlay with iris-diameter distance tracking (`11.7 mm` mean human iris), EMA smoothing, BT.709 ambient light scoring, anti-squint blendshape/EAR guardrails, and manual tape-measure fallback.
- **Phase 2 & 2.5 Refraction & Screening Suite**
  - **Research-Backed Diopter Estimation (`src/lib/clinical/diopterEstimator.ts`):** Anchored to Blendowske (2015) / Smith (1991) clinical defocus curves in `0.25 D` steps (`0.00 D`, `−D` myopia, `+D` hyperopia/presbyopia, near `ADD`).
  - **Red–Green Duochrome Check** (`#E53935` / `#43A047`) and **40 cm Near Reading Check** for `+` vs `−` sign disambiguation.
  - **Quick Contrast Sensitivity Check** (adaptive Weber contrast `100% → 1.5%`).
  - **Astigmatism Meridian Clock Dial** (`0°–180°` in `15°` spokes with doubled-angle axial mean and perpendicular minus-cylinder axis).
  - **Hands-Free Voice Control** (Web Speech API) and **Phone-as-Remote QR Mode** (`/remote?session=<id>` via zero-cost Next.js SSE relay for 2–3 m distance testing).
  - **Prescription-Style Results Dashboard** with OD/OS estimated power cards, Clinical Deep Dive tab (`LogMAR`, `95% CI`, `QUEST` convergence, `Power (D)` / `LogMAR` longitudinal trends), JSON export, and print/PDF layout.

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict)
- **Styling:** Tailwind CSS v4, `lucide-react`
- **Charts:** Recharts
- **Computer Vision:** `@mediapipe/tasks-vision` (self-hosted WASM + `face_landmarker.task`)
- **QR Pairing:** `qrcode`
- **Testing:** Vitest

## Local Development

```bash
npm install
npm run dev
```

On Windows PowerShell where `npm.ps1` execution policy may be restricted:

```powershell
npm.cmd install
npm.cmd run dev
```

Open [http://localhost:3000](http://localhost:3000). To use **Phone-as-Remote**, connect your phone to the same Wi-Fi network and scan the QR code displayed during Step 2 (or during the test session).

## Verification Commands

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

## Privacy

All webcam processing, psychophysical inference, and session history (`localStorage`) run locally in the browser. Phone-as-Remote only relays ephemeral directional button taps (`up`, `down`, `left`, `right`, `skip`) over your local Next.js server.
