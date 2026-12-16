// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { editLocalEnvironment, localApiKey } from "@/lib/server/local-api-keys";
import { assertLocalSettingsOrigin } from "@/lib/server/local-request-origin";
import { localEnvPath } from "@/lib/runtime-paths";

const providers = {
  gemini: ["GEMINI_API_KEY", "GEMINI_MODEL"],
  anthropic: ["ANTHROPIC_API_KEY", "ANTHROPIC_MODEL"],
  openai: ["OPENAI_API_KEY", "OPENAI_MODEL"],
  openrouter: ["OPENROUTER_API_KEY", "OPENROUTER_MODEL"],
  elevenlabs: ["ELEVENLABS_API_KEY", "ELEVENLABS_MODEL"],
} as const;
type Provider = keyof typeof providers;
const envFile = localEnvPath();

async function currentText() {
  try {
    return await readFile(envFile, "utf8");
  } catch {
    return "";
  }
}
function hasValue(text: string, name: string) {
  return new RegExp(`^${name}=.+$`, "m").test(text);
}
function setValue(text: string, name: string, value: string) {
  const safe = value.replace(/[\r\n]/g, "").trim();
  const line = `${name}=${safe}`;
  const pattern = new RegExp(`^${name}=.*$`, "m");
  return pattern.test(text)
    ? text.replace(pattern, () => line)
    : `${text.trimEnd()}${text.trim() ? "\n" : ""}${line}\n`;
}
function removeValue(text: string, name: string) {
  return text.replace(new RegExp(`^${name}=.*(?:\r?\n)?`, "gm"), "");
}

export async function GET() {
  const text = await currentText();
  const status = Object.fromEntries(
    Object.entries(providers).map(([id, [key, model]]) => [
      id,
      {
        configured: hasValue(text, key),
        modelConfigured: hasValue(text, model),
      },
    ]),
  );
  status.elevenlabs.configured = !!(await localApiKey("ELEVENLABS_API_KEY"));
  return Response.json(status, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: Request) {
  try {
    const body = z
      .object({
        provider: z.enum([
          "gemini",
          "anthropic",
          "openai",
          "openrouter",
          "elevenlabs",
        ]),
        key: z.string().trim().min(8).max(500),
        model: z.string().max(150).optional(),
      })
      .parse(await jsonBody(request));
    if (body.provider === "elevenlabs") {
      assertLocalSettingsOrigin(request);
      if (!/^[A-Za-z0-9_-]+$/.test(body.key))
        throw new Error("La clé contient des caractères invalides.");
      await editLocalEnvironment({ ELEVENLABS_API_KEY: body.key });
      return Response.json({ configured: true, restartRequired: false });
    }
    const [keyName, modelName] = providers[body.provider as Provider];
    let text = await currentText();
    text = setValue(text, keyName, body.key);
    if (body.model) text = setValue(text, modelName, body.model);
    await writeFile(envFile, text, "utf8");
    return Response.json({ configured: true, restartRequired: true });
  } catch (error) {
    return failure(error);
  }
}
export async function DELETE(request: Request) {
  try {
    const { provider } = z
      .object({
        provider: z.enum([
          "gemini",
          "anthropic",
          "openai",
          "openrouter",
          "elevenlabs",
        ]),
      })
      .parse(await jsonBody(request));
    if (provider === "elevenlabs") {
      assertLocalSettingsOrigin(request);
      await editLocalEnvironment({
        ELEVENLABS_API_KEY: null,
        ELEVENLABS_MODEL: null,
      });
      return Response.json({ configured: false, restartRequired: false });
    }
    const [keyName, modelName] = providers[provider as Provider];
    let text = await currentText();
    text = removeValue(removeValue(text, keyName), modelName);
    await writeFile(envFile, text, "utf8");
    return Response.json({ configured: false, restartRequired: true });
  } catch (error) {
    return failure(error);
  }
}
