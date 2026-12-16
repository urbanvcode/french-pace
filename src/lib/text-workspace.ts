// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
export type TextMode = "reading" | "writing";

export type TextHistoryItem = {
  id: string;
  mode: TextMode;
  title: string;
  date: string;
  status: string;
};
