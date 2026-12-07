import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase-server";
import {
  findAgentIdByIdentifier,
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
    const identifier = String(body.identifier || body.username || body.agentId || "").trim();
    const password = String(body.password || "").trim();

    if (!identifier || !password) {
      return NextResponse.json(
        { error: "Username (atau ID Stand) dan PIN/Password wajib diisi." },
        { status: 400 }
      );
    }

    const printerObj = await loadSettingsPrinter();
    const reg = getAgentRegistry(printerObj);
    const resolvedId = findAgentIdByIdentifier(reg, identifier);

    if (!resolvedId) {
      return NextResponse.json(
        { error: "Username / ID Stand tidak ditemukan." },
        { status: 401 }
      );
    }

    const { data: agent, error: aErr } = await getSupabase()
      .from("agents")
      .select("id, name")
      .eq("id", resolvedId)
      .maybeSingle();

    if (aErr) throw aErr;
    if (!agent) {
      return NextResponse.json(
        { error: "Stand ini sudah dihapus oleh Server Utama." },
        { status: 401 }
      );
    }

    const entry = reg[resolvedId];
    if (!entry?.pin_hash) {
      return NextResponse.json(
        { error: "Stand ini belum diaktifkan. Gunakan Kode Unik di tab Aktivasi Stand Baru." },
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
      agentId: agent.id,
      agentName: agent.name || agent.id,
      username: entry.username || "",
    });
  } catch (error) {
    console.error("STAND LOGIN ERROR:", error);
    return NextResponse.json(
      { error: "Gagal login ke dashboard stand." },
      { status: 500 }
    );
  }
}
