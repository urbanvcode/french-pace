// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

/** Measured supplied PCM loops: target RMS 0.05 before the volume slider,
 * with a 0.85 peak cap. No speech-dependent pumping or generated noise. */
const recordingGains: Record<string, number> = {
  "airport.wav": 4.86,
  "beach.wav": 4.731,
  "busycafe.wav": 4.559,
  "busyrestaurant.wav": 1.2,
  "busystation.wav": 0.37,
  "busystreet.wav": 2.391,
  "cafe.wav": 7.932,
  "cinemahall.wav": 0.678,
  "heavyrain.wav": 1.907,
  "home.wav": 21.329,
  "insidebus.wav": 2.084,
  "insidecar.wav": 1.406,
  "insidetrain.wav": 1.91,
  "museum.wav": 8.133,
  "office.wav": 29.757,
  "outdoormarket.wav": 3.399,
  "park.wav": 7.978,
  "rain.wav": 8.209,
  "reception_waitingroom.wav": 2.941,
  "restaurant.wav": 2.446,
  "school.wav": 15.298,
  "seaside.wav": 1.077,
  "shop.wav": 8.761,
  "station.wav": 1.516,
  "street.wav": 4.432,
  "studio.wav": 34.59,
  "supermarket.wav": 0.487,
};
export function ambienceRecordingGain(url: string) {
  const filename = (url.split("?")[0].split("/").at(-1) || "").replace(
    /\.(mp3|ogg)$/i,
    ".wav",
  );
  return recordingGains[filename] ?? 1;
}

/** Recorded loops only: no procedural noise and no speech-driven volume changes. */
export function createSceneAmbience(url?: string) {
  if (!url || typeof Audio === "undefined") return null;
  const audio = new Audio(url);
  audio.loop = true;
  audio.preload = "auto";
  audio.volume = 0.35;
  const boost = ambienceRecordingGain(url);
  let context: AudioContext | undefined;
  let source: MediaElementAudioSourceNode | undefined;
  let gain: GainNode | undefined;
  if (boost > 1 && typeof AudioContext !== "undefined") {
    try {
      context = new AudioContext();
      source = context.createMediaElementSource(audio);
      gain = context.createGain();
      gain.gain.value = boost;
      source.connect(gain).connect(context.destination);
    } catch {
      source?.disconnect();
      if (context) void context.close().catch(() => {});
      context = undefined;
    }
  }
  let disposed = false;
  return {
    setLevel(value: number) {
      const level = Math.max(0, Math.min(1, value)) * 0.55;
      audio.volume = context ? level : Math.min(1, level * boost);
    },
    start() {
      if (!disposed) {
        if (context) void context.resume().catch(() => {});
        void audio.play().catch(() => {});
      }
    },
    stop() {
      audio.pause();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      source?.disconnect();
      gain?.disconnect();
      if (context) void context.close().catch(() => {});
    },
  };
}
