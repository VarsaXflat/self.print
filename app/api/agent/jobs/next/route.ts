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
      .order("created_at", { ascending: true })
      .limit(30);

    if (error) throw error;

    const ownJobs = (jobs || []).filter(
      (x: any) => !x.agent_id || String(x.agent_id) === agentId
    );

    const pendingAlerts = ownJobs
      .filter(
        (x: any) =>
          (x.paper_alert_pending && !x.paper_verified) ||
          x.manual_processing === true
      )
      .map((x: any) => ({
        id: x.id,
        sender_name: x.sender_name || "Konsumen",
        original_name: x.original_name || x.filename || "Dokumen",
        media: x.media || "hvs",
        size: x.size || "A4",
        laminating: Boolean(x.laminating),
        manual_processing: Boolean(x.manual_processing),
      }));

    const job =
      ownJobs.find(
        (x: any) =>
          x.manual_processing === false &&
          (!x.paper_alert_pending || x.paper_verified)
      ) || null;

    if (!job) {
      return NextResponse.json({ job: null, pendingAlerts });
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
      return NextResponse.json({ job: null, pendingAlerts });
    }

    return NextResponse.json({
      job: {
        ...claimed,
        file_url: `/api/agent/file/${claimed.id}`,
      },
      pendingAlerts,
    });
  } catch (error) {
    console.error("SUPABASE AGENT NEXT ERROR:", error);

    return NextResponse.json(
      { error: "Gagal mengambil antrean." },
      { status: 500 }
    );
  }
}
