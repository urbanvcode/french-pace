// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import QuestionSample from "./QuestionSample";

export default async function QuestionPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  const { state } = await searchParams;
  return (
    <QuestionSample
      start={state === "wrong" || state === "right" ? state : "idle"}
    />
  );
}
