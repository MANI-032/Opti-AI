"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import {
  analyzeAmbientLight,
  calibrateFocalLengthPx,
  computeEyeAspectRatio,
  computeHybridDistanceCm,
  detectCoveredEye,
  getBlendshapeScore,
  isFaceWithinRelaxedBounds,
  measureInterEyeSpanPx,
  measureIrisDiametersPx,
  resolveFocalLengthPx,
  smoothDistanceEma,
} from "./visionMath";
import {
  REFERENCE_LOCK_DISTANCE_CM,
  type FocalCalibration,
  type VisionTelemetryState,
} from "./types";

/** Self-hosted MediaPipe FaceLandmarker model and version-matched WASM assets. */
const FACE_LANDMARKER_MODEL_URL = "/mediapipe/models/face_landmarker.task";
const MEDIAPIPE_WASM_BASE_URL = "/mediapipe/wasm";

const FRAME_INTERVAL_MS = 42; // ~24 FPS throttle
const ANALYSIS_INTERVAL_MS = 260; // BT.709 light & occlusion ROI interval
const SQUINT_ONSET_MS = 550; // ignores natural blinks and momentary glances
const SQUINT_CLEAR_MS = 320; // hysteresis prevents rapid pause/resume flicker
const COVER_DEBOUNCE_FRAMES = 3; // prevents single-frame occlusion flicker
const BLENDSHAPE_SQUINT_THRESHOLD = 0.44;
const EAR_SQUINT_THRESHOLD = 0.172;
const IRIS_HISTORY_LIMIT = 15;
const MEDIAPIPE_INIT_TIMEOUT_MS = 6000;

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
  onLateResolve?: (value: T) => void
): Promise<T> {
  let timedOut = false;
  let timerId: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => {
      timedOut = true;
      reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
  });

  const guarded = promise.then((value) => {
    if (timedOut && onLateResolve) {
      onLateResolve(value);
    }
    return value;
  });

  return Promise.race([guarded, timeoutPromise]).finally(() => {
    if (timerId !== null) clearTimeout(timerId);
  });
}

export interface UseVisionTelemetryOptions {
  enabled: boolean;
  calibratedFocal: FocalCalibration | null;
  /** Which eye is actively viewing the optotype during monocular trials. */
  monitoredEye?: "both" | "left" | "right";
}

const INITIAL_TELEMETRY: VisionTelemetryState = {
  status: "idle",
  errorMessage: null,
  faceDetected: false,
  distanceCm: null,
  rawDistanceCm: null,
  irisDiameterPx: null,
  ipdSpanPx: null,
  distanceSource: "none",
  faceCentered: true,
  focalLengthPx: null,
  ambientLightScore: 0,
  ambientLightStatus: "dim",
  meanLuma: 0,
  isSquinting: false,
  squintScoreLeft: 0,
  squintScoreRight: 0,
  earLeft: null,
  earRight: null,
  coveredEye: "none",
  fps: 0,
  videoWidth: 0,
  videoHeight: 0,
};

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? null;
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/**
 * Client-side MediaPipe FaceLandmarker telemetry hook.
 * Zero video frames leave the browser — all WASM/WebGL inference runs locally.
 */
export function useVisionTelemetry({
  enabled,
  calibratedFocal,
  monitoredEye = "both",
}: UseVisionTelemetryOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [telemetry, setTelemetry] =
    useState<VisionTelemetryState>(INITIAL_TELEMETRY);
  const [restartToken, setRestartToken] = useState(0);

  const calibratedFocalRef = useRef<FocalCalibration | null>(calibratedFocal);
  const monitoredEyeRef = useRef<"both" | "left" | "right">(monitoredEye);
  const recentIrisRef = useRef<number[]>([]);
  const videoSizeRef = useRef<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  useEffect(() => {
    calibratedFocalRef.current = calibratedFocal;
  }, [calibratedFocal]);

  useEffect(() => {
    monitoredEyeRef.current = monitoredEye;
  }, [monitoredEye]);

  const retryCamera = useCallback(() => {
    setRestartToken((n) => n + 1);
  }, []);

  const lockReferenceDistance = useCallback(
    (knownDistanceCm = REFERENCE_LOCK_DISTANCE_CM): FocalCalibration | null => {
      const medIris = median(recentIrisRef.current);
      const videoWidth = videoSizeRef.current.width;
      if (!medIris || medIris < 4 || videoWidth <= 0) {
        return null;
      }
      const focalLengthPx = calibrateFocalLengthPx(medIris, knownDistanceCm);
      return {
        focalLengthPx,
        referenceVideoWidth: videoWidth,
        referenceLocked: true,
        lockedAt: new Date().toISOString(),
      };
    },
    []
  );

  useEffect(() => {
    if (!enabled) {
      recentIrisRef.current = [];
      return;
    }

    let cancelled = false;
    let rafId: number | null = null;
    let stream: MediaStream | null = null;
    let landmarker: FaceLandmarker | null = null;

    let lastInferAt = 0;
    let lastAnalysisAt = 0;
    let lastUiPublishAt = 0;
    let lastVideoTime = -1;
    let emaDistanceCm: number | null = null;
    let squintStartMs: number | null = null;
    let squintClearStartMs: number | null = null;
    let squintingLatched = false;
    let latchedCoveredEye: VisionTelemetryState["coveredEye"] = "none";
    let pendingCoveredEye: VisionTelemetryState["coveredEye"] = "none";
    let pendingCoverFrames = 0;
    let frameCountWindow = 0;
    let fpsWindowStart = performance.now();
    let currentFps = 0;

    let cachedLight = { score: 65, status: "optimal" as VisionTelemetryState["ambientLightStatus"], meanLuma: 120 };
    let cachedRgba: Uint8ClampedArray | null = null;
    const sampleWidth = 64;
    const sampleHeight = 48;
    const offscreenCanvas = document.createElement("canvas");
    offscreenCanvas.width = sampleWidth;
    offscreenCanvas.height = sampleHeight;
    const offscreenCtx = offscreenCanvas.getContext("2d", {
      willReadFrequently: true,
    });

    async function init() {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        if (!cancelled) {
          setTelemetry((prev) => ({
            ...prev,
            status: "error",
            errorMessage:
              "Camera API is unavailable in this browser context. Use manual tape-measure fallback.",
          }));
        }
        return;
      }

      setTelemetry((prev) => ({
        ...prev,
        status: "requesting-camera",
        errorMessage: null,
      }));

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : "";
        const denied =
          name === "NotAllowedError" || name === "PermissionDeniedError";
        setTelemetry((prev) => ({
          ...prev,
          status: denied ? "permission-denied" : "error",
          errorMessage: denied
            ? "Camera permission was denied. You can enable camera access in browser settings or continue with manual tape-measure fallback."
            : "No usable webcam was detected. Continue with manual tape-measure fallback.",
        }));
        return;
      }

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const videoEl = videoRef.current;
      if (!videoEl) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      videoEl.srcObject = stream;
      videoEl.playsInline = true;
      videoEl.muted = true;
      try {
        await videoEl.play();
      } catch {
        // Autoplay promise may reject on detached mount; safe to continue if readyState advances
      }

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      setTelemetry((prev) => ({
        ...prev,
        status: "loading-model",
        errorMessage: null,
      }));

      try {
        const vision = await withTimeout(
          import("@mediapipe/tasks-vision"),
          MEDIAPIPE_INIT_TIMEOUT_MS,
          "Vision module load"
        );
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const createWithDelegate = async (delegate: "GPU" | "CPU") => {
          const fileset = await withTimeout(
            vision.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_BASE_URL),
            MEDIAPIPE_INIT_TIMEOUT_MS,
            `MediaPipe WASM (${delegate})`
          );
          if (cancelled) {
            throw new Error("cancelled");
          }
          return withTimeout(
            vision.FaceLandmarker.createFromOptions(fileset, {
              baseOptions: {
                modelAssetPath: FACE_LANDMARKER_MODEL_URL,
                delegate,
              },
              runningMode: "VIDEO",
              numFaces: 1,
              outputFaceBlendshapes: true,
              outputFacialTransformationMatrixes: false,
              minFaceDetectionConfidence: 0.35,
              minFacePresenceConfidence: 0.35,
              minTrackingConfidence: 0.35,
            }),
            MEDIAPIPE_INIT_TIMEOUT_MS,
            `FaceLandmarker ${delegate}`,
            (lateInstance) => {
              try {
                lateInstance.close();
              } catch {
                // Ignore late cleanup error
              }
            }
          );
        };

        try {
          landmarker = await createWithDelegate("GPU");
        } catch (gpuErr) {
          if (cancelled || (gpuErr instanceof Error && gpuErr.message === "cancelled")) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          // Automatic single retry on CPU WASM (Brave Shields / strict WebGL fallback)
          landmarker = await createWithDelegate("CPU");
        }
      } catch (err) {
        stream.getTracks().forEach((t) => t.stop());
        if (cancelled) return;
        const reason = err instanceof Error ? err.message : "";
        const isTimeoutOrWebgl = /timed out|webgl|context|gpu|wasm/i.test(reason);
        setTelemetry((prev) => ({
          ...prev,
          status: "error",
          errorMessage: isTimeoutOrWebgl
            ? "On-device AI blocked by browser Shields/WebGL — lower Brave Shields, try Chrome, or switch to Manual Distance."
            : `On-device AI failed to start (${reason || "unknown error"}). Lower Brave Shields, try Chrome, or switch to Manual Distance.`,
        }));
        return;
      }

      if (cancelled) {
        landmarker.close();
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      setTelemetry((prev) => ({
        ...prev,
        status: "ready",
        errorMessage: null,
      }));

      const tick = (now: number) => {
        if (cancelled || !videoRef.current || !landmarker) return;

        const video = videoRef.current;
        if (
          video.readyState >= 2 &&
          video.videoWidth > 0 &&
          video.videoHeight > 0 &&
          now - lastInferAt >= FRAME_INTERVAL_MS &&
          video.currentTime !== lastVideoTime
        ) {
          lastInferAt = now;
          lastVideoTime = video.currentTime;

          const vw = video.videoWidth;
          const vh = video.videoHeight;
          videoSizeRef.current = { width: vw, height: vh };

          frameCountWindow++;
          if (now - fpsWindowStart >= 1000) {
            currentFps = Math.round(
              (frameCountWindow * 1000) / (now - fpsWindowStart)
            );
            frameCountWindow = 0;
            fpsWindowStart = now;
          }

          // Throttled ambient luminance + ROI capture
          if (offscreenCtx && now - lastAnalysisAt >= ANALYSIS_INTERVAL_MS) {
            lastAnalysisAt = now;
            offscreenCtx.drawImage(video, 0, 0, sampleWidth, sampleHeight);
            const frame = offscreenCtx.getImageData(
              0,
              0,
              sampleWidth,
              sampleHeight
            );
            cachedRgba = frame.data;
            const light = analyzeAmbientLight(frame.data);
            cachedLight = {
              score: light.score,
              status: light.status,
              meanLuma: light.meanLuma,
            };
          }

          const result = landmarker.detectForVideo(video, now);
          const landmarks = result.faceLandmarks?.[0];
          const blendshapes = result.faceBlendshapes?.[0]?.categories;

          if (!landmarks || landmarks.length < 477) {
            if (now - lastUiPublishAt >= 90) {
              lastUiPublishAt = now;
              setTelemetry((prev) => ({
                ...prev,
                status: "ready",
                faceDetected: false,
                distanceCm: emaDistanceCm,
                rawDistanceCm: null,
                ambientLightScore: cachedLight.score,
                ambientLightStatus: cachedLight.status,
                meanLuma: cachedLight.meanLuma,
                isSquinting: false,
                coveredEye: "none",
                fps: currentFps,
                videoWidth: vw,
                videoHeight: vh,
              }));
            }
          } else {
            const blinkLeft = getBlendshapeScore(blendshapes, "eyeBlinkLeft");
            const blinkRight = getBlendshapeScore(blendshapes, "eyeBlinkRight");
            const squintLeft = getBlendshapeScore(blendshapes, "eyeSquintLeft");
            const squintRight = getBlendshapeScore(blendshapes, "eyeSquintRight");
            const earLeft = computeEyeAspectRatio(landmarks, "left", vw, vh);
            const earRight = computeEyeAspectRatio(landmarks, "right", vw, vh);

            const rawCoveredEye = detectCoveredEye(
              landmarks,
              blinkLeft,
              blinkRight,
              cachedRgba,
              sampleWidth,
              sampleHeight
            );

            // Hysteresis debounce prevents monocular cover badge flicker
            if (rawCoveredEye === latchedCoveredEye) {
              pendingCoverFrames = 0;
              pendingCoveredEye = rawCoveredEye;
            } else if (rawCoveredEye === pendingCoveredEye) {
              pendingCoverFrames++;
              if (pendingCoverFrames >= COVER_DEBOUNCE_FRAMES) {
                latchedCoveredEye = rawCoveredEye;
                pendingCoverFrames = 0;
              }
            } else {
              pendingCoveredEye = rawCoveredEye;
              pendingCoverFrames = 1;
            }

            const coveredEye = latchedCoveredEye;

            const { leftPx, rightPx } = measureIrisDiametersPx(landmarks, vw, vh);
            const ipdSpanPx = measureInterEyeSpanPx(landmarks, vw, vh);
            const faceCentered = isFaceWithinRelaxedBounds(landmarks);

            // Prefer uncovered eye(s) so palm-covering one eye never drops distance tracking
            let irisPx: number | null = null;
            const activeEye = monitoredEyeRef.current;
            if (activeEye === "left") {
              irisPx = leftPx ?? rightPx;
            } else if (activeEye === "right") {
              irisPx = rightPx ?? leftPx;
            } else if (coveredEye === "right") {
              irisPx = leftPx ?? rightPx;
            } else if (coveredEye === "left") {
              irisPx = rightPx ?? leftPx;
            } else if (leftPx !== null && rightPx !== null) {
              irisPx = (leftPx + rightPx) / 2;
            } else {
              irisPx = leftPx ?? rightPx;
            }

            let rawDistanceCm: number | null = null;
            let distanceSource: VisionTelemetryState["distanceSource"] = "none";
            const focalCfg = calibratedFocalRef.current;
            const focalLengthPx = resolveFocalLengthPx(
              vw,
              focalCfg?.referenceLocked ? focalCfg.focalLengthPx : null,
              focalCfg?.referenceLocked ? focalCfg.referenceVideoWidth : null
            );

            if (irisPx !== null && irisPx > 3) {
              recentIrisRef.current.push(irisPx);
              if (recentIrisRef.current.length > IRIS_HISTORY_LIMIT) {
                recentIrisRef.current.shift();
              }
            }

            // Use hybrid iris (near) + binocular 63 mm IPD (far > 110 cm / iris < 10 px)
            const hybrid = computeHybridDistanceCm({
              irisPx,
              ipdPx: coveredEye === "none" ? ipdSpanPx : null,
              focalLengthPx,
            });
            distanceSource = hybrid.source;
            if (hybrid.distanceCm !== null) {
              rawDistanceCm = hybrid.distanceCm;
              emaDistanceCm = smoothDistanceEma(emaDistanceCm, rawDistanceCm, 0.22);
            }

            // Anti-squint guardrail checks active testing eye(s) specifically
            const leftSquintSignal =
              squintLeft > BLENDSHAPE_SQUINT_THRESHOLD ||
              (earLeft !== null && earLeft < EAR_SQUINT_THRESHOLD && blinkLeft < 0.65);
            const rightSquintSignal =
              squintRight > BLENDSHAPE_SQUINT_THRESHOLD ||
              (earRight !== null && earRight < EAR_SQUINT_THRESHOLD && blinkRight < 0.65);

            const squintActiveNow =
              activeEye === "left"
                ? leftSquintSignal
                : activeEye === "right"
                  ? rightSquintSignal
                  : leftSquintSignal || rightSquintSignal;

            if (squintActiveNow) {
              squintClearStartMs = null;
              if (squintStartMs === null) squintStartMs = now;
              if (now - squintStartMs >= SQUINT_ONSET_MS) {
                squintingLatched = true;
              }
            } else {
              squintStartMs = null;
              if (squintingLatched) {
                if (squintClearStartMs === null) squintClearStartMs = now;
                if (now - squintClearStartMs >= SQUINT_CLEAR_MS) {
                  squintingLatched = false;
                }
              }
            }

            if (now - lastUiPublishAt >= 80) {
              lastUiPublishAt = now;
              setTelemetry({
                status: "ready",
                errorMessage: null,
                faceDetected: true,
                distanceCm: emaDistanceCm,
                rawDistanceCm,
                irisDiameterPx: irisPx,
                ipdSpanPx,
                distanceSource,
                faceCentered,
                focalLengthPx,
                ambientLightScore: cachedLight.score,
                ambientLightStatus: cachedLight.status,
                meanLuma: cachedLight.meanLuma,
                isSquinting: squintingLatched,
                squintScoreLeft: squintLeft,
                squintScoreRight: squintRight,
                earLeft,
                earRight,
                coveredEye,
                fps: currentFps,
                videoWidth: vw,
                videoHeight: vh,
              });
            }
          }
        }

        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);
    }

    void init();

    return () => {
      cancelled = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (landmarker) landmarker.close();
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [enabled, restartToken]);

  return {
    videoRef,
    telemetry: enabled ? telemetry : INITIAL_TELEMETRY,
    lockReferenceDistance,
    retryCamera,
  };
}
