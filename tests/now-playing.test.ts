// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import {
  AUDIO_STATE_EVENT,
  pauseFrenchAudio,
  playFrenchAudio,
  playFrenchSequence,
  resumeFrenchAudio,
  seekFrenchAudio,
  sentenceAtWord,
  setFrenchAudioSpeed,
  stopFrenchAudio,
  saveAudioSettings,
  getAudioSettings,
  splitTextForTts,
  holdWordAudio,
} from "../src/lib/audioSettings";
import {
  clampSeek,
  clearNowPlaying,
  formatClock,
  formatSpeed,
  getNowPlaying,
  locateInTimeline,
  publishNowPlaying,
  speedChoices,
  timelineDurations,
  timelinePosition,
  timelineTotal,
  trackAudioElement,
  wayBackFrom,
} from "../src/lib/now-playing";
import type { NowPlaying } from "../src/lib/now-playing";

/**
 * U.7: the sound popup's record, and the shared player over several clips. The browser parts here
 * are fakes, so timing is the test's and nothing is requested; the real player is in
 * tests/browser/sound-player.spec.ts.
 */

class FakeAudio extends EventTarget {
  static all: FakeAudio[] = [];
  /** The next clips' lengths, as the file would say once loaded. */
  static duration = 20;
  preload = "";
  defaultPlaybackRate = 1;
  playbackRate = 1;
  currentTime = 0;
  duration = NaN;
  paused = true;
  ended = false;
  error: unknown = null;
  readyState = 0;
  private source = "";
  constructor() {
    super();
    FakeAudio.all.push(this);
  }
  get src() {
    return this.source;
  }
  /** As a browser does, setting a source runs the load steps, which reset the rate. */
  set src(value: string) {
    this.source = value;
    this.playbackRate = this.defaultPlaybackRate;
    this.duration = FakeAudio.duration;
    this.readyState = 4;
  }
  load() {
    this.playbackRate = this.defaultPlaybackRate;
    if (this.source) queueMicrotask(() => this.dispatchEvent(new Event("loadedmetadata")));
  }
  async play() {
    this.paused = false;
    this.dispatchEvent(new Event("durationchange"));
    this.dispatchEvent(new Event("play"));
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
  removeAttribute() {
    this.source = "";
  }
  /** Plays to the end, as a browser does: paused first, then ended. */
  finish() {
    this.ended = true;
    this.currentTime = this.duration;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
    this.dispatchEvent(new Event("ended"));
  }
  tick(time: number) {
    this.currentTime = time;
    this.dispatchEvent(new Event("timeupdate"));
  }
}

const requested: string[] = [];
const events: { playing?: boolean; paused?: boolean; text?: string }[] = [];
const memory = new Map<string, string>();
const target = new EventTarget();
Object.assign(globalThis, {
  window: Object.assign(target, {
    location: { pathname: "/easy-news/article", search: "?from=home" },
    localStorage: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => memory.set(key, value),
    },
  }),
  localStorage: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => memory.set(key, value),
  },
  Audio: FakeAudio,
  requestAnimationFrame: () => 1,
  cancelAnimationFrame: () => {},
  fetch: async (url: string) => {
    requested.push(url);
    return new Response(new Blob(["sound"]), { status: 200 });
  },
});
URL.createObjectURL = () => "blob:clip";
URL.revokeObjectURL = () => {};


target.addEventListener(AUDIO_STATE_EVENT, (event) => {
  events.push((event as CustomEvent).detail);
});

// Long enough for a fake request's body to be read on a loaded machine.
const settle = () => new Promise((resolve) => setTimeout(resolve, 40));
const last = () => FakeAudio.all[FakeAudio.all.length - 1];
const now = () => getNowPlaying() as NowPlaying;
const clips = [
  "Première partie. Elle a deux phrases.",
  "Deuxième partie, un peu plus longue que la première.",
  "Troisième et dernière partie.",
];

beforeEach(() => {
  stopFrenchAudio();
  FakeAudio.all = [];
  FakeAudio.duration = 20;
  requested.length = 0;
  events.length = 0;
  memory.clear();
});

test("the timeline: a clip's length replaces its estimate, and the others scale with how far off it was", () => {
  assert.deepEqual(timelineDurations([10, 10, 20], [null, null, null]), [10, 10, 20]);
  assert.deepEqual(timelineDurations([10, 10, 20], [15, null, null]), [15, 15, 30]);
  assert.deepEqual(timelineDurations([10, 10, 20], [15, 5, null]), [15, 5, 20]);
});

test("the timeline: a place maps to a clip and back, across its edges", () => {
  const durations = [10, 5, 20];
  assert.equal(timelineTotal(durations), 35);
  assert.deepEqual(locateInTimeline(durations, 0), { index: 0, offset: 0 });
  assert.deepEqual(locateInTimeline(durations, 9.5), { index: 0, offset: 9.5 });
  assert.deepEqual(locateInTimeline(durations, 10), { index: 1, offset: 0 });
  assert.deepEqual(locateInTimeline(durations, 16), { index: 2, offset: 1 });
  assert.deepEqual(locateInTimeline(durations, 99), { index: 2, offset: 20 });
  assert.equal(timelinePosition(durations, 2, 1), 16);
  assert.equal(clampSeek(-4, 35), 0);
  assert.equal(clampSeek(99, 35), 34.95);
  assert.equal(clampSeek(Number.NaN, 35), 0);
});

test("words for the popup: clock, speed, the speed in use, the way back", () => {
  assert.equal(formatClock(0), "0:00");
  assert.equal(formatClock(75.9), "1:15");
  assert.equal(formatClock(Number.NaN), "0:00");
  assert.equal(formatSpeed(1.25), "1,25×");
  assert.equal(formatSpeed(1), "1×");
  assert.deepEqual(speedChoices([0.75, 1, 1.25], 1), [0.75, 1, 1.25]);
  assert.deepEqual(speedChoices([0.75, 1, 1.25], 0.85), [0.75, 0.85, 1, 1.25]);
  assert.equal(wayBackFrom("/lesson/1?tab=a", "/lesson/1"), null);
  assert.equal(wayBackFrom("/lesson/1?tab=a", "/planner"), "/lesson/1?tab=a");
  assert.equal(wayBackFrom("https://example.com/x", "/planner"), null);
  assert.equal(wayBackFrom("//example.com/x", "/planner"), null);
});

test("the current sentence follows the same word count as the karaoke", () => {
  const text = "L'été arrive. Les enfants jouent-ils dehors ? Oui, souvent !";
  assert.equal(sentenceAtWord(text, 0), "L'été arrive.");
  assert.equal(sentenceAtWord(text, 1), "L'été arrive.");
  assert.equal(sentenceAtWord(text, 2), "Les enfants jouent-ils dehors ?");
  assert.equal(sentenceAtWord(text, 5), "Les enfants jouent-ils dehors ?");
  assert.equal(sentenceAtWord(text, 6), "Oui, souvent !");
  assert.equal(sentenceAtWord(text, 99), "Oui, souvent !");
  assert.equal(sentenceAtWord("", 0), null);
});

test("only the owner clears the record: a stopped voice can't blank a screen that took over", () => {
  const voice = {};
  const screen = {};
  publishNowPlaying(voice, { title: "Voix" } as NowPlaying);
  publishNowPlaying(screen, { title: "Écran" } as NowPlaying);
  clearNowPlaying(voice);
  assert.equal(now().title, "Écran");
  clearNowPlaying(screen);
  assert.equal(getNowPlaying(), null);
});

test("every sound says what it is and where it came from, starting from the page it was started on", async () => {
  void playFrenchAudio("Bonjour.", { source: { title: "Mot du jour" } });
  assert.equal(now().title, "Mot du jour");
  assert.equal(now().href, "/easy-news/article?from=home");
  assert.equal(now().status, "loading");
  stopFrenchAudio();
  void playFrenchAudio("Bonjour.", { source: { title: "Leçon", href: "/lesson/3" } });
  assert.equal(now().href, "/lesson/3");
});

test("a question's text stays out of the popup, while the word's own events still carry it", async () => {
  void playFrenchAudio("La réponse à trouver.", { source: { title: "Question", hideText: true } });
  await settle();
  assert.equal(now().sentence, null);
  last().tick(1);
  assert.equal(now().sentence, null);
  assert.equal(events.at(-1)?.text, "La réponse à trouver.");
});

test("speed: rendered at 1× and played at the speed, surviving the browser's reset when a source loads", async () => {
  saveAudioSettings({ speed: 1.25 });
  void playFrenchAudio("Bonjour à tous.", { source: { title: "Mot" } });
  await settle();
  assert.equal(new URL(requested[0], "http://x").searchParams.get("speed"), "1");
  assert.equal(last().playbackRate, 1.25);
  assert.equal(now().speed, 1.25);
});

test("speed: changing it moves the sound at once, needs no new clip and becomes the default", async () => {
  void playFrenchAudio("Bonjour à tous.", { source: { title: "Mot" } });
  await settle();
  now().setSpeed(1.5);
  assert.equal(last().playbackRate, 1.5);
  assert.equal(now().speed, 1.5);
  assert.equal(requested.length, 1);
  assert.equal(getAudioSettings().speed, 1.5);
});

test("speed: Réglages reach what's playing", async () => {
  void playFrenchAudio("Bonjour à tous.", { source: { title: "Mot" } });
  await settle();
  saveAudioSettings({ speed: 0.75 });
  assert.equal(last().playbackRate, 0.75);
  assert.equal(now().speed, 0.75);
});

test("speed: a screen's own choice stays this sound's, and tells the screen when it changes", async () => {
  const told: number[] = [];
  void playFrenchAudio("Bonjour à tous.", {
    source: { title: "Mot" },
    customSettings: { speed: 0.85 },
    onSpeedChange: (rate) => told.push(rate),
  });
  await settle();
  assert.equal(last().playbackRate, 0.85);
  now().setSpeed(1);
  assert.deepEqual(told, [1]);
  assert.equal(last().playbackRate, 1);
  assert.notEqual(memory.has("frenchprep_audio_settings"), true);
});

test("several clips are one sound: one clock, no stop between them, one end", async () => {
  const seen: number[] = [];
  let ended = 0;
  let stopped = 0;
  const done = playFrenchSequence(clips, {
    source: { title: "Article" },
    onClip: (index) => seen.push(index),
    onEnded: () => ended++,
    onStop: () => stopped++,
  });
  await settle();
  events.length = 0; // Starting a sound stops the last one; only what follows counts.
  assert.equal(now().duration > 0, true);
  assert.equal(now().estimated, true);
  last().tick(12);
  assert.equal(now().position, 12);
  last().finish();
  await settle();
  assert.deepEqual(seen, [0, 1]);
  assert.equal(now().position, 20);
  assert.equal(getNowPlaying() !== null, true);
  assert.equal(events.filter((event) => event.playing === false && !event.paused).length, 0, "nothing said it stopped");
  assert.equal(events.filter((event) => event.paused).length, 0, "the end of a clip isn't a pause");
  last().tick(5);
  assert.equal(now().position, 25);
  last().finish();
  await settle();
  assert.deepEqual(seen, [0, 1, 2]);
  assert.equal(now().estimated, false, "every clip has been heard");
  assert.equal(now().duration, 60);
  last().finish();
  await done;
  assert.equal(getNowPlaying(), null);
  assert.equal(ended, 1);
  assert.equal(stopped, 0);
  assert.equal(events.at(-1)?.playing, false);
  assert.equal(requested.length, 3);
});

test("a seek inside the clip moves it; a seek past it loads the clip that holds the place", async () => {
  const seen: number[] = [];
  void playFrenchSequence(clips, { source: { title: "Article" }, onClip: (index) => seen.push(index) });
  await settle();
  events.length = 0;
  const first = last();
  now().seek(5);
  assert.equal(first.currentTime, 5);
  assert.equal(requested.length, 1);
  assert.equal(now().position, 5);

  const beyond = now().duration - 1;
  now().seek(beyond);
  assert.equal(now().position >= beyond - 0.001, true, "the bar goes there straight away");
  await settle();
  assert.equal(seen.at(-1), 2);
  assert.equal(last() !== first, true);
  assert.equal(last().paused, false);
  assert.equal(first.paused, true);
  assert.equal(requested.length, 2);
  assert.equal(last().currentTime > 0, true);
  assert.equal(events.filter((event) => event.playing === false && !event.paused).length, 0);
});

test("back across the start of a clip goes to the end of the clip before", async () => {
  void playFrenchSequence(clips, { source: { title: "Article" } });
  await settle();
  last().finish();
  await settle();
  last().tick(4);
  assert.equal(now().position, 24);
  now().seek(now().position - 10);
  await settle();
  assert.equal(last().currentTime, 14);
  assert.equal(now().position, 14);
  assert.equal(requested.length, 3, "the first clip came back");
});

test("a seek while paused stays paused, in the same clip or another, and play goes on from there", async () => {
  void playFrenchSequence(clips, { source: { title: "Article" } });
  await settle();
  const first = last();
  pauseFrenchAudio();
  assert.equal(now().status, "paused");
  now().seek(3);
  assert.equal(first.paused, true);
  assert.equal(now().status, "paused");
  now().seek(now().duration - 1);
  await settle();
  assert.equal(last() !== first, true);
  assert.equal(last().paused, true);
  assert.equal(now().status, "paused");
  assert.equal(events.at(-1)?.paused, true);
  assert.equal(last().currentTime > 0, true);
  resumeFrenchAudio();
  await settle();
  assert.equal(last().paused, false);
  assert.equal(now().status, "playing");
});

test("a pause while a clip is loading holds it, and the seek before it loaded is kept", async () => {
  void playFrenchSequence(clips, { source: { title: "Article" } });
  pauseFrenchAudio();
  assert.equal(now().status, "paused");
  now().seek(2);
  await settle();
  assert.equal(last().paused, true);
  assert.equal(last().currentTime, 2);
  resumeFrenchAudio();
  await settle();
  assert.equal(last().paused, false);
});

test("the speed carries over to the next clip and to a clip reached by seeking", async () => {
  void playFrenchSequence(clips, { source: { title: "Article" } });
  await settle();
  now().setSpeed(1.25);
  last().finish();
  await settle();
  assert.equal(last().playbackRate, 1.25);
  now().seek(now().duration - 1);
  await settle();
  assert.equal(last().playbackRate, 1.25);
});

test("seeking is out of the question where the source says so, with its reason, and so is the speed", async () => {
  void playFrenchAudio("Votre réponse, s'il vous plaît.", {
    source: { title: "Examen", seekBlocked: "Pas de retour.", speedBlocked: "Vitesse imposée." },
  });
  await settle();
  assert.equal(now().seekBlocked, "Pas de retour.");
  assert.equal(now().speedBlocked, "Vitesse imposée.");
  last().tick(4);
  now().seek(1);
  assert.equal(last().currentTime, 4);
  now().setSpeed(1.5);
  assert.equal(last().playbackRate, 1);
  saveAudioSettings({ speed: 1.25 });
  assert.equal(last().playbackRate, 1);
});

test("a stop is one stop: the screen hears once and the sound is gone from the popup", async () => {
  let stopped = 0;
  const done = playFrenchSequence(clips, { source: { title: "Article" }, onStop: () => stopped++ });
  await settle();
  now().seek(now().duration - 1);
  stopFrenchAudio();
  await done;
  assert.equal(stopped, 1);
  assert.equal(getNowPlaying(), null);
  assert.equal(events.at(-1)?.playing, false);
  await settle();
  assert.equal(FakeAudio.all.filter((audio) => !audio.paused).length, 0, "nothing plays on after a stop");
});

test("a new sound replaces the old one's record and tells the old one it stopped", async () => {
  let stopped = 0;
  void playFrenchSequence(clips, { source: { title: "Article" }, onStop: () => stopped++ });
  await settle();
  void playFrenchAudio("Autre chose.", { source: { title: "Mot" } });
  assert.equal(stopped, 1);
  assert.equal(now().title, "Mot");
});

test("text too long for one request plays as clips by itself, and the whole of it", async () => {
  const sentence = "Une phrase assez ordinaire pour remplir cet article très long. ";
  const long = sentence.repeat(120);
  const parts = splitTextForTts(long.trim(), 2500);
  assert.equal(parts.length > 1, true);
  void playFrenchAudio(long, { source: { title: "Article" } });
  await settle();
  const text = new URL(requested[0], "http://x").searchParams.get("text")!;
  assert.equal(text.length <= 2500, true);
  assert.equal(now().duration > 60, true);
  last().finish();
  await settle();
  assert.equal(requested.length, 2);
});

test("a failed file gives up cleanly, and a failed request says so to the screen", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(null, { status: 500 })) as typeof fetch;
  let error = 0;
  await assert.rejects(
    playFrenchSequence(clips, { source: { title: "Article" }, onError: () => error++ }),
  );
  globalThis.fetch = realFetch;
  assert.equal(error, 1);
  assert.equal(getNowPlaying(), null);
  assert.equal(events.at(-1)?.playing, false);
});

test("the exam's hold still queues a sequence, and it plays when released", async () => {
  const release = holdWordAudio("exam");
  const done = playFrenchSequence(["Une prononciation."], { source: { title: "Mot" } });
  await settle();
  assert.equal(requested.length, 0);
  release();
  await settle();
  assert.equal(requested.length, 1);
  last().finish();
  await done;
});

function element() {
  return new FakeAudio() as unknown as HTMLAudioElement & FakeAudio;
}

test("a screen's own player reports once it plays, and a waiting one doesn't take the popup", async () => {
  const audio = element();
  audio.duration = 30;
  const tracked = trackAudioElement(audio, () => ({ title: "Écoute" }));
  assert.equal(getNowPlaying(), null);
  await audio.play();
  assert.equal(now().title, "Écoute");
  assert.equal(now().status, "playing");
  assert.equal(now().duration, 30);
  audio.tick(7);
  assert.equal(now().position, 7);
  audio.pause();
  assert.equal(now().status, "paused");
  tracked.release();
  assert.equal(getNowPlaying(), null);
});

test("a screen's player paused by another sound doesn't take the popup back", async () => {
  const audio = element();
  audio.duration = 30;
  const tracked = trackAudioElement(audio, () => ({ title: "Écoute" }));
  await audio.play();
  void playFrenchAudio("Un mot.", { source: { title: "Mot" } });
  audio.pause();
  audio.tick(4);
  assert.equal(now().title, "Mot");
  stopFrenchAudio();
  tracked.release();
});

test("the popup drives a screen's player through the screen's own controls, or the element when it has none", async () => {
  const audio = element();
  audio.duration = 30;
  const calls: string[] = [];
  const own = trackAudioElement(audio, () => ({
    title: "Écoute",
    seek: (at) => calls.push(`seek ${at}`),
    setSpeed: (rate) => calls.push(`speed ${rate}`),
    pause: () => calls.push("pause"),
    play: () => calls.push("play"),
  }));
  await audio.play();
  now().seek(999);
  now().setSpeed(1.25);
  now().pause();
  now().play();
  assert.deepEqual(calls, ["seek 29.95", "speed 1.25", "pause", "play"]);
  assert.equal(audio.playbackRate, 1, "the screen's control sets it");
  own.release();

  const plain = element();
  plain.duration = 30;
  const tracked = trackAudioElement(plain, () => ({ title: "Original" }));
  await plain.play();
  now().seek(12);
  now().setSpeed(0.75);
  assert.equal(plain.currentTime, 12);
  assert.equal(plain.playbackRate, 0.75);
  now().stop();
  assert.equal(plain.paused, true);
  assert.equal(getNowPlaying(), null);
  tracked.release();
});

test("a screen's player ends off the popup, shows its own sentence, and hides it when told", async () => {
  const audio = element();
  audio.duration = 30;
  let hidden = true;
  const tracked = trackAudioElement(audio, () => ({
    title: "Écoute",
    hideText: hidden,
    sentence: (at) => `Réplique à ${Math.floor(at)}`,
  }));
  await audio.play();
  audio.tick(3);
  assert.equal(now().sentence, null);
  hidden = false;
  tracked.refresh();
  assert.equal(now().sentence, "Réplique à 3");
  audio.finish();
  assert.equal(getNowPlaying(), null);
  tracked.release();
});
