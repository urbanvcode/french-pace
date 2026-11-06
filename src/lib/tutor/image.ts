/**
 * Getting a picture ready to send. A request carries about 2 MB at most, so a larger picture is made
 * smaller here rather than refused. Pictures are never stored.
 */
export type TutorImage = { name: string; mimeType: string; base64: string };

/** Base64 characters that fit in a request with its message and context beside them. */
export const MAX_IMAGE_CHARS = 1_700_000;
const LONGEST_SIDE = 1600;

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

async function smaller(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}

export async function prepareImage(file: File): Promise<{ image: TutorImage } | { error: string }> {
  if (!file.type.startsWith("image/")) return { error: IMAGE_NOT_READABLE };
  const name = file.name || "capture.png";
  try {
    const whole = toBase64(await readAsDataUrl(file));
    if (whole.length <= MAX_IMAGE_CHARS) return { image: { name, mimeType: file.type, base64: whole } };
    const reduced = toBase64(await smaller(file));
    if (reduced.length > MAX_IMAGE_CHARS) return { error: IMAGE_TOO_LARGE };
    return { image: { name, mimeType: "image/jpeg", base64: reduced } };
  } catch {
    return { error: IMAGE_NOT_READABLE };
  }
}
