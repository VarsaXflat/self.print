import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase-server";
import {
  getAgentRegistry,
  hashStandPin,
  loadSettingsPrinter,
  saveAgentRegistry,
} from "@/lib/agent-registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawCode = String(body.code || "").trim().toUpperCase();
    const password = String(body.password || "").trim();

    if (!rawCode) {
      return NextResponse.json(
        { error: "Masukkan kode unik dari Server Utama." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "PIN / Password stand minimal 6 karakter." },
        { status: 400 }
      );
    }

    const printerObj = await loadSettingsPrinter();
    const reg = getAgentRegistry(printerObj);

    let matchedAgentId: string | null = null;
    for (const [agentId, entry] of Object.entries(reg)) {
      if (
        entry?.pairing_code &&
        entry.pairing_code.toUpperCase() === rawCode
      ) {
        matchedAgentId = agentId;
        break;
      }
    }

    if (!matchedAgentId) {
      return NextResponse.json(
        {
          error:
            "Kode unik tidak valid atau sudah pernah dipakai. Minta kode baru dari Server Utama.",
        },
        { status: 401 }
      );
    }

    const supabase = getSupabase();
    const { data: agent, error } = await supabase
      .from("agents")
      .select("id, name")
      .eq("id", matchedAgentId)
      .maybeSingle();

    if (error) throw error;
    if (!agent) {
      return NextResponse.json(
        { error: "Stand tidak ditemukan atau sudah dihapus oleh Server Utama." },
        { status: 404 }
      );
    }

    const { hash, salt } = hashStandPin(password);
    const nowIso = new Date().toISOString();

    // Kode unik langsung hangus setelah 1x dipakai + simpan hash PIN/Password stand
    await saveAgentRegistry((currentReg) => ({
      ...currentReg,
      [matchedAgentId!]: {
        ...(currentReg[matchedAgentId!] || { enabled: true }),
        pairing_code: null,
        pin_hash: hash,
        pin_salt: salt,
        activated_at: nowIso,
      },
    }));

    return NextResponse.json({
      ok: true,
      agentId: agent.id,
      agentName: agent.name || agent.id,
    });
  } catch (error) {
    console.error("STAND ACTIVATE ERROR:", error);
    return NextResponse.json(
      { error: "Gagal mengaktifkan stand." },
      { status: 500 }
    );
  }
}
