import { NextResponse } from "next/server";
import { operatorOrAdminOk } from "@/app/api/admin/_util";
import { getSupabase } from "@/lib/supabase-server";
import {
  getAgentRegistry,
  loadSettingsPrinter,
} from "@/lib/agent-registry";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const ONLINE_WINDOW_MS = 35 * 1000;

export async function GET(req: Request) {
  const auth = await operatorOrAdminOk(req);
  if (!auth.ok || auth.role !== "stand" || !auth.agentId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = getSupabase();
    const agentId = auth.agentId;

    const [{ data: agent, error: aErr }, printerObj, { data: jobs, error: jErr }] =
      await Promise.all([
        supabase
          .from("agents")
          .select("id, name, printer_name, paper_sizes, last_seen")
          .eq("id", agentId)
          .maybeSingle(),
        loadSettingsPrinter(),
        supabase
          .from("jobs")
          .select("id, original_name, status, updated_at")
          .eq("agent_id", agentId)
          .order("updated_at", { ascending: false })
          .limit(100),
      ]);

    if (aErr) throw aErr;
    if (jErr) throw jErr;
    if (!agent) {
      return NextResponse.json(
        { error: "Stand sudah dihapus oleh Server Utama." },
        { status: 403 }
      );
    }

    const reg = getAgentRegistry(printerObj);
    const entry = reg[agentId];
    const lastSeenMs = agent.last_seen ? new Date(agent.last_seen).getTime() : 0;
    const online = Boolean(lastSeenMs) && Date.now() - lastSeenMs <= ONLINE_WINDOW_MS;

    const stats = { total: 0, completed: 0, active: 0, failed: 0, lastJob: (jobs || [])[0] || null };
    for (const j of jobs || []) {
      stats.total += 1;
      if (j.status === "completed") stats.completed += 1;
      else if (j.status === "claimed" || j.status === "printing") stats.active += 1;
      else if (j.status === "failed") stats.failed += 1;
    }

    return NextResponse.json(
      {
        id: agent.id,
        name: agent.name || agent.id,
        printer_name: agent.printer_name || "",
        online,
        last_seen: agent.last_seen || null,
        enabled: entry ? entry.enabled !== false : true,
        globalEnabled: printerObj?.agentEnabled !== false,
        stats,
      },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  } catch (error) {
    console.error("STAND ME ERROR:", error);
    return NextResponse.json(
      { error: "Gagal memuat status stand." },
      { status: 500 }
    );
  }
}
