// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * HTTP reply bodies for each provider, written from the installed SDKs' types
 * (@google/genai 2.23, @anthropic-ai/sdk 0.127, openai 7.20) because capturing
 * real ones would spend quota. OpenRouter's extras come from its documentation.
 * Usage is always 10 in, 5 out, so the tests can check it the same way.
 */
const gemini = (finishReason: string, text?: string) => ({
  candidates: [
    {
      content: { role: "model", ...(text === undefined ? {} : { parts: [{ text }] }) },
      finishReason,
    },
  ],
  usageMetadata: {
    promptTokenCount: 10,
    candidatesTokenCount: 5,
    thoughtsTokenCount: 2,
    totalTokenCount: 17,
  },
});

const anthropic = (stopReason: string, content: unknown[], extra = {}) => ({
  id: "msg_recorded",
  type: "message",
  role: "assistant",
  model: "model-a",
  content,
  stop_reason: stopReason,
  stop_sequence: null,
  usage: { input_tokens: 10, output_tokens: 5 },
  ...extra,
});
const anthropicText = (text: string) => [{ type: "text", text }];

const chat = (finishReason: string | null, content: string | null, extra = {}) => ({
  id: "chatcmpl-recorded",
  object: "chat.completion",
  created: 1_793_000_000,
  model: "model-a",
  choices: [
    {
      index: 0,
      message: { role: "assistant", content, refusal: null, ...extra },
      finish_reason: finishReason,
      logprobs: null,
    },
  ],
  usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
});

export const COMPLETE = '{"title":"ok"}';
export const PARTIAL = '{"title":"cou';

const openaiStyle = {
  complete: chat("stop", COMPLETE),
  truncated: chat("length", PARTIAL),
  truncatedNoText: chat("length", null),
  empty: chat("stop", ""),
  blocked: chat("content_filter", null),
};

export const RECORDED = {
  gemini: {
    complete: gemini("STOP", COMPLETE),
    truncated: gemini("MAX_TOKENS", PARTIAL),
    // Thinking used the whole limit.
    truncatedNoText: gemini("MAX_TOKENS"),
    empty: gemini("STOP"),
    blocked: gemini("SAFETY"),
    otherFinish: gemini("OTHER", COMPLETE),
    error: (code: number) => ({ error: { code, message: `recorded ${code}`, status: "ERROR" } }),
  },
  anthropic: {
    complete: anthropic("end_turn", anthropicText(COMPLETE)),
    truncated: anthropic("max_tokens", anthropicText(PARTIAL)),
    truncatedNoText: anthropic("max_tokens", [
      { type: "thinking", thinking: "", signature: "recorded" },
    ]),
    empty: anthropic("end_turn", []),
    blocked: anthropic("refusal", [], {
      stop_details: { type: "refusal", category: "cyber", explanation: null },
    }),
    otherFinish: anthropic("pause_turn", anthropicText(COMPLETE)),
    error: (code: number) => ({
      type: "error",
      error: { type: "recorded_error", message: `recorded ${code}` },
    }),
  },
  openai: {
    ...openaiStyle,
    otherFinish: chat("tool_calls", COMPLETE),
    error: (code: number) => ({ error: { message: `recorded ${code}`, type: "error", code: null } }),
  },
  openrouter: {
    ...openaiStyle,
    otherFinish: chat(null, COMPLETE),
    error: (code: number) => ({ error: { code, message: `recorded ${code}`, metadata: {} } }),
  },
};

/** OpenRouter errors that arrive with HTTP 200. */
export const OPENROUTER_BODY_ERRORS = {
  rateLimited: { error: { code: 429, message: "Rate limit exceeded", metadata: {} } },
  midReply: {
    ...chat("error", ""),
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: "", refusal: null },
        finish_reason: "error",
        native_finish_reason: "error",
        error: { code: 502, message: "Upstream failed" },
      },
    ],
  },
};
