// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { PROVIDER_DEFAULTS, resolveGenerationConfig, type GenerationProviderId } from "../config";

/**
 * How many calls each provider runs at once, separate from how many jobs the
 * queue runs. A limit error halves what's allowed and pauses new calls for a
 * while; each success after that adds one back.
 *
 * A stalled call (see `reportCallDuration`) takes one off instead, and successes add
 * it back only after a quiet period, so a provider that is slowing down isn't fed more.
 */
type LimitState = {
  active: number;
  /** null: not backing off. */
  reducedTo: number | null;
  restoreTo: number;
  pausedUntil: number;
  /** Durations (ms) of recent calls that weren't stalls, per kind of call: a long draft is
   * only slow against other drafts, never against quick reviews. */
  durations: Map<string, number[]>;
  /** Successes don't add back a call lost to a stall before this. */
  recoverAfter: number;
};
type Settings = { max: number; cooldownMs: number; readAt: number };

const store = globalThis as typeof globalThis & {
  __frenchprepCallLimits?: { states: Map<string, LimitState>; settings: Map<string, Settings> };
};
const shared = (store.__frenchprepCallLimits ??= { states: new Map(), settings: new Map() });

// The queue polls every 100ms per waiter; the settings file doesn't need that.
const SETTINGS_READ_EVERY_MS = 1_000;

function settingsFor(provider: string) {
  const known = provider in PROVIDER_DEFAULTS;
  if (!known) return { max: Infinity, cooldownMs: 0 };
  const now = Date.now();
  const saved = shared.settings.get(provider);
  if (saved && now - saved.readAt < SETTINGS_READ_EVERY_MS) return saved;
  const config = resolveGenerationConfig({ provider: provider as GenerationProviderId });
  const settings = {
    max: config.maxParallelCalls ?? Infinity,
    cooldownMs: config.limitCooldownMs,
    readAt: now,
  };
  shared.settings.set(provider, settings);
  return settings;
}

function stateFor(provider: string) {
  let state = shared.states.get(provider);
  if (!state) {
    state = {
      active: 0,
      reducedTo: null,
      restoreTo: Infinity,
      pausedUntil: 0,
      durations: new Map(),
      recoverAfter: 0,
    };
    shared.states.set(provider, state);
  }
  return state;
}

/** Calls this provider may run at once right now. Infinity: only the queue's own limit applies. */
export function callLimit(provider: string) {
  const { max } = settingsFor(provider);
  const { reducedTo } = stateFor(provider);
  return reducedTo === null ? max : Math.min(max, reducedTo);
}

export function hasCallRoom(provider: string) {
  const state = stateFor(provider);
  return Date.now() >= state.pausedUntil && state.active < callLimit(provider);
}

export function acquireCall(provider: string) {
  stateFor(provider).active++;
}

export function releaseCall(provider: string) {
  const state = stateFor(provider);
  state.active = Math.max(0, state.active - 1);
}

export function reportCallSuccess(provider: string) {
  const state = stateFor(provider);
  if (
    state.reducedTo === null ||
    Date.now() < state.pausedUntil ||
    Date.now() < state.recoverAfter
  )
    return;
  state.reducedTo++;
  if (state.reducedTo >= state.restoreTo) state.reducedTo = null;
}

/** A call is a stall when it took over this many times the recent median... */
const STALL_RATIO = 3;
/** ...and at least this long, so quick calls varying by seconds never count. Tests set
 * `FRENCHPREP_STALL_MIN_MS` and `FRENCHPREP_STALL_RECOVERY_MS`. */
const STALL_MIN_MS = 30_000;
/** Quiet time after a stall before successes add calls back. */
const STALL_RECOVERY_MS = 120_000;
/** Calls needed before a median means anything. */
const STALL_MIN_SAMPLES = 5;
const STALL_WINDOW = 20;
const envMs = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= 0 && process.env[name] ? value : fallback;
};

/**
 * Records how long a finished call took. A stall takes one call off what the provider
 * may run at once (never below one) and starts a quiet period. Returns whether it was one.
 * Providers with no limit of their own are left alone.
 */
export function reportCallDuration(provider: string, durationMs: number, kind = "") {
  if (settingsFor(provider).max === Infinity) return false;
  const state = stateFor(provider);
  const durations = state.durations.get(kind) ?? [];
  const sorted = [...durations].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const stalled =
    sorted.length >= STALL_MIN_SAMPLES &&
    durationMs > envMs("FRENCHPREP_STALL_MIN_MS", STALL_MIN_MS) &&
    durationMs > STALL_RATIO * median;
  if (!stalled) {
    durations.push(durationMs);
    if (durations.length > STALL_WINDOW) durations.shift();
    state.durations.set(kind, durations);
    return false;
  }
  const allowed = callLimit(provider);
  if (state.reducedTo === null) state.restoreTo = allowed;
  state.reducedTo = Math.max(1, allowed - 1);
  state.recoverAfter = Date.now() + envMs("FRENCHPREP_STALL_RECOVERY_MS", STALL_RECOVERY_MS);
  return true;
}

/** Call this before releasing the failed call, so it still counts as active. */
export function reportCallLimit(provider: string, retryAfterMs?: number | null) {
  const state = stateFor(provider);
  // Calls already running fail together; that's one signal, not several.
  if (Date.now() < state.pausedUntil) return;
  const allowed = Math.min(callLimit(provider), Math.max(state.active, 1));
  if (state.reducedTo === null) state.restoreTo = Math.max(allowed, 2);
  state.reducedTo = Math.max(1, Math.floor(allowed / 2));
  state.pausedUntil =
    Date.now() + Math.max(settingsFor(provider).cooldownMs, retryAfterMs ?? 0);
}

export function resetCallLimits() {
  shared.states.clear();
  shared.settings.clear();
}
