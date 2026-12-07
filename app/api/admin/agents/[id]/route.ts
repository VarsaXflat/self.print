import { NextResponse } from "next/server";
import { adminOk } from "../../_util";
import { getSupabase } from "@/lib/supabase-server";
import {
  generateAgentApiKey,
  generatePairingCode,
  saveAgentRegistry,
} from "@/lib/agent-registry";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const PAIRING_TTL_MS = 15 * 60 * 1000;

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  if (!(await adminOk(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const id = String(params.id || "").trim();
    const body = await req.json().catch(() => ({}));
    const supabase = getSupabase();

    const { data: existing, error: getErr } = await supabase
      .from("agents")
      .select("id, name")
      .eq("id", id)
      .maybeSingle();

    if (getErr) throw getErr;
    if (!existing) {
      return NextResponse.json(
        { error: "Agent tidak ditemukan." },
        { status: 404 }
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();
    let newPairingCode: string | null = null;
    let newPairingExpires: string | null = null;

    const agentPatch: Record<string, any> = { updated_at: nowIso };
    if (typeof body.name === "string" && body.name.trim()) {
      agentPatch.name = body.name.trim().slice(0, 60);
    }
    if (body.regeneratePairing === true) {
      agentPatch.api_key = generateAgentApiKey();
      newPairingCode = generatePairingCode();
      newPairingExpires = new Date(now.getTime() + PAIRING_TTL_MS).toISOString();
    }

    if (Object.keys(agentPatch).length > 1) {
      const { error: updErr } = await supabase
        .from("agents")
        .update(agentPatch)
        .eq("id", id);
      if (updErr) throw updErr;
    }

    const nextReg = await saveAgentRegistry((reg) => {
      const prev = reg[id] || { enabled: true };
      return {
        ...reg,
        [id]: {
          ...prev,
          enabled:
            typeof body.enabled === "boolean" ? body.enabled : prev.enabled !== false,
          ...(newPairingCode
            ? {
                pairing_code: newPairingCode,
                pairing_expires_at: newPairingExpires,
              }
            : {}),
        },
      };
    });

    return NextResponse.json({
      ok: true,
      id,
      enabled: nextReg[id]?.enabled !== false,
      pairing_code: newPairingCode,
      pairing_expires_at: newPairingExpires,
    });
  } catch (error) {
    console.error("ADMIN AGENT PATCH ERROR:", error);
    return NextResponse.json(
      { error: "Gagal memperbarui agent." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  if (!(await adminOk(req))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const id = String(params.id || "").trim();
    const supabase = getSupabase();

    const { error } = await supabase.from("agents").delete().eq("id", id);
    if (error) throw error;

    await saveAgentRegistry((reg) => {
      const next = { ...reg };
      delete next[id];
      return next;
    });

    return NextResponse.json({ ok: true, deleted: id });
  } catch (error) {
    console.error("ADMIN AGENT DELETE ERROR:", error);
    return NextResponse.json(
      { error: "Gagal menghapus agent." },
      { status: 500 }
    );
  }
}
