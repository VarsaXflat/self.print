import { NextResponse } from "next/server";
import { verifyAgentRequest } from "../../_util";
import { isAgentEnabled, loadSettingsPrinter } from "@/lib/agent-registry";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: Request) {
  try {
    const auth = await verifyAgentRequest(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { supabase, agentId } = auth;
    const now = new Date().toISOString();

    await supabase
      .from("agents")
      .update({
        online: true,
        last_seen: now,
        updated_at: now,
      })
      .eq("id", agentId);

    const printerObj = await loadSettingsPrinter();
    if (!isAgentEnabled(printerObj, agentId)) {
      return NextResponse.json({
        job: null,
        paused: true,
      });
    }

    const { data: jobs, error } = await supabase
      .from("jobs")
      .select("*")
      .eq("status", "queued")
      .eq("manual_processing", false)
      .order("created_at", { ascending: true })
      .limit(20);

    if (error) throw error;

    const job =
      jobs?.find((x: any) => !x.paper_alert_pending || x.paper_verified) || null;

    if (!job) {
      return NextResponse.json({ job: null });
    }

    const { data: claimed, error: claimError } = await supabase
      .from("jobs")
      .update({
        status: "claimed",
        status_detail: `Diterima printer agent (${auth.agent.name || agentId})`,
        agent_id: agentId,
        updated_at: now,
      })
      .eq("id", job.id)
      .eq("status", "queued")
      .select("*")
      .maybeSingle();

    if (claimError) throw claimError;

    if (!claimed) {
      return NextResponse.json({ job: null });
    }

    return NextResponse.json({
      job: {
        ...claimed,
        file_url: `/api/agent/file/${claimed.id}`,
      },
    });
  } catch (error) {
    console.error("SUPABASE AGENT NEXT ERROR:", error);

    return NextResponse.json(
      { error: "Gagal mengambil antrean." },
      { status: 500 }
    );
  }
}
