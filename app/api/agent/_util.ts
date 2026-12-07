import path from "path";
import { timingSafeEqual } from "crypto";
import { getSupabase } from "@/lib/supabase-server";
import type { SupabaseClient } from "@supabase/supabase-js";

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function authorized(req: Request): boolean {
  const envKey = (process.env.AGENT_API_KEY || "").trim();
  if (!envKey) return false;
  const header = (req.headers.get("x-api-key") || "").trim();
  if (!header) return false;
  return safeEqual(header, envKey);
}

export type AgentAuthResult = {
  ok: boolean;
  status?: number;
  error?: string;
  agentId?: string;
  agent?: any;
  supabase?: SupabaseClient;
};

export async function verifyAgentRequest(req: Request): Promise<AgentAuthResult> {
  const headerKey = (req.headers.get("x-api-key") || "").trim();
  const agentId = (req.headers.get("x-agent-id") || "STAND-01").trim();

  if (!headerKey) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  const supabase = getSupabase();
  const { data: agent, error } = await supabase
    .from("agents")
    .select("*")
    .eq("id", agentId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!agent) {
    return {
      ok: false,
      status: 403,
      error: "Agent tidak terdaftar atau sudah dihapus oleh Server Utama.",
    };
  }

  const perAgentKey = String(agent.api_key || "").trim();
  const fallbackEnvKey = (process.env.AGENT_API_KEY || "").trim();
  const expectedKey = perAgentKey || fallbackEnvKey;

  if (!expectedKey || !safeEqual(headerKey, expectedKey)) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }

  return { ok: true, agentId, agent, supabase };
}

export const jobPath = (id: string) =>
  path.join(process.cwd(), "data", "jobs", `${id}.json`);
export const filePath = (filename: string) =>
  path.join(process.cwd(), "data", "jobs", path.basename(filename));
