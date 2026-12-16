// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { cliEntrypoint } from "@/lib/ai/local-cli";

type ClientId = "gemini" | "claude-desktop" | "antigravity";
const runFile = promisify(execFile);
const home = process.env.USERPROFILE || process.env.HOME || "";
const appData = process.env.APPDATA || "";
const targets: Record<ClientId,{name:string;file:string}> = {
  gemini: { name: "Gemini CLI", file: path.join(home,".gemini","settings.json") },
  "claude-desktop": { name: "Claude Desktop", file: path.join(appData,"Claude","claude_desktop_config.json") },
  antigravity: { name: "Google Antigravity", file: path.join(home,".gemini","config","mcp_config.json") },
};
function serverConfig() {
  return { command: "node", args: [path.join(process.cwd(),"node_modules","tsx","dist","cli.mjs"),path.join(process.cwd(),"scripts","mcp-server.ts")], cwd: process.cwd() };
}
async function config(file:string) { try { return JSON.parse(await readFile(file,"utf8")); } catch { return {}; } }
async function statuses() {
  const configured = await Promise.all(Object.entries(targets).map(async ([id,target]) => {
    const body = await config(target.file);
    return { id, name: target.name, detected: existsSync(path.dirname(target.file)), connected: !!body.mcpServers?.frenchprep, file: target.file };
  }));
  let codexConnected = false;
  try { const text = await readFile(path.join(home,".codex","config.toml"),"utf8"); codexConnected = /\[mcp_servers\.frenchprep\]/.test(text); } catch {}
  return [{ id:"codex", name:"Codex", detected:!!cliEntrypoint("codex-cli"), connected:codexConnected, file:path.join(home,".codex","config.toml") },...configured];
}
export async function GET() { return Response.json(await statuses()); }
export async function POST(request:Request) {
  try {
    const { clients } = z.object({clients:z.array(z.enum(["codex","gemini","claude-desktop","antigravity"])).min(1)}).parse(await jsonBody(request));
    if (clients.includes("codex")) await runFile("powershell.exe",["-NoProfile","-ExecutionPolicy","Bypass","-File",path.join(process.cwd(),"scripts","connect-codex-mcp.ps1")],{windowsHide:true});
    for (const id of clients.filter((value)=>value!=="codex") as ClientId[]) {
      const target = targets[id];
      const body = await config(target.file);
      body.mcpServers = { ...(body.mcpServers || {}), frenchprep: serverConfig() };
      await mkdir(path.dirname(target.file),{recursive:true});
      await writeFile(target.file,JSON.stringify(body,null,2),"utf8");
    }
    return Response.json(await statuses());
  } catch (error) { return failure(error); }
}
export async function DELETE(request:Request) {
  try {
    const { client } = z.object({client:z.enum(["codex","gemini","claude-desktop","antigravity"])}).parse(await jsonBody(request));
    if (client === "codex") {
      const executable = cliEntrypoint("codex-cli");
      if (executable) await runFile(executable,["mcp","remove","frenchprep"],{windowsHide:true});
      return Response.json(await statuses());
    }
    const target = targets[client as ClientId];
    const body = await config(target.file);
    if (body.mcpServers) delete body.mcpServers.frenchprep;
    await mkdir(path.dirname(target.file),{recursive:true});
    await writeFile(target.file,JSON.stringify(body,null,2),"utf8");
    return Response.json(await statuses());
  } catch (error) { return failure(error); }
}
