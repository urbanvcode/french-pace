// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { NEWS_MUSIC } from "./news-programme";
let context: AudioContext | null = null;
const buffers = new Map<string, Promise<AudioBuffer>>();
export function unlockNewsSound() {
  if (typeof window === "undefined" || !window.AudioContext) return null;
  context ??= new AudioContext();
  void context.resume().catch(() => undefined);
  return context;
}
export async function newsAudioBuffer(url: string) {
  const ctx = context || unlockNewsSound();
  if (!ctx) throw new Error("Audio non disponible");
  if (!buffers.has(url)) {
    const pending = fetch(url).then(async (response) => {
      if (!response.ok) throw new Error("Audio indisponible");
      return ctx.decodeAudioData(await response.arrayBuffer());
    });
    buffers.set(url, pending);
    void pending.catch(() => {
      if (buffers.get(url) === pending) buffers.delete(url);
    });
  }
  return buffers.get(url)!;
}
export class NewsSoundMixer {
  readonly context: AudioContext | null;
  private bedGain: GainNode | null = null;
  private cueGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private sources = new Set<AudioBufferSourceNode>();
  private disposed = false;
  private bedStarted = false;
  constructor() {
    this.context = unlockNewsSound();
    if (this.context) {
      this.bedGain = this.context.createGain();
      this.cueGain = this.context.createGain();
      this.voiceGain = this.context.createGain();
      this.bedGain.gain.value = 0;
      this.cueGain.gain.value = 0;
      this.voiceGain.gain.value = 1;
      for (const node of [this.bedGain, this.cueGain, this.voiceGain])
        node.connect(this.context.destination);
    }
  }
  get now() {
    return this.context?.currentTime || 0;
  }
  levels(bed: number, cue: number) {
    if (!this.context) return;
    for (const [node, value] of [
      [this.bedGain, bed],
      [this.cueGain, cue],
    ] as const) {
      if (!node) continue;
      node.gain.cancelScheduledValues(this.now);
      node.gain.setTargetAtTime(value, this.now, 0.18);
    }
  }
  async bed() {
    if (this.bedStarted || this.disposed) return;
    this.bedStarted = true;
    try {
      const buffer = await newsAudioBuffer(NEWS_MUSIC.bed);
      if (this.disposed || !this.context) return;
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(this.bedGain!);
      this.sources.add(source);
      source.start();
    } catch {}
  }
  play(
    buffer: AudioBuffer,
    voice = false,
    start = 0,
    duration = buffer.duration,
    onEnd?: () => void,
  ) {
    if (this.disposed || !this.context) return () => {};
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(voice ? this.voiceGain! : this.cueGain!);
    this.sources.add(source);
    let cancelled = false;
    source.onended = () => {
      this.sources.delete(source);
      source.disconnect();
      if (!cancelled && !this.disposed) onEnd?.();
    };
    const offset = Math.max(0, Math.min(start, buffer.duration));
    const length = Math.min(duration, buffer.duration - offset);
    if (length <= 0) {
      onEnd?.();
      return () => {};
    }
    source.start(0, offset, length);
    return () => {
      cancelled = true;
      try {
        source.stop();
      } catch {}
    };
  }
  async cue(
    kind: "opening" | "transition" | "ending",
    onEnd?: () => void,
    allowed: () => boolean = () => true,
  ) {
    const buffer = await newsAudioBuffer(NEWS_MUSIC[kind]);
    if (this.disposed || !allowed()) return () => {};
    return this.play(buffer, false, 0, buffer.duration, onEnd);
  }
  resume() {
    void this.context?.resume().catch(() => undefined);
  }
  pause() {
    void this.context?.suspend().catch(() => undefined);
  }
  dispose() {
    this.disposed = true;
    for (const source of this.sources) {
      source.onended = null;
      try {
        source.stop();
      } catch {}
      source.disconnect();
    }
    this.sources.clear();
    this.bedGain?.disconnect();
    this.cueGain?.disconnect();
    this.voiceGain?.disconnect();
  }
}
