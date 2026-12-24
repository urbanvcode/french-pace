// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** App-level exclusions leave the connected ElevenLabs voice library untouched. */
export function allowedElevenVoice(voice: { name: string }) {
  const name = voice.name.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
  // Only this Adam: another voice may share the first name.
  return !/^gaelle(?:\b|$)|^adam\b.*\bwarm and friendly\b/u.test(name);
}
