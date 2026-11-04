import { PROVIDER_DEFAULTS, resolveGenerationConfig, type GenerationProviderId } from "../config";

/**
 * How many calls each provider runs at once, separate from how many jobs the
 * queue runs. A limit error halves what's allowed and pauses new calls for a
 * while; each success after that adds one back.
 */
type LimitState = {
  active: number;
  /** null: not backing off. */
  reducedTo: number | null;
  restoreTo: number;
  pausedUntil: number;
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
    state = { active: 0, reducedTo: null, restoreTo: Infinity, pausedUntil: 0 };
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
  if (state.reducedTo === null || Date.now() < state.pausedUntil) return;
  state.reducedTo++;
  if (state.reducedTo >= state.restoreTo) state.reducedTo = null;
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
