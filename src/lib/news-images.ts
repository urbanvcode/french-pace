export type NewsImageAsset = { url: string; width?: number; height?: number };

export function newsImageDimensions(value: string): {
  width?: number;
  height?: number;
} {
  const size = value.match(/\/(\d{2,5})x(\d{2,5})(?:\/|$)/u);
  return size ? { width: Number(size[1]), height: Number(size[2]) } : {};
}
