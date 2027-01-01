/**
 * Pure state machine governing Web Speech API retries, fatal error handling,
 * and mobile/embedded Chromium resilience. Zero browser dependencies so all
 * retry caps and error transitions are strictly unit-tested in Node.
 */

export type VoiceStatus =
  | "idle"
  | "starting"
  | "listening"
  | "unsupported"
  | "unsupported-engine"
  | "permission-denied"
  | "error";

export const MAX_NETWORK_RETRIES = 2;
export const NETWORK_RETRY_BACKOFF_MS = 600;
export const MAX_RAPID_ONEND_RESTARTS = 3;
export const NORMAL_RESTART_BACKOFF_MS = 180;

export const VOICE_MESSAGES = {
  permissionDenied:
    "Microphone blocked — allow mic access in your browser bar.",
  noMicrophone: "No microphone detected on this device.",
  unsupportedEngine:
    "Voice recognition isn't available in this browser (use Google Chrome, Edge, or Safari — or tap the buttons below).",
  reconnecting: "Voice reconnecting…",
} as const;

export interface VoiceRetryState {
  hasStarted: boolean;
  consecutiveFailures: number;
  networkRetries: number;
  status: VoiceStatus;
  errorMessage: string | null;
  fatalStop: boolean;
}

export function createVoiceRetryState(): VoiceRetryState {
  return {
    hasStarted: false,
    consecutiveFailures: 0,
    networkRetries: 0,
    status: "starting",
    errorMessage: null,
    fatalStop: false,
  };
}

export function reduceVoiceStartSuccess(
  state: VoiceRetryState
): VoiceRetryState {
  // Preserve `networkRetries` across `onstart` because headless/embedded Chromium
  // emits `onstart` before failing ~2s later with `onerror('network')`.
  // `networkRetries` resets only when a real transcript arrives or user clicks Retry.
  return {
    ...state,
    hasStarted: true,
    consecutiveFailures: 0,
    status: "listening",
    errorMessage: state.networkRetries > 0 ? state.errorMessage : null,
    fatalStop: false,
  };
}

export function reduceVoiceTranscriptReceived(
  state: VoiceRetryState
): VoiceRetryState {
  if (state.networkRetries === 0 && state.errorMessage === null) return state;
  return {
    ...state,
    networkRetries: 0,
    consecutiveFailures: 0,
    errorMessage: null,
  };
}

export interface ErrorTransition {
  state: VoiceRetryState;
  shouldRetry: boolean;
  retryDelayMs: number;
}

export function reduceVoiceError(
  state: VoiceRetryState,
  errorCode: string
): ErrorTransition {
  const err = (errorCode || "unknown").toLowerCase();

  if (err === "not-allowed" || err === "service-not-allowed") {
    return {
      state: {
        ...state,
        status: "permission-denied",
        errorMessage: VOICE_MESSAGES.permissionDenied,
        fatalStop: true,
        hasStarted: false,
      },
      shouldRetry: false,
      retryDelayMs: 0,
    };
  }

  if (err === "audio-capture") {
    return {
      state: {
        ...state,
        status: "error",
        errorMessage: VOICE_MESSAGES.noMicrophone,
        fatalStop: true,
        hasStarted: false,
      },
      shouldRetry: false,
      retryDelayMs: 0,
    };
  }

  if (err === "network") {
    const nextNetworkRetries = state.networkRetries + 1;
    if (nextNetworkRetries > MAX_NETWORK_RETRIES) {
      return {
        state: {
          ...state,
          networkRetries: nextNetworkRetries,
          status: "unsupported-engine",
          errorMessage: VOICE_MESSAGES.unsupportedEngine,
          fatalStop: true,
          hasStarted: false,
        },
        shouldRetry: false,
        retryDelayMs: 0,
      };
    }

    return {
      state: {
        ...state,
        networkRetries: nextNetworkRetries,
        consecutiveFailures: state.consecutiveFailures + 1,
        status: "starting",
        errorMessage: VOICE_MESSAGES.reconnecting,
        fatalStop: false,
      },
      shouldRetry: true,
      retryDelayMs: NETWORK_RETRY_BACKOFF_MS,
    };
  }

  if (err === "no-speech" || err === "aborted") {
    return {
      state,
      shouldRetry: false,
      retryDelayMs: 0,
    };
  }

  // Unknown error: fail cleanly once consecutive failure cap is hit
  const nextFailures = state.consecutiveFailures + 1;
  if (nextFailures >= MAX_RAPID_ONEND_RESTARTS) {
    return {
      state: {
        ...state,
        consecutiveFailures: nextFailures,
        status: "unsupported-engine",
        errorMessage: VOICE_MESSAGES.unsupportedEngine,
        fatalStop: true,
        hasStarted: false,
      },
      shouldRetry: false,
      retryDelayMs: 0,
    };
  }

  return {
    state: {
      ...state,
      consecutiveFailures: nextFailures,
      status: "starting",
      errorMessage: VOICE_MESSAGES.reconnecting,
      fatalStop: false,
    },
    shouldRetry: false,
    retryDelayMs: 0,
  };
}

export interface EndTransition {
  state: VoiceRetryState;
  shouldRestart: boolean;
  restartDelayMs: number;
}

export function reduceVoiceEnd(
  state: VoiceRetryState,
  enabled: boolean
): EndTransition {
  if (state.fatalStop) {
    return {
      state,
      shouldRestart: false,
      restartDelayMs: 0,
    };
  }

  if (!enabled) {
    return {
      state: {
        ...state,
        hasStarted: false,
        status: "idle",
      },
      shouldRestart: false,
      restartDelayMs: 0,
    };
  }

  // Normal Android Chrome end after an active listening session: restart smoothly
  if (state.hasStarted) {
    return {
      state: {
        ...state,
        hasStarted: false,
        consecutiveFailures: 0,
        status: "starting",
      },
      shouldRestart: true,
      restartDelayMs: NORMAL_RESTART_BACKOFF_MS,
    };
  }

  // Rapid onend without onstart: strictly cap consecutive restarts at 3 max
  const nextFailures = state.consecutiveFailures + 1;
  if (nextFailures >= MAX_RAPID_ONEND_RESTARTS) {
    return {
      state: {
        ...state,
        consecutiveFailures: nextFailures,
        status: "unsupported-engine",
        errorMessage: VOICE_MESSAGES.unsupportedEngine,
        fatalStop: true,
      },
      shouldRestart: false,
      restartDelayMs: 0,
    };
  }

  return {
    state: {
      ...state,
      consecutiveFailures: nextFailures,
      status: "starting",
    },
    shouldRestart: true,
    restartDelayMs: NORMAL_RESTART_BACKOFF_MS,
  };
}
