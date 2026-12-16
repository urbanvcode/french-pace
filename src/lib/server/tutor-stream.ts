// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { TutorPart } from "@/lib/tutor/parts";

/**
 * What a turn has written so far, from the job that runs it to the request that waits on it. Both run
 * in this server process: the queue runs the tutor's handler in place. A turn replayed from another
 * process publishes to no one, and its request simply waits for the finished reply, as before.
 */
export type TurnPreview = { parts: TutorPart[]; writing: string | null };
type Listener = (preview: TurnPreview | null) => void;

type Channel = { listeners: Set<Listener>; last: TurnPreview | null };
const store = globalThis as typeof globalThis & { __tutorStreams?: Map<string, Channel> };
const channels = (store.__tutorStreams ??= new Map());

function channelOf(turnId: string) {
  let channel = channels.get(turnId);
  if (!channel) channels.set(turnId, (channel = { listeners: new Set(), last: null }));
  return channel;
}

/** Null takes back what was shown, as when a reply is asked for again. */
export function publishTurnPreview(turnId: string, preview: TurnPreview | null) {
  const channel = channels.get(turnId);
  if (!channel) return;
  channel.last = preview;
  for (const listener of channel.listeners) listener(preview);
}

/** Hears a turn's previews, starting with the latest if it began before. Returns the way to stop. */
export function listenToTurn(turnId: string, listener: Listener) {
  const channel = channelOf(turnId);
  channel.listeners.add(listener);
  if (channel.last) listener(channel.last);
  return () => {
    channel.listeners.delete(listener);
    if (!channel.listeners.size && channels.get(turnId) === channel) channels.delete(turnId);
  };
}

/** Whether anyone listens: a turn with no listener skips reading its previews at all. */
export function turnHasListener(turnId: string) {
  return !!channels.get(turnId)?.listeners.size;
}
