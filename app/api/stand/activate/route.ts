import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase-server";
import {
  DEFAULT_PAYMENT_CONFIG,
  getAgentRegistry,
  hashStandPin,
  loadSettingsPrinter,
  normalizeUsername,
  saveAgentRegistry,
} from "@/lib/agent-registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawCode = String(body.code || "").trim().toUpperCase();
    const username = normalizeUsername(body.username || "");
    const password = String(body.password || "").trim();

    if (!rawCode) {
      return NextResponse.json(
        { error: "Masukkan kode unik dari Server Utama." },
        { status: 400 }
      );
    }

    if (username.length < 3 || username.length > 30) {
      return NextResponse.json(
        { error: "Username stand minimal 3 karakter (huruf, angka, titik, _ atau -)." },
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

    // Pastikan username belum dipakai stand lain
    for (const [otherId, entry] of Object.entries(reg)) {
      if (
        otherId !== matchedAgentId &&
        entry?.username &&
        normalizeUsername(entry.username) === username
      ) {
        return NextResponse.json(
          { error: `Username "${username}" sudah dipakai stand lain. Pilih username lain.` },
          { status: 409 }
        );
      }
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

    await saveAgentRegistry((currentReg) => ({
      ...currentReg,
      [matchedAgentId!]: {
        ...(currentReg[matchedAgentId!] || { enabled: true }),
        username,
        stand_active: true,
        pairing_code: null,
        pin_hash: hash,
        pin_salt: salt,
        activated_at: nowIso,
        payment: currentReg[matchedAgentId!]?.payment || DEFAULT_PAYMENT_CONFIG,
      },
    }));

    return NextResponse.json({
      ok: true,
      agentId: agent.id,
      agentName: agent.name || agent.id,
      username,
    });
  } catch (error) {
    console.error("STAND ACTIVATE ERROR:", error);
    return NextResponse.json(
      { error: "Gagal mengaktifkan stand." },
      { status: 500 }
    );
  }
}
