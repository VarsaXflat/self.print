import { NextResponse } from "next/server";
import { authorized } from "../../_util";
import { getSupabase } from "@/lib/supabase-server";

export async function GET(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const supabase = getSupabase();

    const agentId =
      req.headers.get("x-agent-id") ||
      "STAND-01";

    const { data: agent, error: agentError } =
      await supabase
        .from("agents")
        .select("*")
        .eq("id", agentId)
        .maybeSingle();

    if (agentError) {
      throw agentError;
    }

    if (!agent) {
      return NextResponse.json(
        {
          error: "Agent tidak terdaftar.",
        },
        { status: 403 }
      );
    }

    const now = new Date().toISOString();

    await supabase
      .from("agents")
      .update({
        online: true,
        last_seen: now,
        updated_at: now,
      })
      .eq("id", agentId);

    const { data: settingsRow } = await supabase
      .from("settings")
      .select("printer")
      .eq("id", 1)
      .maybeSingle();

    if (settingsRow?.printer?.agentEnabled === false) {
      return NextResponse.json({
        job: null,
        paused: true,
      });
    }

    const { data: jobs, error } =
      await supabase
        .from("jobs")
        .select("*")
        .eq("status", "queued")
        .eq("manual_processing", false)
        .order("created_at", {
          ascending: true,
        })
        .limit(20);

    if (error) {
      throw error;
    }

    const job =
      jobs?.find(
        (x: any) =>
          !x.paper_alert_pending ||
          x.paper_verified
      ) || null;

    if (!job) {
      return NextResponse.json({
        job: null,
      });
    }

const { data: claimed, error: claimError } =
  await supabase
    .from("jobs")
    .update({
      status: "claimed",
      status_detail:
        "Diterima printer agent",
      agent_id: agentId,
      updated_at: now,
    })
        .eq("id", job.id)
        .eq("status", "queued")
        .select("*")
        .maybeSingle();

    if (claimError) {
      throw claimError;
    }

    if (!claimed) {
      return NextResponse.json({
        job: null,
      });
    }

    return NextResponse.json({
      job: {
        ...claimed,
        file_url:
          `/api/agent/file/${claimed.id}`,
      },
    });
  } catch (error) {
    console.error(
      "SUPABASE AGENT NEXT ERROR:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Gagal mengambil antrean.",
      },
      { status: 500 }
    );
  }
}