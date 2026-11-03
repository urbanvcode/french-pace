export type TextMode = "reading" | "writing";

export type TextHistoryItem = {
  id: string;
  mode: TextMode;
  title: string;
  date: string;
  status: string;
};
