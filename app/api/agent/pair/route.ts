import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase-server";
import {
  getAgentRegistry,
  loadSettingsPrinter,
  saveAgentRegistry,
} from "@/lib/agent-registry";
import { buildAgentZipBuffer, getServerOrigin } from "@/lib/agent-bundle";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawCode = String(body.code || "").trim().toUpperCase();

    if (!rawCode) {
      return NextResponse.json(
        { error: "Masukkan kode pairing unik dari Server Utama." },
        { status: 400 }
      );
    }

    const printerObj = await loadSettingsPrinter();
    const reg = getAgentRegistry(printerObj);
    const now = Date.now();

    let matchedAgentId: string | null = null;
    for (const [agentId, entry] of Object.entries(reg)) {
      if (
        entry?.pairing_code &&
        entry.pairing_code.toUpperCase() === rawCode
      ) {
        const exp = entry.pairing_expires_at
          ? new Date(entry.pairing_expires_at).getTime()
          : 0;
        if (exp > now) {
          matchedAgentId = agentId;
          break;
        }
      }
    }

    if (!matchedAgentId) {
      return NextResponse.json(
        {
          error:
            "Kode pairing tidak valid, sudah pernah dipakai, atau sudah kedaluwarsa. Minta kode baru dari Server Utama.",
        },
        { status: 401 }
      );
    }

    const supabase = getSupabase();
    const { data: agent, error } = await supabase
      .from("agents")
      .select("id, name, api_key")
      .eq("id", matchedAgentId)
      .maybeSingle();

    if (error) throw error;
    if (!agent || !agent.api_key) {
      return NextResponse.json(
        { error: "Agent tidak ditemukan atau sudah dihapus oleh Server Utama." },
        { status: 404 }
      );
    }

    // Hanguskan kode pairing segera (sekali pakai!)
    await saveAgentRegistry((currentReg) => ({
      ...currentReg,
      [matchedAgentId!]: {
        ...(currentReg[matchedAgentId!] || { enabled: true }),
        pairing_code: null,
        pairing_expires_at: null,
      },
    }));

    const { buffer, filename } = await buildAgentZipBuffer({
      serverOrigin: getServerOrigin(req),
      agentId: agent.id,
      agentName: agent.name || agent.id,
      apiKey: agent.api_key,
    });

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (error) {
    console.error("AGENT PAIR ERROR:", error);
    return NextResponse.json(
      { error: "Gagal memproses kode pairing." },
      { status: 500 }
    );
  }
}
