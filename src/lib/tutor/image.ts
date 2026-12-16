// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Getting a picture ready to send. A request carries about 2 MB at most, so a larger picture is made
 * smaller here rather than refused. Pictures are never stored.
 */
export type TutorImage = { name: string; mimeType: string; base64: string };

/** Base64 characters that fit in a request with its message and context beside them. */
export const MAX_IMAGE_CHARS = 1_700_000;
const LONGEST_SIDES = [1600, 1200, 900, 640];

export const IMAGE_NOT_READABLE = "Ce fichier n’est pas une image lisible (PNG, JPEG ou WebP).";
export const IMAGE_TOO_LARGE = "Cette image reste trop lourde. Essayez avec une capture plus petite.";

const toBase64 = (url: string) => url.slice(url.indexOf(",") + 1);

function readAsDataUrl(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Steps down until it fits; a busy photo needs more steps than a screenshot. */
async function smaller(file: File) {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    for (const side of LONGEST_SIDES) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const base64 = toBase64(canvas.toDataURL("image/jpeg", 0.82));
      if (base64.length <= MAX_IMAGE_CHARS) return base64;
    }
    return null;
  } finally {
    bitmap.close();
  }
}

export async function prepareImage(file: File): Promise<{ image: TutorImage } | { error: string }> {
  if (!file.type.startsWith("image/")) return { error: IMAGE_NOT_READABLE };
  const name = file.name || "capture.png";
  try {
    const whole = toBase64(await readAsDataUrl(file));
    if (whole.length <= MAX_IMAGE_CHARS) return { image: { name, mimeType: file.type, base64: whole } };
    const reduced = await smaller(file);
    if (!reduced) return { error: IMAGE_TOO_LARGE };
    return { image: { name, mimeType: "image/jpeg", base64: reduced } };
  } catch {
    return { error: IMAGE_NOT_READABLE };
  }
}
