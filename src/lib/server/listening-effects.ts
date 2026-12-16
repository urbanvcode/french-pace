// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ListeningChannel } from "../listening-scene";

/** Apply communication-device colour to mono 24kHz PCM without changing timing. */
export function applyListeningEffect(pcm: Buffer, channel: ListeningChannel) {
  if (channel === "direct") return pcm;
  const output = Buffer.alloc(pcm.length);
  const rate = 24000;
  const high = channel === "phone" ? 310 : channel === "voicemail" ? 220 : 180;
  const low =
    channel === "phone" ? 3300 : channel === "voicemail" ? 2800 : 4400;
  const hp = 1 / (1 + (2 * Math.PI * high) / rate);
  const lp = 1 - Math.exp((-2 * Math.PI * low) / rate);
  const previous = [0, 0, 0],
    highPassed = [0, 0, 0],
    lowPassed = [0, 0, 0];
  let inputPower = 0,
    outputPower = 0;
  const processed = new Float32Array(pcm.length / 2);
  const delay = new Float32Array(Math.round(rate * 0.055));
  for (let i = 0; i < pcm.length / 2; i++) {
    const sample = pcm.readInt16LE(i * 2) / 32768;
    let filtered = sample;
    for (let stage = 0; stage < 3; stage++) {
      highPassed[stage] = hp * (highPassed[stage] + filtered - previous[stage]);
      previous[stage] = filtered;
      lowPassed[stage] += lp * (highPassed[stage] - lowPassed[stage]);
      filtered = lowPassed[stage];
    }
    let value = Math.tanh(filtered * 2.2) / 2.2;
    if (channel === "voicemail") value = Math.round(value * 2048) / 2048;
    if (channel === "loudspeaker") {
      const pos = i % delay.length;
      const reflection = delay[pos];
      delay[pos] = value;
      value = value * 0.8 + reflection * 0.3;
    }
    processed[i] = value;
    inputPower += sample * sample;
    outputPower += value * value;
  }
  const gain = outputPower
    ? Math.min(3, Math.sqrt(inputPower / outputPower))
    : 1;
  for (let i = 0; i < processed.length; i++) {
    const value = processed[i] * gain;
    output.writeInt16LE(
      Math.max(-32768, Math.min(32767, Math.round(value * 32768))),
      i * 2,
    );
  }
  return output;
}
