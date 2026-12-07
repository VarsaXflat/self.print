import { timingSafeEqual } from "crypto";
import { getSupabase } from "@/lib/supabase-server";
import {
  getAgentRegistry,
  loadSettingsPrinter,
  verifyStandPin,
} from "@/lib/agent-registry";

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Hanya Server Utama (Master Admin) dengan ADMIN_PIN.
 */
export async function adminOk(req: Request): Promise<boolean> {
  const envPin = (process.env.ADMIN_PIN || "").trim();
  if (!envPin) {
    console.error("ADMIN_PIN belum dikonfigurasi di environment.");
    return false;
  }

  const header = (req.headers.get("x-admin-pin") || "").trim();
  if (!header) {
    return false;
  }

  return safeEqual(header, envPin);
}

export type OperatorAuth = {
  ok: boolean;
  role?: "master" | "stand";
  agentId?: string;
  agentName?: string;
};

/**
 * Mengizinkan Server Utama (x-admin-pin) ATAU Operator Stand (x-stand-id + x-stand-pin).
 */
export async function operatorOrAdminOk(req: Request): Promise<OperatorAuth> {
  if (await adminOk(req)) {
    return { ok: true, role: "master" };
  }

  const standId = (req.headers.get("x-stand-id") || "").trim();
  const standPin = (req.headers.get("x-stand-pin") || "").trim();
  if (!standId || !standPin) {
    return { ok: false };
  }

  try {
    const printerObj = await loadSettingsPrinter();
    const reg = getAgentRegistry(printerObj);
    const resolvedId =
      reg[standId.toUpperCase()]
        ? standId.toUpperCase()
        : Object.entries(reg).find(
            ([, e]) =>
              e?.username &&
              e.username.toLowerCase() === standId.toLowerCase()
          )?.[0] || "";

    if (!resolvedId) {
      return { ok: false };
    }

    const agentRes = await getSupabase()
      .from("agents")
      .select("id, name")
      .eq("id", resolvedId)
      .maybeSingle();

    if (agentRes.error || !agentRes.data) {
      return { ok: false };
    }

    const entry = reg[resolvedId];
    if (!entry || !verifyStandPin(standPin, entry.pin_hash, entry.pin_salt)) {
      return { ok: false };
    }

    return {
      ok: true,
      role: "stand",
      agentId: agentRes.data.id,
      agentName: agentRes.data.name || agentRes.data.id,
    };
  } catch (err) {
    console.error("STAND AUTH ERROR:", err);
    return { ok: false };
  }
}
