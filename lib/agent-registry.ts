import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { getSupabase } from "@/lib/supabase-server";

export type AgentRegistryEntry = {
  enabled: boolean;
  pairing_code?: string | null;
  pin_hash?: string | null;
  pin_salt?: string | null;
  activated_at?: string | null;
};

export type AgentRegistryMap = Record<string, AgentRegistryEntry>;

const PAIRING_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generatePairingCode(): string {
  const bytes = randomBytes(6);
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += PAIRING_CHARS[bytes[i] % PAIRING_CHARS.length];
  }
  return `SPV-${code}`;
}

export function generateAgentId(): string {
  return `AGENT-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export function generateAgentApiKey(): string {
  return randomBytes(24).toString("hex");
}

export function hashStandPin(pin: string): { hash: string; salt: string } {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(pin, salt, 32).toString("hex");
  return { hash, salt };
}

export function verifyStandPin(
  pin: string,
  hash?: string | null,
  salt?: string | null
): boolean {
  if (!pin || !hash || !salt) return false;
  try {
    const derived = scryptSync(pin, salt, 32);
    const expected = Buffer.from(hash, "hex");
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export async function loadSettingsPrinter(): Promise<Record<string, any>> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("settings")
    .select("printer")
    .eq("id", 1)
    .maybeSingle();

  if (error) throw error;
  return (
    data?.printer && typeof data.printer === "object" ? data.printer : {}
  ) as Record<string, any>;
}

export function getAgentRegistry(printerObj: Record<string, any>): AgentRegistryMap {
  const raw = printerObj?.agentRegistry;
  if (!raw || typeof raw !== "object") return {};
  return { ...raw };
}

export function isAgentEnabled(
  printerObj: Record<string, any>,
  agentId: string
): boolean {
  if (printerObj?.agentEnabled === false) return false;
  const reg = getAgentRegistry(printerObj);
  if (reg[agentId] && reg[agentId].enabled === false) return false;
  return true;
}

export async function saveAgentRegistry(
  updater: (
    reg: AgentRegistryMap,
    printerObj: Record<string, any>
  ) => AgentRegistryMap
): Promise<AgentRegistryMap> {
  const supabase = getSupabase();
  const printerObj = await loadSettingsPrinter();
  const currentReg = getAgentRegistry(printerObj);
  const nextReg = updater(currentReg, printerObj);

  const nextPrinter = {
    ...printerObj,
    agentRegistry: nextReg,
  };

  const { error } = await supabase
    .from("settings")
    .update({
      printer: nextPrinter,
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);

  if (error) throw error;
  return nextReg;
}
