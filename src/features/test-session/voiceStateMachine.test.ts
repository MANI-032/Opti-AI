import { describe, expect, it } from "vitest";
import {
  MAX_NETWORK_RETRIES,
  MAX_RAPID_ONEND_RESTARTS,
  NETWORK_RETRY_BACKOFF_MS,
  NORMAL_RESTART_BACKOFF_MS,
  VOICE_MESSAGES,
  createVoiceRetryState,
  reduceVoiceEnd,
  reduceVoiceError,
  reduceVoiceStartSuccess,
} from "./voiceStateMachine";

describe("voice retry & error state machine", () => {
  it("immediately disables voice on permission denied without retrying", () => {
    const s0 = createVoiceRetryState();
    const res1 = reduceVoiceError(s0, "not-allowed");
    expect(res1.shouldRetry).toBe(false);
    expect(res1.state.fatalStop).toBe(true);
    expect(res1.state.status).toBe("permission-denied");
    expect(res1.state.errorMessage).toBe(VOICE_MESSAGES.permissionDenied);

    const res2 = reduceVoiceError(s0, "service-not-allowed");
    expect(res2.shouldRetry).toBe(false);
    expect(res2.state.fatalStop).toBe(true);
    expect(res2.state.status).toBe("permission-denied");

    // Subsequent onend must NOT trigger restart after fatal error
    const endAfter = reduceVoiceEnd(res1.state, true);
    expect(endAfter.shouldRestart).toBe(false);
    expect(endAfter.state.status).toBe("permission-denied");
  });

  it("immediately disables voice on audio-capture (no microphone)", () => {
    const s0 = createVoiceRetryState();
    const res = reduceVoiceError(s0, "audio-capture");
    expect(res.shouldRetry).toBe(false);
    expect(res.state.fatalStop).toBe(true);
    expect(res.state.status).toBe("error");
    expect(res.state.errorMessage).toBe(VOICE_MESSAGES.noMicrophone);
  });

  it("retries network errors at most 2 times with 600ms backoff, then stops as unsupported-engine", () => {
    let state = createVoiceRetryState();

    // Retry 1
    const r1 = reduceVoiceError(state, "network");
    expect(r1.shouldRetry).toBe(true);
    expect(r1.retryDelayMs).toBe(NETWORK_RETRY_BACKOFF_MS);
    expect(r1.state.networkRetries).toBe(1);
    expect(r1.state.fatalStop).toBe(false);
    state = r1.state;

    // Retry 2
    const r2 = reduceVoiceError(state, "network");
    expect(r2.shouldRetry).toBe(true);
    expect(r2.retryDelayMs).toBe(NETWORK_RETRY_BACKOFF_MS);
    expect(r2.state.networkRetries).toBe(MAX_NETWORK_RETRIES);
    expect(r2.state.fatalStop).toBe(false);
    state = r2.state;

    // 3rd network failure -> fatal stop with helpful Chromium/browser message
    const r3 = reduceVoiceError(state, "network");
    expect(r3.shouldRetry).toBe(false);
    expect(r3.state.fatalStop).toBe(true);
    expect(r3.state.status).toBe("unsupported-engine");
    expect(r3.state.errorMessage).toBe(VOICE_MESSAGES.unsupportedEngine);

    const endAfter = reduceVoiceEnd(r3.state, true);
    expect(endAfter.shouldRestart).toBe(false);
  });

  it("caps rapid onend restarts without onstart at 3 max", () => {
    let state = createVoiceRetryState();

    // Failure 1 -> restart
    const e1 = reduceVoiceEnd(state, true);
    expect(e1.shouldRestart).toBe(true);
    expect(e1.restartDelayMs).toBe(NORMAL_RESTART_BACKOFF_MS);
    expect(e1.state.consecutiveFailures).toBe(1);
    state = e1.state;

    // Failure 2 -> restart
    const e2 = reduceVoiceEnd(state, true);
    expect(e2.shouldRestart).toBe(true);
    expect(e2.state.consecutiveFailures).toBe(2);
    state = e2.state;

    // Failure 3 -> fatal stop (no infinite loop!)
    const e3 = reduceVoiceEnd(state, true);
    expect(e3.shouldRestart).toBe(false);
    expect(e3.state.consecutiveFailures).toBe(MAX_RAPID_ONEND_RESTARTS);
    expect(e3.state.fatalStop).toBe(true);
    expect(e3.state.status).toBe("unsupported-engine");
    expect(e3.state.errorMessage).toBe(VOICE_MESSAGES.unsupportedEngine);
  });

  it("resets counters on successful onstart and restarts smoothly after valid Android Chrome onend", () => {
    let state = createVoiceRetryState();
    state = reduceVoiceError(state, "network").state;
    expect(state.networkRetries).toBe(1);
    expect(state.consecutiveFailures).toBe(1);

    // onstart succeeds!
    state = reduceVoiceStartSuccess(state);
    expect(state.status).toBe("listening");
    expect(state.hasStarted).toBe(true);
    expect(state.consecutiveFailures).toBe(0);
    expect(state.networkRetries).toBe(0);
    expect(state.errorMessage).toBeNull();

    // Android Chrome ends active utterance cleanly -> restarts without counting as failure
    const afterUtterance = reduceVoiceEnd(state, true);
    expect(afterUtterance.shouldRestart).toBe(true);
    expect(afterUtterance.restartDelayMs).toBe(NORMAL_RESTART_BACKOFF_MS);
    expect(afterUtterance.state.consecutiveFailures).toBe(0);
    expect(afterUtterance.state.hasStarted).toBe(false);
  });
});
