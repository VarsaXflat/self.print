import { NextResponse } from "next/server";
import { operatorOrAdminOk } from "../_util";
import { getSupabase } from "@/lib/supabase-server";
import { buildAgentZipBuffer, getServerOrigin } from "@/lib/agent-bundle";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: Request) {
  const auth = await operatorOrAdminOk(req);
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(req.url);
    const requestedId =
      auth.role === "stand"
        ? auth.agentId || ""
        : (url.searchParams.get("agentId") || "").trim();

    let agentId = "STAND-01";
    let agentName = "Stand 01";
    let apiKey = (process.env.AGENT_API_KEY || "").trim();

    if (requestedId) {
      const supabase = getSupabase();
      const { data: agent, error } = await supabase
        .from("agents")
        .select("id, name, api_key")
        .eq("id", requestedId)
        .maybeSingle();

      if (error) throw error;
      if (!agent) {
        return NextResponse.json(
          { error: "Agent tidak ditemukan." },
          { status: 404 }
        );
      }
      agentId = agent.id;
      agentName = agent.name || agent.id;
      apiKey = String(agent.api_key || "").trim() || apiKey;
    }

    if (!apiKey) {
      return NextResponse.json(
        { error: "API Key agent belum dikonfigurasi." },
        { status: 500 }
      );
    }

    const { buffer, filename } = await buildAgentZipBuffer({
      serverOrigin: getServerOrigin(req),
      agentId,
      agentName,
      apiKey,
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
    console.error("ADMIN AGENT BUNDLE ERROR:", error);
    return NextResponse.json(
      { error: "Gagal membuat paket installer Print Agent." },
      { status: 500 }
    );
  }
}
