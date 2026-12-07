import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { getSupabase } from "@/lib/supabase-server";

export type StandPaymentConfig = {
  cod: {
    enabled: boolean;
    note?: string;
  };
  bank: {
    enabled: boolean;
    bankName?: string;
    accountNumber?: string;
    accountHolder?: string;
  };
  qris: {
    enabled: boolean;
    storagePath?: string | null;
    note?: string;
  };
};

export const DEFAULT_PAYMENT_CONFIG: StandPaymentConfig = {
  cod: { enabled: true, note: "Bayar tunai saat mengambil hasil cetak." },
  bank: { enabled: false, bankName: "", accountNumber: "", accountHolder: "" },
  qris: { enabled: false, storagePath: null, note: "Scan QRIS sebelum/saat pengambilan." },
};

export const ALL_MEDIA_KEYS = [
  "hvs",
  "matte",
  "premium_glossy",
  "photo_glossy",
] as const;

export const ALL_PAPER_KEYS = ["A4", "F4", "custom"] as const;

export type AgentRegistryEntry = {
  enabled: boolean; // kontrol Server Utama (Master)
  stand_open?: boolean; // saklar Buka/Tutup stand untuk konsumen (default true)
  stand_active?: boolean; // tombol Printer = ON/OFF untuk Print Agent (default true)
  username?: string | null;
  pairing_code?: string | null;
  pin_hash?: string | null;
  pin_salt?: string | null;
  activated_at?: string | null;
  payment?: StandPaymentConfig;
  default_paper?: string | null;
  default_media?: string | null;
  supported_media?: string[] | null;
  supported_papers?: string[] | null;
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

export function normalizeUsername(raw: string): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "");
}

export function normalizePaymentConfig(raw: any): StandPaymentConfig {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    cod: {
      enabled: src.cod?.enabled !== undefined ? Boolean(src.cod.enabled) : true,
      note: String(src.cod?.note ?? DEFAULT_PAYMENT_CONFIG.cod.note).slice(0, 200),
    },
    bank: {
      enabled: Boolean(src.bank?.enabled),
      bankName: String(src.bank?.bankName || "").trim().slice(0, 60),
      accountNumber: String(src.bank?.accountNumber || "").trim().slice(0, 40),
      accountHolder: String(src.bank?.accountHolder || "").trim().slice(0, 80),
    },
    qris: {
      enabled: Boolean(src.qris?.enabled),
      storagePath: src.qris?.storagePath ? String(src.qris.storagePath) : null,
      note: String(src.qris?.note ?? DEFAULT_PAYMENT_CONFIG.qris.note).slice(0, 200),
    },
  };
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

export function findAgentIdByIdentifier(
  reg: AgentRegistryMap,
  identifier: string
): string | null {
  const raw = String(identifier || "").trim();
  if (!raw) return null;
  const upper = raw.toUpperCase();
  if (reg[upper]) return upper;

  const uname = normalizeUsername(raw);
  if (!uname) return null;
  for (const [id, entry] of Object.entries(reg)) {
    if (entry?.username && normalizeUsername(entry.username) === uname) {
      return id;
    }
  }
  return null;
}

export function isAgentEnabled(
  printerObj: Record<string, any>,
  agentId: string
): boolean {
  if (printerObj?.agentEnabled === false) return false;
  const reg = getAgentRegistry(printerObj);
  const entry = reg[agentId];
  if (entry && entry.enabled === false) return false;
  if (entry && entry.stand_active === false) return false;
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
