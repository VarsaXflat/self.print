import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase-server";
import {
  getAgentRegistry,
  loadSettingsPrinter,
  verifyStandPin,
} from "@/lib/agent-registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const agentId = String(body.agentId || "").trim().toUpperCase();
    const password = String(body.password || "").trim();

    if (!agentId || !password) {
      return NextResponse.json(
        { error: "ID Stand dan PIN/Password wajib diisi." },
        { status: 400 }
      );
    }

    const [printerObj, agentRes] = await Promise.all([
      loadSettingsPrinter(),
      getSupabase()
        .from("agents")
        .select("id, name")
        .eq("id", agentId)
        .maybeSingle(),
    ]);

    if (agentRes.error) throw agentRes.error;
    if (!agentRes.data) {
      return NextResponse.json(
        { error: "ID Stand tidak ditemukan atau sudah dihapus oleh Server Utama." },
        { status: 401 }
      );
    }

    const reg = getAgentRegistry(printerObj);
    const entry = reg[agentId];

    if (!entry?.pin_hash) {
      return NextResponse.json(
        { error: "Stand ini belum diaktifkan. Gunakan Kode Unik dari Server Utama terlebih dahulu." },
        { status: 401 }
      );
    }

    if (!verifyStandPin(password, entry.pin_hash, entry.pin_salt)) {
      return NextResponse.json(
        { error: "PIN / Password stand salah." },
        { status: 401 }
      );
    }

    return NextResponse.json({
      ok: true,
      agentId: agentRes.data.id,
      agentName: agentRes.data.name || agentRes.data.id,
    });
  } catch (error) {
    console.error("STAND LOGIN ERROR:", error);
    return NextResponse.json(
      { error: "Gagal login ke dashboard stand." },
      { status: 500 }
    );
  }
}
