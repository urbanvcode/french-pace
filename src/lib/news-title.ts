// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Page headlines can carry layout whitespace and live badges ("• Direct") from the h1. */
export function cleanHeadline(title: string) {
  return title
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:[•·|\-–—]\s*)*(?:en direct|direct|live)\b\s*[:\-–—•·]?\s*/iu, "")
    .trim();
}
