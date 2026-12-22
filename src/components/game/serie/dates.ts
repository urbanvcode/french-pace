// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
const at = (key: string) => new Date(`${key}T12:00:00`);
export const say = (key: string, options: Intl.DateTimeFormatOptions) => at(key).toLocaleDateString("fr-FR", options);
export const shortDay = (key: string) => say(key, { day: "numeric", month: "short" });
export const longDay = (key: string) => say(key, { weekday: "long", day: "numeric", month: "long" });
export const many = (count: number, one: string, more = `${one}s`) => `${count.toLocaleString("fr-FR")} ${count > 1 ? more : one}`;
export const upper = (text: string) => text.charAt(0).toLocaleUpperCase("fr") + text.slice(1);
